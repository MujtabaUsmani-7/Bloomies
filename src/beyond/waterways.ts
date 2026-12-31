import * as T from 'three';
import { models } from './models';
import { Rescue, type Lanterns } from './adventures';

const { PI, sin, cos } = Math;
const tau = PI * 2;
const lamps = [
  [-2.16, -2.05],
  [2.16, -2.05],
  [-2.16, 2.65],
  [2.16, 2.65],
];
export function mountWaterways(canvas: HTMLCanvasElement, game: Rescue | Lanterns, reduced: boolean) {
  const pond = game instanceof Rescue;
  const mobile = matchMedia('(pointer:coarse)').matches;
  const renderer = new T.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'low-power' });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-6, 6, 6, -6, 0.1, 100);
  scene.background = new T.Color(pond ? '#78c57d' : '#214169');
  scene.add(
    new T.HemisphereLight(
      pond ? '#fff7d9' : '#ccd9ff',
      pond ? '#fbc4a1' : '#bf93f8',
      pond ? 1.98 : 1.45,
    ),
  );
  const sun = new T.DirectionalLight(pond ? '#fff1c9' : '#fff3d1', 2.2);
  sun.position.set(-4, 9, 4);
  scene.add(sun);
  const { batch, scout, head } = models();
  const ground = batch(scene, true);
  const dark = pond ? '#297f73' : '#172948';
  function disk(color: string, r: number, y: number) {
    const patch = new T.Mesh(new T.CircleGeometry(r, 88), new T.MeshBasicMaterial({ color }));
    patch.rotation.x = -PI / 2;
    patch.position.y = y;
    scene.add(patch);
  }
  disk(pond ? '#67b782' : '#213058', 50, -0.32);
  const shades = pond
    ? ['#56bba3', '#87e6ca', '#54cfce', '#41bdca', '#34abc1']
    : ['#393469', '#594c83', '#47497a', '#32436b', '#364973'];
  shades.forEach((color, i) => disk(color, 6.92 - i * 0.43, -0.18 + 0.041 * i));
  const ringGeo = new T.RingGeometry(0.94, 1, 42);
  function ring(color: string, opacity = 0.7) {
    const band = new T.Mesh(
      ringGeo,
      new T.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false }),
    );
    band.rotation.x = -PI / 2;
    scene.add(band);
    return band;
  }
  // A low bank around the pool and a second row of foliage beyond it.
  for (let i = 0; i < 92; i++) {
    const a = (tau * i) / 92,
      x = sin(a),
      z = cos(a);
    const rim = 6.47 + 0.22 * sin(17 * a);
    ground.ball(i % 3 ? dark : pond ? '#649579' : '#51456e', x * rim, 0, z * rim, 0.51, 0.27, 0.47);
    for (let j = 0; j < 3; j++) {
      const r = 7.3 + j * 1.34 + 0.3 * cos(i * j);
      const tint = (pond ? ['#3b9361', '#5cae59', '#88c759'] : ['#293766', '#313775', '#233966'])[
        (i + j) % 3
      ];
      ground.ball(tint, x * r, 0.34, z * r, 1.15, 0.68 + 0.26 * cos(i * 5), 1.03);
    }
    if (i % 4 === 0) {
      for (let j = -1; j <= 1; j++)
        ground.ball(
          pond ? '#9cda67' : '#538594',
          x * rim + 0.14 * j,
          0.34,
          z * rim,
          0.128,
          0.52,
          0.16,
          -j * 0.56,
        );
      ground.ball(pond ? '#fff3b3' : '#f6bc63', x * rim, 0.86, z * rim, 0.11);
    }
    if (i % 3 === 0) {
      const r = 5.73 + 0.26 * sin(i);
      ground.ball(pond ? '#379c71' : '#295568', x * r, 0.03, z * r, 0.39, 0.061, 0.36);
      ground.ball(pond ? '#86cc68' : '#387380', x * r, 0.08, z * r, 0.32, 0.047, 0.32);
      if (i % 2)
        for (let j = 0; j < 6; j++)
          ground.ball(
            pond ? '#ffb5cc' : '#c68dff',
            x * r + 0.112 * sin((j * tau) / 6),
            0.14,
            z * r + 0.112 * cos((j * tau) / 6),
            0.091,
            0.099,
            0.081,
          );
      if (i % 2) ground.ball('#ffd668', x * r, 0.19, z * r, 0.095);
    }
  }

  const hero = scout();
  const pip = head(0);
  const party = new T.Group();
  party.add(hero.body, pip);
  scene.add(party);
  pip.scale.setScalar(0.25);
  pip.rotation.x = -0.66;
  const updates: ((t: number) => void)[] = [];
  const marker = new T.Vector3();
  const labels = Array.from(canvas.parentElement!.querySelectorAll<HTMLButtonElement>('.grove-lamp'));
  if (pond) {
    for (let i = 0; i < 46; i++) {
      const a = i * 2.399,
        r = Math.sqrt((i + 0.5) / 46) * 5.65;
      ground.ball(
        i % 3 ? '#76dfde' : '#aaeedd',
        r * sin(a),
        0.018,
        r * cos(a),
        0.09 + (i % 4) * 0.056,
        0.012,
        0.029,
      );
    }
    const pier = new T.Group();
    const wood = new T.MeshLambertMaterial({ color: '#bb6e36' });
    const cap = new T.MeshLambertMaterial({ color: '#ffd37b' });
    const plank = new T.BoxGeometry(1.9, 0.15, 0.294);
    for (let i = 0; i < 5; i++) {
      const slat = new T.Mesh(
        plank,
        i === 0 ? cap : i % 2 ? wood : new T.MeshLambertMaterial({ color: '#d98147' }),
      );
      slat.position.set(0, 0.08, 4.19 + i * 0.36);
      pier.add(slat);
    }
    for (const side of [-1, 1]) {
      const post = new T.Mesh(new T.CylinderGeometry(0.116, 0.14, 0.74, 10), wood);
      post.position.set(side * 0.87, 0.25, 4.24);
      pier.add(post);
    }
    scene.add(pier);
    const beacon = ring('#fffa80', 1);
    beacon.position.set(0, 0.28, game.dock.z);
    const pointer = new T.Mesh(
      new T.ConeGeometry(0.285, 0.51, 5),
      new T.MeshBasicMaterial({ color: '#ffdf40' }),
    );
    pointer.rotation.z = PI;
    scene.add(pointer);
    const hull = batch(party);
    hull.ball('#724335', 0, 0.12, 0, 0.63, 0.24, 0.98);
    hull.ball('#f29447', 0, 0.236, 0, 0.67, 0.21, 1.015);
    hull.ball('#ffdf8a', 0, 0.315, 0, 0.61, 0.154, 0.944);
    hull.ball('#a35838', 0, 0.394, 0, 0.527, 0.09, 0.845);
    for (const d of [-1, 1]) {
      hull.ball('#9b5838', d * 0.691, 0.375, 0.04, 0.07, 0.55, 0.059, d * 0.98);
      hull.ball('#ffcb73', d * 1.041, 0.1, 0.04, 0.153, 0.093, 0.219);
    }
    hull.finish();
    hero.body.position.set(0, 0.37, -0.08);
    hero.body.scale.setScalar(0.87);
    pip.position.set(0, 0.652, 0.543);
    const target = ring('#fff7bc'),
      wake = ring('#e1ffff', 0.6);
    const passengers = game.sprouts.map((s, i) => {
      const pad = new T.Group(),
        leaves = batch(pad);
      leaves.ball('#1b8275', 0, 0, 0, 0.58, 0.12, 0.54);
      leaves.ball('#9ad35a', 0, 0.063, 0, 0.56, 0.087, 0.51);
      leaves.finish();
      const sprout = head(i % 2 ? 2 : 1);
      sprout.rotation.x = -0.81;
      sprout.scale.setScalar(0.46);
      pad.add(sprout);
      const path = ring('#fff7b4');
      scene.add(pad);
      return { s, pad, sprout, path };
    });
    for (const e of game.eddies) {
      const swirl = new T.Group(),
        ink = batch(swirl, true);
      ink.ball('#336299', 0, 0.026, 0, 0.77, 0.065, 0.77);
      ink.ball('#293d82', 0, 0.057, 0, 0.52, 0.055, 0.52);
      for (let j = 0; j < 38; j++) {
        const angle = j * 0.31,
          r = 0.12 + 0.017 * j;
        ink.ball(
          j % 12 < 2 ? '#ffffff' : '#93d7fc',
          sin(angle) * r,
          0.114,
          cos(angle) * r,
          0.083,
          0.034,
          0.084,
        );
      }
      ink.finish();
      swirl.position.set(e.x, 0, e.z);
      scene.add(swirl);
      updates.push((t) => {
        swirl.rotation.y = t * 2.2;
      });
    }
    updates.push((t) => {
      const { x, z } = game.boat;
      beacon.visible = pointer.visible = game.rescued === 4;
      beacon.scale.setScalar(0.91 + 0.12 * sin(t * 6));
      pointer.position.set(0, 1 + 0.18 * sin(t * 6), game.dock.z);
      cap.emissive.setHex(beacon.visible ? 0x996208 : 0);
      party.position.set(x, 0.05 * sin(t * 4), z);
      party.rotation.y = game.facing;
      party.rotation.z = 0.045 * cos(t * 3) + game.bump * 0.09 * sin(t * 16);
      wake.position.set(x, 0.056, z);
      wake.scale.setScalar(0.94 + 0.05 * sin(t * 4));
      target.visible = !!game.target && Math.hypot(game.target.x - x, game.target.z - z) > 0.2;
      if (game.target) target.position.set(game.target.x, 0.04, game.target.z);
      target.scale.setScalar(0.24 + 0.05 * sin(t * 5));
      passengers.forEach(({ s, pad, sprout, path }, i) => {
        path.visible = !s.saved;
        pad.scale.setScalar(s.saved ? 0.66 : 1);
        pad.position.set(s.x, 0.107, s.z);
        sprout.position.y = 0.51 + 0.06 * sin(t * 3 + i);
        sprout.rotation.z = 0.11 * sin(i + t * 2);
        path.position.set(s.x, 0.038, s.z);
        path.scale.setScalar(0.73 + 0.054 * sin(i + t * 4));
      });
    });
  } else {
    // The path through the lantern flowers lights one stepping stone per phrase.
    for (let i = 0; i < 15; i++) {
      ground.ball(i % 2 ? '#5e6896' : '#6174a4', sin(i) * 0.16, 0.01, 5.4 - i * 0.77, 0.756, 0.06, 0.38);
    }
    hero.body.rotation.y = PI;
    hero.body.scale.setScalar(1.15);
    party.position.set(0, 0.06, 0.6);
    pip.position.set(0.73, 0.42, 0.15);
    const fly = new T.Group(),
      insect = batch(fly);
    insect.ball('#ffb532', 0, 0, 0, 0.206, 0.23, 0.23);
    insect.ball('#fff7a1', 0, 0.09, 0.1, 0.18);
    for (const d of [-1, 1]) insect.ball('#ffffec', d * 0.24, 0.13, 0, 0.18, 0.093, 0.134, d * 0.41);
    insect.finish();
    scene.add(fly);
    const fire = ring('#fff1a2', 0.84);
    fire.scale.setScalar(0.54);
    const core = new T.Mesh(
      new T.SphereGeometry(0.15, 12, 8),
      new T.MeshBasicMaterial({ color: '#fffcb5' }),
    );
    core.position.set(0, 0.16, 0.09);
    fly.add(core);
    const dots = batch(scene, true);
    for (let i = 0; i < 75; i++) {
      const a = i * 2.399,
        r = 3 + (i % 11) * 0.47;
      dots.ball('#fff096', r * cos(a), 0.3 + (i % 6) * 0.17, r * sin(a), i % 3 ? 0.036 : 0.069);
    }
    dots.finish();
    const light = new T.PointLight('#ffe074', 5.4, 5);
    scene.add(light);
    const marks = Array.from({ length: 3 }, (_, i) => {
      const circle = ring('#fff283');
      circle.position.set(0, 0.125, -1.43 - i * 0.77);
      circle.scale.setScalar(0.29);
      return circle;
    });
    const buds = lamps.map(([x, z], i) => {
      ground.ball('#14264e', x, 0.015, z, 1.56, 0.076, 1.38);
      for (let j = 0; j < 8; j++) {
        const a = (j * PI) / 4;
        ground.ball(
          j % 2 ? '#328a89' : '#2f7587',
          x + sin(a) * 0.94,
          0.22,
          z + cos(a) * 0.94,
          0.495,
          0.23,
          0.462,
        );
      }
      const f = head([3, 4, 5, 7][i]);
      f.position.set(x, 0.75, z);
      f.rotation.x = -0.92;
      scene.add(f);
      const halo = ring('#ffef76', 1);
      halo.position.set(x, 0.256, z);
      return { f, halo };
    });
    updates.push((t) => {
      const lit = game.bright;
      marks.forEach((m, i) => (m.visible = game.rounds > i));
      buds.forEach(({ f, halo }, i) => {
        const on = lit === i;
        halo.visible = on;
        halo.scale.setScalar(1.65 + 0.058 * sin(t * 10));
        f.scale.setScalar(on ? 1.29 : 1.04);
        f.position.y = (on ? 1.05 : 0.75) + 0.056 * sin(t * 2 + i);
        f.rotation.z = 0.065 * sin(i + t * 2);
      });
      const [x, z] = lamps[lit] ?? [0, -0.56];
      const side = lit >= 0 ? -Math.sign(x) * 1.11 : 0;
      fly.position.set(x + side, 1.86 + 0.085 * sin(t * 6), z - 0.62);
      fly.scale.setScalar(lit >= 0 ? 1.2 : 1);
      fire.position.copy(fly.position);
      fire.visible = lit >= 0;
      light.position.set(x, 2.6, z + 1);
      hero.torso.rotation.z = -0.13 * Math.sign(x);
      hero.torso.position.y = 0.043 * cos(t * 3);
    });
  }
  ground.finish();
  const pitch = 0.97;
  camera.position.set(0, sin(pitch) * 20, cos(pitch) * 20);
  camera.lookAt(0, 0, 0);
  let unit = 1,
    cx = 0,
    cy = 0;
  let quality = mobile ? 1.34 : 1.55,
    slow = 0;
  function resize() {
    const width = canvas.clientWidth || 1,
      height = canvas.clientHeight || 1;
    const short = height <= 520;
    const top = short ? 66 : 118,
      bottom = short ? 22 : 68;
    unit = Math.max(1, Math.min(width / 10.55, (height - top - bottom) / 8.85));
    cx = width / 2;
    cy = (height + top - bottom) / 2;
    camera.left = -cx / unit;
    camera.right = cx / unit;
    camera.top = cy / unit;
    camera.bottom = -(height - cy) / unit;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(
      Math.min(quality, devicePixelRatio || 1, Math.sqrt(1450000 / (width * height))),
    );
    renderer.setSize(width, height, false);
    labels.forEach((el, i) => {
      const [x, z] = lamps[i];
      el.style.left = cx + x * unit + 'px';
      el.style.top = cy + (z * sin(pitch) - 0.75 * cos(pitch)) * unit + 'px';
      el.style.width = el.style.height = Math.max(48, unit * 3.16) + 'px';
    });
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return {
    point(x: number, y: number) {
      const r = canvas.getBoundingClientRect();
      marker.set((x - r.left - cx) / unit, 0, (y - r.top - cy) / unit / sin(pitch));
      return { x: marker.x, z: marker.z };
    },
    draw(time: number, dt: number) {
      if (dt > 0.04 && quality > 0.82 && ++slow > 24) {
        quality = Math.max(0.82, quality - 0.21);
        slow = 0;
        resize();
      }
      updates.forEach((fn) => fn(reduced ? 0 : time));
      renderer.render(scene, camera);
    },
    dispose() {
      observer.disconnect();
      const assets = new Set<T.Material | T.BufferGeometry>();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          assets.add(o.geometry);
          assets.add(o.material);
          if (o instanceof T.InstancedMesh) o.dispose();
        }
      });
      assets.forEach((a) => a.dispose());
      renderer.dispose();
    },
  };
}
