import * as T from 'three';
import type { models } from './models';
import { sites } from './sites';
export function landmarks(scene: T.Scene, unlocked: number[], batch: ReturnType<typeof models>['batch']) {
  const garden = new T.Group();
  scene.add(garden);
  const { ball, finish } = batch(garden);
  const gold = '#ffc349',
    ivory = '#fff4ca',
    leaf = '#4caa85';
  function piece(g: T.BufferGeometry, color: string, x: number, y: number, z: number) {
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ color, roughness: 0.62 }));
    m.position.set(x, y, z);
    garden.add(m);
    return m;
  }
  const ring = (radius: number, width: number, c: string, x: number, y: number, z: number) =>
    piece(new T.TorusGeometry(radius, width, 10, 48), c, x, y, z);
  const blockers: { x: number; z: number; r: number }[] = [];
  for (const { x, z, stage } of sites) {
    if (!unlocked.includes(stage)) {
      for (let i = 0; i < 7; i++)
        ball('#a2c879', x + Math.cos(i) * 0.72, 0.14, z + Math.sin(i) * 0.72, 0.55, 0.43, 0.55);
      ball('#f3c78e', x, 0.54, z, 0.26, 0.61, 0.23);
      for (const d of [-1, 1]) ball(leaf, x + d * 0.22, 0.91, z, 0.34, 0.14, 0.18, d * 0.53);
      continue;
    }
    if (stage === 3) {
      blockers.push({x,z,r:1.84});
      ball('#6dbcb4', x, 0.065, z, 2.34, 0.14, 1.64);
      ball('#7ddfee', x, 0.12, z, 2.17, 0.113, 1.47);
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12;
        ball(
          i % 3 ? '#b7b79b' : '#f7d3af',
          x + 2.25 * Math.cos(a),
          0.16,
          z + 1.54 * Math.sin(a),
          0.34,
          0.18 + 0.07 * Math.cos(i * 3),
          0.28,
        );
      }
      for (const [dx, dz, r] of [
        [-0.72, 0.3, 0.48],
        [0.9, -0.4, 0.36],
        [0.34, 0.74, 0.28],
      ]) {
        ball(leaf, x + dx, 0.246, z + dz, r, 0.045, r * 0.87);
        for (let j = 0; j < 6; j++)
          ball('#fff9ec', x + dx + 0.12 * Math.cos(j), 0.34, z + dz + 0.12 * Math.sin(j), 0.09, 0.095, 0.1);
        ball(gold, x + dx, 0.4, z + dz, 0.07);
      }
      for (let i = 0; i < 3; i++)
        ball('#f0ffff', x + 0.12 + i * 0.14, 0.231, z - 0.43 + i * 0.15, 0.24, 0.015, 0.026);
    } else if (stage === 8) {
      blockers.push({ x, z, r: 1.35 });
      piece(new T.CylinderGeometry(0.82, 1.14, 3.6, 24), ivory, x, 1.8, z);
      piece(new T.ConeGeometry(1.45, 1.7, 12), '#f28061', x, 4.45, z);
      for (const y of [0.25, 2.43, 3.58])
        ring(y < 1 ? 1.13 : 1, 0.12, '#ae6657', x, y, z).rotation.x = Math.PI / 2;
      ball('#655375', x, 0.62, z + 1.01, 0.43, 0.8, 0.17);
      ball(gold, x + 0.16, 0.65, z + 1.18, 0.055);
      for (let i = 0; i < 8; i++)
        ball(
          '#478d96',
          x + 0.88 * Math.cos((i * Math.PI) / 4),
          3,
          z + 0.88 * Math.sin((i * Math.PI) / 4),
          0.2,
          0.34,
          0.2,
        );
      for (let i = 0; i < 10; i++)
        ball(
          gold,
          x + 0.36 * Math.sin(i * 0.628),
          5.41 + 0.36 * Math.cos(i * 0.628),
          z,
          0.16,
          0.23,
          0.16,
          -i * 0.628,
        );
      ball('#804236', x, 5.41, z, 0.27);
    } else {
      for (const d of [-1, 1]) {
        const xx = x + d * 1.82;
        piece(new T.CylinderGeometry(0.24, 0.35, 2.6, 12), ivory, xx, 1.3, z);
        ball(gold, xx, 2.74, z, 0.36, 0.55, 0.36);
        blockers.push({ x: xx, z, r: 0.56 });
      }
      for (const r of [1.5, 1.7]) ring(r, 0.079, gold, x, 1.58, z);
      for (let i = 0; i < 13; i++) {
        const a = (i * Math.PI) / 12;
        ball(
          i % 2 ? gold : ivory,
          x + Math.cos(a) * 1.87,
          1.58 + Math.sin(a) * 1.87,
          z,
          0.137,
          0.24,
          0.13,
          a - Math.PI / 2,
        );
      }
      piece(new T.CylinderGeometry(1.52, 1.58, 0.14, 44), '#ffdf86', x, 0.07, z);
      for (let i = 0; i < 12; i++)
        ball('#ffb550', x + 1.32 * Math.sin(i * 0.524), 0.16, z + 1.32 * Math.cos(i * 0.524), 0.07);
    }
  }
  finish();
  return blockers;
}
