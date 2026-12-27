// Some older mobile WebViews lack CanvasRenderingContext2D.roundRect.
export function roundedPath(ctx: CanvasRenderingContext2D, x: number, y: number,
  width: number, height: number, radius: number | number[]) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, width, height, radius);
    return;
  }
  const [a,b,c,d] = (typeof radius === 'number' ? Array(4).fill(radius) : radius)
    .map(r => Math.min(r, width / 2, height / 2));
  const right = x + width, bottom = y + height;
  ctx.moveTo(x + a, y);
  ctx.arcTo(right, y, right, bottom, b);
  ctx.arcTo(right, bottom, x, bottom, c);
  ctx.arcTo(x, bottom, x, y, d);
  ctx.arcTo(x, y, right, y, a);
  ctx.closePath();
}
