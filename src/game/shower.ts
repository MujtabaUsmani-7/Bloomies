export type Shower = { age: number; reduced: boolean; hits: { x: number; y: number; r: number }[] };

// Only the visual effect lingers. Scoring and collisions use the cleared board immediately.
export function drawShower(ctx: CanvasRenderingContext2D, { age, reduced, hits }: Shower) {
  const opacity = Math.min(1, (1550 - age) / 380);
  ctx.save();
  ctx.lineCap = 'round';
  if (!reduced) {
    for (let i = 0; i < 52; i++) {
      const phase = (age / 650 + i * 0.618) % 1;
      const x = 48 + ((i * 83) % 336) - 16 * phase;
      const y = 150 + phase * 410;
      ctx.globalAlpha = opacity * 0.85 * Math.sin(phase * Math.PI);
      ctx.strokeStyle = i % 3 ? '#319ce6' : '#77dfff';
      ctx.lineWidth = i % 3 ? 3 : 5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 2, y + 12 + (i % 9));
      ctx.stroke();
    }
  }
  for (const x of [91, 210, 329]) {
    ctx.save();
    ctx.translate(x, 139);
    const size = reduced ? 1 : Math.min(1, 0.55 + age / 240);
    ctx.scale(size, size);
    ctx.globalAlpha = opacity;
    const grad = ctx.createLinearGradient(0, -32, 0, 16);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(1, '#97d5ff');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#548ec3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-31, 14);
    ctx.bezierCurveTo(-59, 14, -55, -20, -26, -16);
    ctx.bezierCurveTo(-19, -43, 20, -39, 24, -14);
    ctx.bezierCurveTo(52, -21, 58, 14, 31, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#325877';
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(d * 10, -6, 2.6, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#325877';
    ctx.beginPath();
    ctx.arc(0, -4, 4, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }
  for (const { x, y, r } of hits) {
    const t = Math.min(1, age / 590);
    const radius = r * (reduced ? 1 : 0.7 + t);
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = '#269bda';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 3;
    ctx.stroke();
    if (!reduced)
      for (let k = 0; k < 8; k++) {
        const angle = (k * Math.PI) / 4;
        ctx.beginPath();
        for (const length of [radius + 5, radius + 14])
          ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
        ctx.stroke();
      }
  }
  ctx.restore();
}
