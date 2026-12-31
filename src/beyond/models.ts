import * as T from 'three';
import { FLOWER_STAGES } from '../game/flowers';

export function models() {
  const sphere = new T.SphereGeometry(1, 20, 14),
    small = new T.SphereGeometry(1, 8, 6);
  const satin = new T.MeshStandardMaterial({ roughness: 0.72 });
  // Batch the ellipsoids of a model into one draw call, keeping its pivot free to animate.
  function batch(parent: T.Object3D, low = false) {
    const parts: { m: T.Matrix4; c: T.Color }[] = [];
    function ball(
      color: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h = w,
      d = w,
      roll = 0,
      pitch = 0,
    ) {
      const pose = new T.Object3D();
      pose.position.set(x, y, z);
      pose.rotation.set(pitch, 0, roll);
      pose.scale.set(w, h, d);
      pose.updateMatrix();
      parts.push({ m: pose.matrix, c: new T.Color(color) });
    }
    function finish() {
      const model = new T.InstancedMesh(low ? small : sphere, satin, parts.length);
      parts.forEach(({ m, c }, i) => {
        model.setMatrixAt(i, m);
        model.setColorAt(i, c);
      });
      parent.add(model);
      return model;
    }
    return { ball, finish };
  }
  function head(stage: number) {
    const def = FLOWER_STAGES[stage],
      g = new T.Group(),
      { ball, finish } = batch(g);
    const { primaryColor: p, secondaryColor: s, centerColor: c } = def;
    const seed = stage < 3,
      tulip = stage === 6,
      sunflower = stage === 8;
    const core = seed ? 0.91 : tulip ? 0.82 : 0.54;
    const ink = sunflower ? '#fffaef' : '#432942';
    if (seed) {
      ball(p, 0, 0, 0, stage === 0 ? 0.8 : core, stage === 1 ? 0.76 : 0.93, 0.86);
      if (!stage) {
        ball('#986038', -0.17, 0.76, 0, 0.37, 0.22, 0.39, 0.4);
        ball('#ffe2af', -0.42, 0.43, 0.66, 0.085, 0.18, 0.047, -0.56);
      } else if (stage === 1) {
        for (const side of [-1, 1])
          ball(side < 0 ? '#48b97d' : '#92db72', 0.39 * side, 0.88, 0, 0.56, 0.25, 0.21, side * 0.53);
      } else {
        for (const side of [-1, 1]) ball('#56b583', 0.43 * side, -0.66, 0.19, 0.54, 0.29, 0.56, side * 0.52);
        ball('#ffb1c8', 0, 0.74, 0, 0.38, 0.54, 0.45);
        for (const d of [-1, 1]) ball(p, d * 0.45, 0.52, 0.25, 0.38, 0.47, 0.43, -d * 0.42);
      }
    } else if (tulip) {
      ball(p, 0, -0.1, 0, 0.84, 0.79, 0.71);
      for (const side of [-1, 0, 1])
        ball(side === 0 ? s : p, side * 0.5, 0.34, -0.13, 0.35, 0.66, 0.42, -side * 0.38);
    } else {
      const n = [0, 0, 0, 8, 12, 6, 0, 9, 14, 10, 12][stage];
      const layers = [4, 7, 9, 10].includes(stage) ? 2 : 1;
      for (let layer = 0; layer < layers; layer++)
        for (let i = 0; i < n; i++) {
          const angle = ((i + layer * 0.5) * Math.PI * 2) / n;
          const r = layer ? 0.54 : 0.7;
          ball(
            layer ? p : layers === 2 ? s : p,
            -Math.sin(angle) * r,
            Math.cos(angle) * r,
            layer * 0.19,
            stage === 5 ? 0.41 : stage === 8 ? 0.192 : stage === 3 ? 0.336 : 0.24,
            layer ? 0.35 : 0.41,
            0.22,
            angle + (stage === 7 ? 0.55 : 0),
          );
        }
      // Raised inner petals and a scalloped pollen collar.
      for (let i = 0; i < n; i++) {
        const a = (i * Math.PI * 2) / n;
        const r = stage === 8 ? 0.44 : 0.426;
        ball(
          stage === 8 ? '#e89a38' : stage === 5 ? '#fff4bd' : c,
          -Math.sin(a) * r,
          Math.cos(a) * r,
          0.448,
          0.034,
          0.046,
          0.031,
          a,
        );
        if (stage === 9 || stage === 10 || stage === 7) {
          ball(
            stage === 7 ? '#ff8b95' : p,
            -Math.sin(a + 0.15) * 0.64,
            Math.cos(a + 0.15) * 0.64,
            0.28,
            0.15,
            0.29,
            0.097,
            a + 0.42,
          );
        }
      }
      ball(c, 0, 0, 0.24, core, core, 0.38);
      if (stage === 10)
        for (const i of [-1, 0, 1])
          ball('#ffaf26', 0.19 * i, 1.12 - 0.07 * Math.abs(i), 0, 0.095, 0.16, 0.095, -i * 0.27);
    }
    const unit = seed ? 0.95 : tulip ? 0.86 : 0.78,
      front = seed ? 0.86 : tulip ? 0.71 : 0.62;
    if (stage < 3 || tulip) {
      ball('#fff5d8', 0.31, 0.49, front * 0.7, 0.045, 0.072, 0.035, 0.48);
      ball('#fff5d8', 0.21, 0.56, front * 0.7, 0.032);
    }
    const eyes = batch(g);
    const closed = [3, 5, 7, 8, 9, 10].includes(stage);
    for (const dir of [-1, 1]) {
      const x = dir * 0.255 * unit;
      if (closed) {
        for (let j = -6; j <= 6; j++)
          ball(
            ink,
            x + j * 0.011 * unit,
            (stage === 9 || stage === 5 ? -1 : 1) * (0.04 - j * j * 0.0015) * unit,
            front - 0.018,
            0.023,
          );
      } else {
        eyes.ball(ink, x, 0.01, front - 0.024, 0.079 * unit, 0.106 * unit, 0.055);
        eyes.ball('#fff', x - 0.019, 0.046, front + 0.026, 0.022);
      }
      ball(def.cheekColor, x * 1.43, -0.13 * unit, front - 0.057, 0.114 * unit, 0.065 * unit, 0.039);
    }
    for (let j = -8; j <= 8; j++)
      ball(ink, j * 0.012 * unit, (-0.158 + j * j * 0.001) * unit, front + 0.004, 0.022 * unit);
    finish();
    if (!closed) eyes.finish().name = 'eyes';
    return g;
  }
  function scout() {
    const body = new T.Group(),
      torso = new T.Group(),
      { ball, finish } = batch(torso);
    body.add(torso);
    ball('#387e70', 0, 0.43, 0, 0.265, 0.31, 0.21);
    ball('#ffba5d', 0, 0.46, 0.19, 0.218, 0.21, 0.102);
    ball('#f79348', 0, 0.53, 0.25, 0.215, 0.1, 0.06);
    ball('#fff3b8', 0, 0.48, 0.31, 0.038);
    ball('#fff2cd', 0, 0.83, 0, 0.335, 0.31, 0.32);
    ball('#49354b', 0, 0.77, -0.316, 0.04, 0.016, 0.02);
    ball('#ff9066', 0, 1.026, 0, 0.445, 0.075, 0.42);
    ball('#ffb068', 0, 1.055, 0, 0.336, 0.215, 0.32);
    for (const d of [-1, 1]) {
      ball('#67bd7c', d * 0.105, 1.31, 0, 0.148, 0.064, 0.08, d * 0.58);
      ball('#49354b', d * 0.104, 0.84, -0.3, 0.029, 0.044, 0.033);
      ball('#ff967c', d * 0.161, 0.775, -0.276, 0.05, 0.027, 0.036);
      ball('#f5c782', d * 0.135, 0.965, -0.29, 0.027);
      ball('#f9e593', d * 0.216, 0.59, 0.133, 0.034, 0.148, 0.035, -d * 0.25);
    }
    finish();
    const arms = [-1, 1].map((d) => {
      const sleeve = batch(torso);
      sleeve.ball('#58ad91', 0, -0.06, 0, 0.089, 0.115, 0.1);
      sleeve.ball('#ffeed6', 0, -0.187, 0, 0.078, 0.104, 0.081);
      const arm = sleeve.finish();
      arm.position.set(d * 0.235, 0.59, 0);
      return arm;
    });
    const feet = [-1, 1].map((d) => {
      const b = batch(body);
      b.ball('#754a49', 0, 0, 0, 0.105, 0.116, 0.144);
      const foot = b.finish();
      foot.position.set(d * 0.13, 0.12, 0);
      return foot;
    });
    return { body, feet, torso, arms };
  }
  return { batch, head, scout };
}
