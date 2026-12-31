import * as T from 'three';
import { models } from './models';
import { LANE, type Chase } from './chase';
import type { PotSkinDef } from '../game/types';

const { sin, cos, PI } = Math;
export function rootRun(
  canvas: HTMLCanvasElement,
  run: Chase,
  skin: PotSkinDef,
  species: number[],
  reduced: boolean,
) {
  const mobile = matchMedia('(pointer:coarse)').matches;
  const renderer = new T.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'low-power' });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(52, 1, 0.1, 60);
  scene.background = new T.Color('#fff1b8');
  scene.fog = new T.Fog('#ffedb5', 11, 39);
  const sun = new T.DirectionalLight('#fff0bd', 2.5);
  sun.position.set(4, 8, 2);
  scene.add(new T.HemisphereLight('#fffcf3', '#efa5ac', 1.64), sun);
  const edge = new T.DirectionalLight('#fcffa3', 2.1);
  edge.position.set(-3, 4, -7);
  scene.add(edge);
  const { batch, scout, head } = models();
  const hero = scout();
  hero.body.scale.setScalar(1.18);
  scene.add(hero.body);
  // Pip rides in the backpack and looks back at the pursuing worm.
  const pip = head(0);
  pip.scale.setScalar(0.165);
  pip.position.set(0, 0.65, 0.291);
  hero.torso.add(pip);
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 24),
    new T.MeshBasicMaterial({ color: '#5b3934', transparent: true, opacity: 0.34 }),
  );
  shadow.rotation.x = -PI / 2;
  scene.add(shadow);
  const soil = new T.Mesh(
    new T.BoxGeometry(20, 0.6, 56),
    new T.MeshLambertMaterial({ color: '#926049' }),
  );
  soil.position.set(0, -0.49, -19);
  scene.add(soil);

  // Recycle short sections of the root tunnel. Each patch of path, leaf litter
  // and overhead roots is one instanced draw, regardless of the run length.
  const tunnel = Array.from({ length: 7 }, (_, i) => {
    const g = new T.Group();
    const { ball, finish } = batch(g, true);
    for (const lane of [-1, 0, 1]) {
      for (let j = 0; j < 5; j++) {
        const z = -j * 1.6;
        ball(
          ['#cc9160', '#d49861', '#ce915c', '#e5a574'][(i + j + lane + 5) % 4],
          lane * LANE,
          -0.21,
          z,
          1.13,
          0.235,
          1.16,
        );
        ball('#ad7750', lane * LANE + 0.37, -0.008, z - 0.14, 0.085, 0.018, 0.055);
        if (lane < 1) ball('#fff5c3', lane * LANE + 0.81, -0.016, z, 0.035, 0.026, 0.37);
      }
    }
    for (const d of [-1, 1]) {
      ball('#8d4f44', d * 6, 1.3, -3, 3.1, 4, 6);
      for (let j = 0; j < 15; j++) {
        const z = -j * 0.54;
        ball(
          j % 3 ? '#85b963' : '#a9d162',
          d * (3.42 + sin(j) * 0.08),
          0.16,
          z,
          0.94,
          0.5 + 0.16 * cos(j),
          0.76,
        );
        ball(j % 3 ? '#ffc57e' : '#f4a065', d * 2.56, 0.01, z, 0.14, 0.13, 0.29);
        ball(
          j % 2 ? '#419269' : '#5caa61',
          d * (3.17 + 0.22 * cos(j)),
          0.77,
          z,
          0.21,
          0.53,
          0.25,
          d * (0.6 + sin(j * 3)),
        );
        if (j % 4 === 0) {
          ball('#ffdc91', d * 2.84, 0.59, z, 0.07, 0.2, 0.07);
          ball(i % 2 ? '#ffa567' : '#ff8c9f', d * 2.84, 0.78, z, 0.25, 0.14, 0.22);
        }
      }
      for (let j = 0; j < 9; j++) {
        const a = ((j + 0.5) * PI) / 18;
        const x = 4.8 * cos(a),
          y = 6.4 * sin(a);
        ball(j % 2 ? '#ad6546' : '#a96044', d * x, y, -5, 0.7, 1.23, 0.64, d * a);
        ball('#da9056', d * x, y, -4.48, 0.18, 1, 0.18, d * a);
        ball(j % 3 ? '#529c60' : '#90c353', d * x, y + 0.3, -4.9, 0.77, 1.04, 0.75, d * a);
        if (j > 3) ball('#d4e26d', d * x, y - 0.37, -4.7, 0.3, 0.69, 0.34, d * 0.56);
        ball('#ffe77e', d * (2.7 + 0.46 * sin(j)), 1.4 + j * 0.32, -j * 0.79, 0.046);
      }
    }
    finish();
    const sign = head(species[i % species.length] ?? 0);
    const side = i % 2 ? -1 : 1;
    sign.position.set(side * 3.27, 1.73, -2.3);
    sign.rotation.y = -side * 0.46;
    sign.scale.setScalar(0.79);
    g.add(sign);
    scene.add(g);
    return { g, sign };
  });

  // A segmented earthworm underneath the pot. Its head turns towards the
  // player during the reveal, then tracks the runner with a delayed tail.
  const worm = new T.Group(),
    face = new T.Group();
  face.rotation.order = 'YXZ';
  worm.add(face);
  const w = batch(face);
  w.ball('#d54572', 0, 0, 0, 0.8, 0.66, 0.74);
  w.ball('#ff7783', 0, 0.04, -0.16, 0.77, 0.64, 0.66);
  w.ball('#7a2852', 0, -0.08, -0.755, 0.43, 0.25, 0.104);
  w.ball('#ffabb2', 0, -0.18, -0.806, 0.23, 0.113, 0.08);
  for (const d of [-1, 1]) {
    w.ball('#fff6d6', d * 0.29, 0.45, -0.36, 0.29, 0.33, 0.31);
    w.ball('#3b2445', d * 0.265, 0.47, -0.592, 0.155, 0.19, 0.11);
    w.ball('#ffffff', d * 0.26 - 0.045, 0.54, -0.69, 0.054);
    w.ball('#ffaf8c', d * 0.49, 0.04, -0.63, 0.144, 0.068, 0.041);
    w.ball('#fff8dd', d * 0.135, 0.04, -0.848, 0.092, 0.117, 0.046);
    w.ball('#982454', d * 0.28, 0.743, -0.43, 0.22, 0.069, 0.07, d * 0.32);
    w.ball('#ffdf78', d * 0.62, 0.29, 0.08, 0.06, 0.085, 0.09);
  }
  w.finish();
  const rings = Array.from({ length: 8 }, (_, i) => {
    const s = batch(worm);
    s.ball(i % 2 ? '#fb6b78' : '#de4b77', 0, 0, 0, 0.7, 0.56, 0.68);
    s.ball(i === 1 ? '#ffd57e' : '#ffab8b', 0, 0.28, 0.04, 0.56, 0.33, 0.32);
    s.ball('#fff5ba', -0.22, 0.56, 0.03, 0.09, 0.052, 0.12);
    return s.finish();
  });
  scene.add(worm);

  const wormShade = shadow.clone();
  wormShade.material = shadow.material.clone();
  wormShade.material.opacity = 0.23;
  scene.add(wormShade);
  const sparks = batch(scene, true);
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6;
    sparks.ball(i % 2 ? '#ffcc22' : '#fff7ac', cos(a), sin(a), 0, 0.05, 0.14, 0.06, a - PI / 2);
  }
  const spray = sparks.finish();

  const dropGeo = new T.LatheGeometry(
    [
      new T.Vector2(0, -0.35),
      new T.Vector2(0.23, -0.27),
      new T.Vector2(0.31, -0.08),
      new T.Vector2(0.28, 0.09),
      new T.Vector2(0.1, 0.34),
      new T.Vector2(0, 0.56),
    ],
    16,
  );
  const gold = new T.MeshStandardMaterial({
    color: '#ffc106',
    emissive: '#dd6b00',
    emissiveIntensity: 0.62,
    roughness: 0.29,
  });
  const halo = new T.Mesh(
    new T.TorusGeometry(0.52, 0.027, 6, 32),
    new T.MeshBasicMaterial({ color: '#fff8a6' }),
  );
  const glint = new T.Mesh(
    new T.SphereGeometry(0.078, 8, 6),
    new T.MeshBasicMaterial({ color: '#ffffe4' }),
  );
  glint.scale.y = 1.82;
  glint.position.set(-0.14, 0.036, 0.249);
  const cues = run.rows.map((row) => {
    const group = new T.Group();
    const drop = new T.Mesh(dropGeo, gold);
    drop.add(halo.clone(), glint.clone());
    drop.position.x = row.sap * LANE;
    group.add(drop);
    const high = row.blocks.length === 3;
    if (row.blocks.length) {
      const b = batch(group);
      for (const lane of row.blocks) {
        const x = lane * LANE;
        b.ball('#793442', x, 0.04, 0, 0.66, 0.075, 0.46);
        b.ball('#ffc9a3', x, 0.34, 0, 0.346, 0.4, 0.3);
        b.ball('#b41f48', x, 0.58, 0, 0.685, 0.285, 0.553);
        b.ball('#ed3d4d', x, 0.717, 0, 0.647, 0.312, 0.509);
        for (const dir of [-1, 1]) {
          b.ball('#fff8df', x + dir * 0.28, 0.83, 0.398, 0.106, 0.088, 0.06);
          b.ball('#903447', x + dir * 0.094, 0.27, 0.286, 0.033, 0.073, 0.021);
        }
        b.ball('#fff4c9', x, 0.962, 0.23, 0.126, 0.044, 0.123);
      }
      b.finish();
    }
    scene.add(group);
    return { row, group, drop, high };
  });

  // At the end the ceramic mouth of this very pot opens back onto the board.
  const arch = new T.Group();
  for (const [r, width, color] of [
    [3.65, 0.56, skin.potColor],
    [3.3, 0.16, skin.potRimColor],
    [3.09, 0.09, '#ffe49d'],
  ] as const) {
    arch.add(new T.Mesh(new T.TorusGeometry(r, width, 10, 48), new T.MeshLambertMaterial({ color })));
  }
  const light = new T.Mesh(
    new T.CircleGeometry(3.12, 48),
    new T.MeshBasicMaterial({ color: '#fff8c9' }),
  );
  arch.add(light);
  scene.add(arch);
  const dust = new T.BufferGeometry();
  const specks = Array.from({ length: 90 }, (_, i) => [
    sin(2.31 * i) * 3.7,
    1 + cos(i) * 1.3 + (i % 4),
    -i * 0.36,
  ]).flat();
  dust.setAttribute('position', new T.Float32BufferAttribute(specks, 3));
  const pollen = new T.Points(dust, new T.PointsMaterial({ color: '#ffffa0', size: 0.051 }));
  scene.add(pollen);

  let scale = mobile ? 1.24 : 1.6;
  const resize = () => {
    const width = canvas.clientWidth || 1,
      height = canvas.clientHeight || 1;
    camera.aspect = width / height;
    camera.fov = T.MathUtils.clamp(52 + (1 - camera.aspect) * 42, 48, 82);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(
      Math.min(scale, window.devicePixelRatio || 1, Math.sqrt(1550000 / (width * height))),
    );
    renderer.setSize(width, height, false);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  let slow = 0;
  const draw = (time: number, reveal: number, dt: number) => {
    if (dt > 0.039 && scale > 0.87 && ++slow >= 18) {
      scale = Math.max(0.86, scale - 0.22);
      resize();
      slow = 0;
    }
    const t = run.distance,
      stride = t * 2.12,
      hop = run.height;
    const turn = Math.max(-1, Math.min(1, run.lane - run.x));
    const portrait = Math.max(0, 1 - camera.aspect);
    const pitch = 0.412 - 0.123 * portrait;
    const close = 1 - reveal;
    camera.position.set(
      reduced ? 0 : run.x * 0.31,
      4.65 + portrait * 1.23 + close * 0.56,
      7.3 + portrait * 1.56 + close * 0.21,
    );
    camera.rotation.x = -pitch - close * 0.095;
    if (!reduced) camera.rotation.z = run.flash * 0.036 * sin(time * 48);
    hero.body.position.set(run.x * LANE + close * 0.68, hop, 0);
    hero.torso.position.y = 0.044 * Math.abs(sin(stride));
    hero.torso.rotation.z = -0.19 * turn + 0.035 * sin(stride);
    hero.torso.rotation.x = -0.13 - 0.11 * hop;
    pip.rotation.z = 0.22 * sin(stride * 0.5);
    pip.position.y = 0.65 + 0.04 * run.shine;
    spray.visible = !reduced && run.shine > 0;
    if (spray.visible) {
      spray.position.set(hero.body.position.x, hop + 0.97, 0.38);
      spray.scale.setScalar(1.4 - run.shine * 2.6);
      spray.rotation.z = time * 1.3;
    }
    hero.body.rotation.y = -0.23 * turn;
    hero.feet.forEach((foot, i) => {
      const s = (i ? 1 : -1) * sin(stride);
      foot.position.z = 0.19 * s;
      foot.position.y = 0.12 + 0.16 * Math.max(0, cos(stride) * (i ? 1 : -1));
      foot.rotation.x = s * 0.56;
      hero.arms[i].rotation.x = 0.95 * s;
      hero.arms[i].rotation.z = (i ? 1 : -1) * (0.21 + hop * 0.55);
    });
    shadow.position.set(hero.body.position.x, 0.037, 0);
    shadow.scale.set(0.47 - hop * 0.07, 0.34, 1);
    tunnel.forEach(({ g, sign }, i) => {
      g.position.z = ((t + 8 * i + 48) % 56) - 40;
      g.visible = g.position.z > -31;
      sign.rotation.z = 0.11 * sin(time * 2.7 + i);
    });
    pollen.position.z = t % 5;
    pollen.position.y = 0.16 * sin(time * 1.5);
    const gap = run.result === 'caught' ? 0.45 : 2.48 + portrait * 1.15 - run.hits * 0.39;
    const wiggle = time * 5;
    const front = run.x * LANE * 0.68;
    // Lift the head out of the burrow, with the tail curled to the side.
    // Once the pursuit starts, follow the runner with a travelling wave.
    const wave = 0.69 * sin(wiggle);
    face.scale.setScalar(0.8 + close * 0.34);
    face.position.set(
      front + wave * (1 - close) - 0.77 * close,
      0.62 + 0.055 * cos(wiggle * 2) + close * 0.77,
      gap,
    );
    wormShade.position.set(face.position.x, 0.04, gap + 0.3);
    wormShade.scale.set(0.66, 0.86, 1);
    face.rotation.y = close * PI + 0.22 * cos(wiggle);
    face.rotation.x = 0.1 + close * 0.52;
    rings.forEach((part, i) => {
      const sway = 0.71 * sin(wiggle - (i + 1) * 0.64);
      part.position.set(
        front + sway * reveal + (-0.48 + 0.51 * i) * close,
        0.43 + 0.063 * sin(wiggle + i) + close * Math.max(0, 0.46 - i * 0.25),
        gap + 0.5 + i * 0.48 - 0.38 * close * i,
      );
      part.scale.setScalar(0.82 - 0.036 * i);
    });
    cues.forEach(({ row, group, drop, high }) => {
      const z = t - row.distance;
      group.visible = z >= -34 && z < 1.48;
      if (!group.visible) return;
      group.position.z = z;
      drop.visible = !row.passed;
      drop.position.y = (high ? 1.91 : 0.92) + 0.075 * sin(time * 4 + row.distance);
      drop.rotation.y = 0.24 * sin(time * 4);
    });
    arch.position.set(0, 1.15, t - run.finish);
    renderer.render(scene, camera);
  };
  return {
    draw,
    dispose() {
      observer.disconnect();
      const resources = new Set<T.Material | T.BufferGeometry>();
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.Points) {
          resources.add(obj.geometry);
          resources.add(obj.material);
          if (obj instanceof T.InstancedMesh) obj.dispose();
        }
      });
      resources.forEach((r) => r.dispose());
      renderer.dispose();
    },
  };
}
