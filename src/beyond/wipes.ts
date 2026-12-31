import { fissure } from '../game/cracks';
import { createSeededRng } from '../game/daily';
import { PLAYFIELD_HEIGHT, POT_TOP_Y } from '../game/flowers';
import type { Challenge } from './interludes';
type Brush = CanvasRenderingContext2D;
type Pt = [number, number];
const { sin, cos, PI, hypot } = Math;
const tau = PI * 2;
const ramp = (v: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (v - from) / (to - from)));
const ease = (v: number) => v * v * (3 - 2 * v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const tint = { chase: '#4c2338', four: '#5f417c', pond: '#228ea6', glow: '#202745' };

function oval(c: Brush, x: number, y: number, rx: number, ry: number, color: string, tilt = 0) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, tilt, 0, tau);
  c.fill();
}
function facet(c: Brush, points: Pt[]) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}
function bloom(c: Brush, x: number, y: number, size: number, light: string) {
  const halo = c.createRadialGradient(x, y, 0, x, y, size);
  halo.addColorStop(0, light);
  halo.addColorStop(0.32, light + '55');
  halo.addColorStop(1, light + '00');
  c.fillStyle = halo;
  c.fillRect(x - size, y - size, 2 * size, 2 * size);
}
function star(c: Brush, x: number, y: number, r: number) {
  const points: Pt[] = [];
  for (let i = 0; i < 8; i++) {
    const d = i % 2 ? r * 0.22 : r;
    points.push([x + d * cos((i * PI) / 4), y + d * sin((i * PI) / 4)]);
  }
  facet(c, points);
  c.fillStyle = '#fffbd1';
  c.fill();
}

// The worm's two cream teeth and coral segments match its model under the pot.
function worm(c: Brush, t: number, x: number, y: number, s: number) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.rotate(0.2 * sin(t * 9));
  for (let j = 5; j > 0; j--) {
    const dx = sin(j * 0.99 + t * 6) * j * 8,
      dy = 39 * j;
    oval(c, dx, dy, 61 - j * 4, 43, j % 2 ? '#cf3963' : '#ed5871');
    oval(c, dx, dy - 7, 57 - j * 4, 33, j % 2 ? '#ed5871' : '#ff8790');
  }
  oval(c, 0, 3, 82, 69, '#9d3455');
  oval(c, 0, -3, 80, 66, '#db426f');
  oval(c, 0, -13, 78, 56, '#ff8087');
  oval(c, -6, 11, 44, 27, '#79244c');
  oval(c, -6, 25, 24, 10, '#ffa4ad');
  for (const d of [-1, 1]) {
    oval(c, d * 54, 3, 12, 6, '#ffb29e');
    oval(c, d * 13 - 6, -7, 8, 10, '#fffbdd');
    oval(c, d * 32, -45, 29, 33, '#aa3b57');
    oval(c, d * 32, -48, 27, 30, '#fff8dc');
    oval(c, d * 29 - 2, -46, 14, 19, '#352442');
    oval(c, d * 29 - 6, -53, 5, 6, 'white');
    oval(c, d * 32, -77, 21, 6, '#972454', d * 0.32);
  }
  c.restore();
}

const potTop = (POT_TOP_Y - 5) / PLAYFIELD_HEIGHT;
const chipSpill = (width: number) => Math.min(16, width * 0.038);

function dive(c: Brush, t: number, w: number, h: number, rect: DOMRect, unit: number) {
  const x = rect.left + rect.width / 2,
    y = rect.top + rect.height * 0.82;
  const burst = ease(ramp(t, 0.18, 0.5));
  const exit = ease(ramp(t, 0.61, 1));
  const cx = mix(x, w * 0.5, burst),
    cy = mix(y, h * 0.53, burst);
  const size = hypot(w, h) * 0.64;
  const radius = unit * 0.18 * ease(ramp(t, 0, 0.18)) + burst * size;
  c.fillStyle = 'rgba(77,36,45,' + 0.38 * ease(ramp(t, 0, 0.35)) * (1 - exit) + ')';
  c.fillRect(0, 0, w, h);
  for (let k = 0; k < 6; k++) {
    const r = radius * (1 - k * 0.14);
    oval(c, cx, cy, r, r, ['#9d5347', '#793945', '#643046', '#51233c', '#421e32', '#321c31'][k]);
  }
  if (t > 0.6) {
    c.save();
    c.globalCompositeOperation = 'destination-out';
    oval(c, cx, cy, exit * size, exit * size, 'black');
    c.restore();
  }
  // Leave the tunnel free to expand but keep the clay on the pot.
  const margin = chipSpill(rect.width);
  c.save();
  c.beginPath();
  c.roundRect(
    rect.left - margin,
    rect.top + rect.height * potTop - margin,
    rect.width + 2 * margin,
    rect.height * (1 - potTop) + 2 * margin,
    margin,
  );
  c.clip();
  for (let i = 0; i < 26; i++) {
    const angle = i * 2.4,
      pop = ramp(t, 0.055 + (i % 5) * 0.025, 0.68);
    const d = (1 - (1 - pop) ** 2) * rect.width * (0.19 + (i % 6) * 0.068);
    c.save();
    c.translate(x + cos(angle) * d, y + sin(angle) * d);
    c.rotate(i + pop * 6);
    const r = rect.width * (0.009 + 0.004 * (i % 5)) * sin(pop * PI);
    facet(c, [
      [-r, -r],
      [r, -r * 0.3],
      [r * 0.45, r * 1.6],
      [-r * 0.8, r],
    ]);
    c.fillStyle = ['#ffd493', '#e48e69', '#ae514a'][i % 3];
    c.fill();
    c.restore();
  }
  c.restore();
  const leap = ease(ramp(t, 0.03, 0.39)),
    fall = ease(ramp(t, 0.5, 0.83));
  if (t < 0.83) {
    c.save();
    c.beginPath();
    c.arc(cx, cy, radius, 0, tau);
    c.clip();
    worm(
      c,
      t,
      cx + sin(t * 13) * unit * 0.06,
      cy + unit * (0.24 - 0.35 * leap + 1.3 * fall),
      (unit / 440) * (0.2 + leap + 0.5 * fall),
    );
    c.restore();
  }
}

// Keep the fracture in pot coordinates. Only the loose chips cross the lip.
function makeGlass(c: Brush, source: HTMLCanvasElement, rect: DOMRect, dpr: number) {
  const top = potTop;
  const w = rect.width,
    h = rect.height * (1 - top);
  const rim = chipSpill(w);
  const still = document.createElement('canvas');
  still.width = Math.max(1, Math.round(w * dpr));
  still.height = Math.max(1, Math.round(h * dpr));
  const stamp = still.getContext('2d')!;
  const light = stamp.createLinearGradient(0, 0, 0, still.height);
  light.addColorStop(0, '#fff8ef');
  light.addColorStop(1, '#ecf5e6');
  stamp.fillStyle = light;
  stamp.beginPath();
  stamp.roundRect(0, 0, still.width, still.height, [
    6 * dpr,
    6 * dpr,
    still.width * 0.054,
    still.width * 0.054,
  ]);
  stamp.clip();
  stamp.fillRect(0, 0, still.width, still.height);
  stamp.drawImage(
    source,
    0,
    source.height * top,
    source.width,
    source.height * (1 - top),
    0,
    0,
    still.width,
    still.height,
  );
  const cols = 10,
    rows = 11;
  const random = createSeededRng('bramble-glass');
  const jitter = () => (random() - 0.5) * 0.64;
  const vertices = Array.from({ length: rows + 1 }, (_, j) =>
    Array.from(
      { length: cols + 1 },
      (_, i): Pt => [
        (w * (i + (i && i < cols ? jitter() : 0))) / cols,
        (h * (j + (j && j < rows ? jitter() : 0))) / rows,
      ],
    ),
  );
  // Shared vertices make every fracture line meet, even on high-DPI displays.
  const chips: { path: Path2D; x: number; y: number; delay: number; spin: number }[] = [];
  function chip(a: Pt, b: Pt, d: Pt) {
    const x = (a[0] + b[0] + d[0]) / 3,
      y = (a[1] + b[1] + d[1]) / 3;
    const path = new Path2D();
    path.moveTo(...a);
    path.lineTo(...b);
    path.lineTo(...d);
    path.closePath();
    const delay = hypot(x / w - 0.5, y / h - 0.46) + 0.085 * sin(chips.length * 7);
    chips.push({ path, x, y, delay, spin: sin(chips.length * 43) });
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = vertices[j][i],
        b = vertices[j][i + 1],
        d = vertices[j + 1][i],
        e = vertices[j + 1][i + 1];
      // Prefer the shorter diagonal to avoid long, sliver-thin chips.
      if (hypot(a[0] - e[0], a[1] - e[1]) < hypot(b[0] - d[0], b[1] - d[1])) {
        chip(a, b, e);
        chip(e, d, a);
      } else {
        chip(a, b, d);
        chip(d, b, e);
      }
    }
  // Impact comes before fragmentation. Hold a few irregular, branching
  // fractures on the intact pot before the much finer cuts separate.
  const breaks: Parameters<typeof fissure>[1][] = [];
  for (let i = 0; i < 10; i++) {
    const angle = ((i + random() * 0.59) * tau) / 10;
    const pts: Parameters<typeof fissure>[1] = [[0, 0, 5]];
    for (let j = 1; j <= 11; j++) {
      const r = j * 25,
        a = angle + (random() - 0.5) * 0.18;
      const x = r * cos(a),
        y = r * sin(a);
      pts.push([x, y, (1 - j / 11) * (1.5 + random() * 4)]);
      if (j === 3 || j === 6) {
        const b = a + (i % 2 ? 1 : -1) * (0.48 + random() * 0.54);
        breaks.push([
          [x, y, 2.3],
          [x + cos(b) * 22, y + sin(b) * 22, 1.5],
          [x + cos(b + 0.24) * 29, y + sin(b + 0.24) * 29, 1],
          [x + cos(b) * 68, y + sin(b) * 68, 0],
        ]);
      }
    }
    breaks.push(pts);
  }
  return (t: number, viewW: number, viewH: number) => {
    // A plain crossfade hides the scene change. Never fracture the HUD.
    c.save();
    c.globalAlpha = ease(ramp(t, 0.33, 0.5)) * (1 - ease(ramp(t, 0.51, 0.77)));
    c.fillStyle = '#264b43';
    c.fillRect(0, 0, viewW, viewH);
    c.translate(rect.left, rect.top + rect.height * top);
    const spill = rim * ease(ramp(t, 0.5, 0.72));
    c.beginPath();
    c.roundRect(-spill, -spill, w + 2 * spill, h + 2 * spill, [6, 6, w * 0.055, w * 0.055]);
    c.clip();
    if (t < 0.5) {
      c.globalAlpha = ease(ramp(t, 0.19, 0.36));
      c.drawImage(still, 0, 0, w, h);
    }
    c.lineJoin = 'round';
    chips.forEach(({ path, x, y, delay, spin }, i) => {
      const start = 0.32 + 0.1 * delay;
      const split = ramp(t, start, start + 0.09);
      if (!split) return;
      const open = ease(ramp(t, 0.5 + 0.13 * delay, 0.86 + 0.15 * delay));
      if (open >= 1) return;
      c.save();
      c.globalAlpha = split * (1 - open * open);
      if (t >= 0.5) {
        const dx = (x - w * 0.5) * 0.16 + spin * w * 0.037,
          dy = (y - h * 0.46) * 0.13;
        c.translate(x + open * dx, y + open * (dy + h * (open * 0.18 - 0.07)));
        c.rotate(open * (spin * 2.3));
        c.scale(1 - open * 0.87, 1 - open * 0.62);
        c.translate(-x, -y);
        c.clip(path);
        // Sample only the chip's neighborhood on high-density phones.
        const halfX = 1.2 / cols,
          halfY = 1.2 / rows;
        c.drawImage(
          still,
          (x / w - halfX) * still.width,
          (y / h - halfY) * still.height,
          2 * halfX * still.width,
          2 * halfY * still.height,
          x - halfX * w,
          y - halfY * h,
          2 * halfX * w,
          2 * halfY * h,
        );
      }
      c.fillStyle = ['#a9ecff42', '#cdb5f539', '#7a91c328', '#b4ffe732', '#fff4fc55'][i % 5];
      c.fill(path);
      c.strokeStyle = '#57477965';
      c.lineWidth = 1.55;
      c.stroke(path);
      c.strokeStyle = '#fbfdff';
      c.lineWidth = 0.86;
      c.stroke(path);
      c.restore();
    });
    if (t < 0.58) {
      c.save();
      c.translate(w * 0.5, h * 0.46);
      c.scale(w / 420, w / 420);
      c.beginPath();
      c.arc(0, 0, 320 * ease(ramp(t, 0.04, 0.37)), 0, tau);
      c.clip();
      c.globalAlpha = 1 - ease(ramp(t, 0.46, 0.58));
      for (const branch of breaks) fissure(c, branch, false, true);
      c.restore();
    }
    c.globalAlpha = 1;
    const shine = sin(PI * ramp(t, 0.075, 0.71));
    bloom(c, w * 0.5, h * 0.46, 0.1 + w * 0.26 * shine, '#fff1ab');
    star(c, w * 0.5, h * 0.46, w * 0.047 * shine);
    for (let i = 0; i < 13; i++) {
      const d = w * (0.07 + 0.33 * ramp(t, 0.1, 0.8) + 0.04 * (i % 4));
      star(c, w * 0.5 + d * cos(i * 2.4), h * 0.46 + d * sin(i * 2.4), w * 0.014 * shine);
    }
    c.restore();
  };
}

function water(c: Brush, t: number, w: number, h: number, u: number) {
  const rise = ease(ramp(t, 0, 0.49)),
    drain = ease(ramp(t, 0.51, 1));
  const top = (1.13 - rise * 1.32) * h,
    bottom = (1.18 - drain * 1.37) * h;
  function wave(x: number, offset: number) {
    return (
      (t < 0.5 ? top : bottom) +
      u * (0.053 * sin((x / u) * 6 + t * 9 + offset) + 0.029 * cos((x / u) * 15 - t * 15 + offset))
    );
  }
  for (let i = 0; i < 3; i++) {
    const anchor = t < 0.5 ? h : 0;
    c.beginPath();
    c.moveTo(0, anchor);
    for (let x = 0; x <= w + 8; x += 8)
      c.lineTo(x, wave(x, i * 0.38) + (t < 0.5 ? 1 : -1) * u * 0.034 * i);
    c.lineTo(w, anchor);
    c.closePath();
    c.fillStyle = ['#cafff6', '#7be4d9', '#27b4c0'][i];
    c.fill();
  }
  if (t < 0.46) {
    const x = w * (0.44 + 0.09 * sin(t * 7)),
      y = wave(x, 0);
    c.save();
    c.translate(x, y);
    c.scale(u / 450, u / 450);
    c.rotate(0.2 * cos(t * 12));
    oval(c, 0, 4, 71, 19, '#197d67');
    oval(c, 0, -2, 69, 19, '#98dc65');
    oval(c, 0, -30, 38, 35, '#3cad80');
    oval(c, 0, -34, 36, 32, '#a2efaa');
    oval(c, -13, -71, 20, 8, '#3d976a', 0.55);
    oval(c, 12, -71, 21, 9, '#63bb50', -0.55);
    for (const d of [-1, 1]) {
      oval(c, 13 * d, -36, 4, 5, '#46344c');
      oval(c, 20 * d, -28, 6, 3, '#fc9e95');
    }
    oval(c, 0, -28, 4, 5, '#642f4c');
    c.restore();
  }
  c.save();
  c.globalAlpha = sin(PI * t);
  for (let i = 0; i < 44; i++) {
    const x = w * ((i * 0.618) % 1),
      r = u * (0.004 + 0.004 * (i % 6));
    const y = wave(x, 0) + (((i * 13) % 18) - 3) * u * 0.033;
    oval(c, x, y, r, r, '#e5fffc48');
    oval(c, x - r * 0.28, y - r * 0.36, r * 0.33, r * 0.27, '#f0ffff');
  }
  c.restore();
}

function night(c: Brush, t: number, w: number, h: number, u: number) {
  const fade = ease(ramp(t, 0, 0.45)) * (1 - ease(ramp(t, 0.54, 0.96)));
  c.save();
  c.globalAlpha = fade;
  c.fillStyle = '#19264f';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 85; i++)
    star(c, w * ((i * 0.618) % 1), h * ((i * 0.293) % 1), 1.6 + 1.3 * sin(i + t * 18));
  c.restore();
  for (let i = 0; i < 4; i++) {
    for (let j = 15; j >= 0; j--) {
      const p = t - 0.006 * j,
        angle = i * PI * 0.5 + p * 6.9;
      const r = (0.42 - 0.27 * sin(p * PI)) * (1 + 1.6 * ease(ramp(p, 0.56, 1)));
      const x = w * (0.5 + cos(angle) * r),
        y = h * (0.5 + sin(angle) * r * 0.85);
      const size = u * 0.027 * sin(t * PI);
      if (j) {
        oval(c, x, y, size * 0.65 * (1 - j / 16), size * 0.65 * (1 - j / 16), '#ffdf8359');
        continue;
      }
      bloom(c, x, y, size * 6 + 0.1, ['#ffd465', '#fcb2fe', '#78ffcb', '#ffef85'][i]);
      for (const d of [-1, 1])
        oval(
          c,
          x + size * d,
          y - size * 0.87,
          size * 0.6,
          size * 1.1,
          '#fffde5dd',
          d * (0.66 + 0.44 * sin(t * 67)),
        );
      oval(c, x, y, size, size * 1.17, '#ffda50');
      oval(c, x, y - size * 0.56, size * 0.88, size * 0.75, '#653b54');
      for (const d of [-1, 1])
        oval(c, x + size * 0.38 * d, y - size * 0.61, size * 0.12, size * 0.17, '#fffdc5');
    }
  }
}

export function createWipe(
  canvas: HTMLCanvasElement,
  source: HTMLCanvasElement,
  id: Challenge,
  reduced: boolean,
) {
  const c = canvas.getContext('2d')!;
  let glass: ReturnType<typeof makeGlass> | undefined;
  let rect: DOMRect;
  let w = 0,
    h = 0,
    u = 0;
  return (t: number) => {
    if (w !== canvas.clientWidth || h !== canvas.clientHeight) {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(devicePixelRatio || 1, 1.65, Math.sqrt(1550000 / (w * h)));
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      rect = source.getBoundingClientRect();
      u = Math.min(w, h);
      if (id === 'four' && !reduced) glass = makeGlass(c, source, rect, dpr);
    }
    c.clearRect(0, 0, w, h);
    if (reduced) {
      c.globalAlpha = 1 - Math.abs(t * 2 - 1);
      c.fillStyle = tint[id];
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
      return;
    }
    glass?.(t, w, h);
    if (id === 'chase') dive(c, t, w, h, rect, u);
    if (id === 'pond') water(c, t, w, h, u);
    if (id === 'glow') night(c, t, w, h, u);
  };
}
