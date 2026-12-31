import {flight as flyPollen} from './flight';
import { route } from './route';
import { sites } from './sites';
import { landmarks } from './landmarks';
import type { Trail, Discovery } from './quests';
import * as T from 'three';
import type { Visit } from './Beyond';
import type { PotSkinDef } from '../game/types';
import { FLOWER_STAGES } from '../game/flowers';
import { models } from './models';

type Controls = { watering: boolean; site: number; next: boolean; paused: boolean; exit: boolean };
const { sin, cos, PI, hypot } = Math,
  tau = 2 * PI;
const { clamp, lerp, smoothstep } = T.MathUtils;

export function mount(
  root: HTMLElement,
  visit: Visit,
  skin: PotSkinDef,
  input: Controls,
  leave: () => void,
  trail: Trail,
  discover: (item: Discovery) => void,
  prompt: (stage: number) => void,
  selectBed: (index: number) => void,
  setWalking:(on:boolean)=>void,
  ready: () => void,
) {
  const canvas = document.createElement('canvas');
  const mobile = matchMedia('(pointer: coarse)').matches;
  const renderer = new T.WebGLRenderer({ canvas, antialias: !mobile, alpha: false });
  root.prepend(canvas);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(57, 1, 0.05, 110);
  const golden = new T.Color(0xffcb58);
  const sky = '#ffefd7';
  scene.background = new T.Color(sky);
  const fog = new T.Fog(sky, 12, 37);
  scene.fog = fog;
  scene.add(new T.HemisphereLight(0xfff8ec, 0xffdfeb, 1.87));
  const sun = new T.DirectionalLight(0xfff3da, 2.05);
  sun.position.set(-5, 10, 6);
  scene.add(sun);
  const rim = new T.DirectionalLight(0xffe5c4, 1.45);
  rim.position.set(4, 3, -7);
  scene.add(rim);
  let seed = 7463;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { batch, head, scout } = models();
  function solid(geo: T.BufferGeometry, color: string, y: number) {
    const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ color }));
    mesh.position.y = y;
    scene.add(mesh);
    return mesh;
  }
  solid(new T.CylinderGeometry(10, 8, 4, 80), '#9acb79', -2);
  solid(new T.CylinderGeometry(10.2, 8.7, 4, 80), skin.potColor, -2.04);
  for (const [y, r, c] of [
    [0.12, 0.42, skin.potColor],
    [0.49, 0.24, skin.potRimColor],
    [-0.44, 0.16, skin.potShadowColor],
  ] as const)
    solid(new T.TorusGeometry(10, r, 14, 100), c, y).rotation.x = PI / 2;
  const path = (z: number) => 1.18 * sin((z - 3.3) * 0.56) * (1 - smoothstep(z, 3.3, 5.5));
  const skyGeometry = new T.SphereGeometry(80, 32, 22);
  const skyColors = [];
  const vertices = skyGeometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const color = new T.Color(sky).lerp(
      new T.Color('#83d9f4'),
      smoothstep(vertices.getY(i) / 80, 0.03, 0.58),
    );
    skyColors.push(color.r, color.g, color.b);
  }
  skyGeometry.setAttribute('color', new T.Float32BufferAttribute(skyColors, 3));
  const skyMaterial = new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true, fog: false });
  scene.add(new T.Mesh(skyGeometry, skyMaterial));
  const land = batch(scene, true);
  const far = batch(scene, true);
  for (let i = 0; i < 50; i++) {
    const a = (i * tau) / 50;
    far.ball(i % 2 ? '#71bda1' : '#99cfac', cos(a) * 21, -2, sin(a) * 21, 5, 4 + rand() * 6, 5);
    if (i % 4 === 0)
      for (let j = -1; j < 2; j++)
        far.ball(
          '#fffdf4',
          cos(a) * 20 + j * 1.6,
          8 + sin(a * 5) * 2 - Math.abs(j) * 0.72,
          sin(a) * 20,
          2,
          1.35,
          1.6,
        );
  }
  far.finish();
  for (let i = 0; i < 470; i++) {
    const a = rand() * tau,
      r = Math.sqrt(rand()) * 9.67,
      x = cos(a) * r,
      z = sin(a) * r;
    if (hypot((x + 5.5) / 2.4, (z + 1.6) / 1.7) < 1.1) continue;
    land.ball(i % 2 ? '#acd883' : '#92c776', x, -0.015, z, 0.25 + rand() * 0.6, 0.024, 0.22 + rand() * 0.38);
    if ((i % 3 === 0 || r > 8) && Math.abs(x - path(z)) > 1.13) {
      for (const d of [-1, 0, 1])
        land.ball(
          d === 0 ? '#6aad68' : '#84c36a',
          x + 0.08 * d,
          0.1,
          z,
          0.046,
          0.15 + rand() * 0.17,
          0.044,
          -d * 0.53,
        );
      if (i % 4 === 0) land.ball(i % 8 ? '#fff6dd' : '#ffbfce', x, 0.31, z, 0.075);
    }
  }
  // A curved trail runs from the spawn point to the far rim.
  for (let i = 0; i < 25; i++) {
    const z = 5.9 - i * 0.56;
    land.ball(i % 2 ? '#efe0ab' : '#eed6a3', path(z), 0.014, z, 0.89, 0.038, 0.62);
  }
  const shadowGeo = new T.CircleGeometry(1, 32);
  const shadowMat = new T.MeshBasicMaterial({
    color: '#416535',
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
  });
  function shadow(x: number, z: number, r: number) {
    const m = new T.Mesh(shadowGeo, shadowMat);
    m.rotation.x = -PI / 2;
    m.position.set(x, 0.057, z);
    m.scale.set(r, 0.65 * r, 1);
    scene.add(m);
    return m;
  }
  const plants: {
    x: number;
    z: number;
    h: number;
    r: number;
    stage: number;
    face: T.Group;
    stem: T.Object3D;
    material: T.Material;
    phase: number;
  }[] = [];
  function plant(x: number, z: number, stage: number, r: number, h: number) {
    const face = head(stage);
    face.position.set(x, h, z);
    face.scale.setScalar(r);
    scene.add(face);
    const stalk = batch(scene, true);
    shadow(x, z, r * 0.96);
    stalk.ball('#559f63', x, h * 0.49, z, 0.083 * r, h * 0.57, 0.083 * r);
    if (stage !== 0)
      for (const dir of [-1, 1]) {
        stalk.ball(
          dir < 0 ? '#48a978' : '#77c46a',
          x + dir * 0.33 * r,
          h * 0.31,
          z,
          0.45 * r,
          0.15 * r,
          0.21 * r,
          dir * 0.49,
        );
      }
    const stem = stalk.finish();
    const material = stem.material.clone();
    stem.material = material;
    face.traverse((mesh) => {
      if (mesh instanceof T.Mesh) mesh.material = material;
    });
    plants.push({ material, stage, x, z, h, r, face, stem, phase: rand() * tau });
  }
  const beds = [
    [-1.75, 3.25],
    [1.8, 2.7],
    [-2.25, 0.12],
    [2, -1.3],
    [-2.35, -3.7],
    [3.15, -4.9],
    [-5.5, 3.5],
    [5.65, 2.75],
    [6.7, -0.2],
    [-5.4, -4.87],
    [0, -8.3],
  ];
  for (const stage of visit.species) {
    const [x, z] = beds[stage],
      r = 0.65 + FLOWER_STAGES[stage].radius / 195;
    plant(x, z, stage, r, stage === 0 ? r : stage === 8 ? 3.1 : stage === 10 ? 1.55 : 1.15 + r * 0.72);
  }
  const obstacles = landmarks(scene, visit.species, batch);
  for (const f of plants) obstacles.push({ x: f.x, z: f.z, r: 0.38 + f.r * 0.35 });
  // Low hedges frame the collection without showing undiscovered species.
  for (let i = 0; i < 63; i++) {
    const a = (tau * i) / 63;
    if (Math.cos(a) > 0.95) continue;
    land.ball(
      i % 3 ? '#79bc81' : '#67b59b',
      9.13 * sin(a),
      0.18,
      -9.13 * cos(a),
      0.92,
      0.59 + rand() * 0.55,
      0.71,
    );
  }
  land.finish();
  const burst = new T.Group();
  const sparkle = new T.OctahedronGeometry(0.085);
  const shine = new T.MeshBasicMaterial({ color: '#fff6a0' });
  for (let i = 0; i < 18; i++) burst.add(new T.Mesh(sparkle, shine));
  scene.add(burst);
  let bloomTime = -1;
  let cancelPollen=()=>{};
  let gathered=trail.pollen.toString(2).split('1').length-1;
  function celebrate(plant: T.Group) {
    if (reduced) return;
    bloomTime = time;
    burst.position.copy(plant.position);
    burst.position.y += 1.05;
  }
  const hero = scout(),
    pos = hero.body.position;
  pos.set(0, 0, 5.5);
  scene.add(hero.body);
  const shade = shadow(0, 5.5, 0.43);
  let bed = -1, navigating=false;
  const gardens: {
    plant: T.Group;
    crown: T.Group;
    material:T.Material;
    progress: number;
    opened: number;
    established: boolean;
  }[] = [];
  let lift = 0,
    revealUntil = 0;
  const sight = new T.Line3(),
    closestPoint = new T.Vector3(),
    focus = new T.Vector3();
  const tokens = [
    [0.67, 3.65],
    [-3.2, 1.55],
    [-3.45, -2.7],
  ].map(([x, z], index) => {
    const token = new T.Group();
    const garden = new T.Group();
    garden.position.set(x, 0.02, z - 0.35);
    const sprig = batch(garden);
    sprig.ball('#49885b', 0, 0.29, 0, 0.037, 0.32, 0.037);
    for (const side of [-1, 1]) sprig.ball('#82c65b', side * 0.14, 0.24, 0, 0.19, 0.073, 0.1, side * 0.46);
    const stem=sprig.finish();
    const material=stem.material.clone();
    material.transparent=true;
    stem.material=material;
    const crown = new T.Group();
    crown.position.y = 0.61;
    garden.add(crown);
    const petals = batch(crown);
    for (let j = 0; j < 8; j++) {
      const angle = (j * tau) / 8;
      petals.ball(
        ['#ff7698', '#fff1a2', '#c593ff'][index],
        0.23 * cos(angle),
        0.23 * sin(angle),
        0,
        0.205,
        0.144,
        0.11,
        angle,
      );
    }
    petals.ball('#ffa729', 0, 0, 0.1, 0.174);
    for(const side of [-1,1]){
      petals.ball('#58383f',side*.062,.022,.263,.019,.031,.018);
      petals.ball('#ff807a',side*.096,-.028,.242,.028,.013,.012);
      petals.ball('#663139',side*.015,-.033,.272,.02,.008,.008,side*.38);
    }
    petals.finish().material=material;
    scene.add(garden);
    const established = !!((trail.planted ?? trail.pollen) & (1 << index));
    gardens.push({ plant: garden, crown, material, progress: 0, opened: -Infinity, established });
    const star = new T.Mesh(
      new T.SphereGeometry(0.175, 14, 10),
      new T.MeshBasicMaterial({ color: '#37bbfc' }),
    );
    star.scale.y = 1.18;
    const tip = new T.Mesh(new T.ConeGeometry(0.16, 0.3, 14), star.material);
    tip.position.y = 0.2;
    star.add(tip);
    token.add(star);
    const ring = new T.Mesh(
      new T.TorusGeometry(0.33, 0.028, 8, 24),
      new T.MeshBasicMaterial({ color: '#efffff' }),
    );
    token.add(ring);
    token.position.set(x, 0.8, z);
    token.visible = !(trail.pollen & (1 << index));
    scene.add(token);
    return token;
  });
  const stream = new T.Group();
  scene.add(stream);
  const bead = new T.Mesh(new T.SphereGeometry(0.042, 8, 6), new T.MeshBasicMaterial({ color: '#72e6ff' }));
  for (let i = 0; i < 10; i++) stream.add(bead.clone());
  const butterflies = [0, 1, 2].map((index) => {
    const insect = new T.Group();
    const wings = [-1, 1].map((dir) => {
      const half = batch(insect);
      half.ball(
        ['#ff92bd', '#ffb537', '#ab86ed'][index],
        dir * 0.16,
        0.04,
        0,
        0.177,
        0.23,
        0.034,
        -dir * 0.7,
      );
      half.ball('#fff2ba', dir * 0.18, 0.1, 0.032, 0.048, 0.071, 0.018);
      half.ball('#ffdb85', dir * 0.1, -0.13, 0, 0.108, 0.113, 0.026);
      return half.finish();
    });
    scene.add(insect);
    return { insect, wings };
  });
  const dust = new T.BufferGeometry();
  const specks = Array.from({ length: 190 }, () => [rand() * 20 - 10, rand() * 6, rand() * 20 - 10]).flat();
  dust.setAttribute('position', new T.Float32BufferAttribute(specks, 3));
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const brush = dot.getContext('2d')!;
  const glow = brush.createRadialGradient(16, 16, 0, 16, 16, 16);
  glow.addColorStop(0, '#fff');
  glow.addColorStop(0.38, '#fffffff0');
  glow.addColorStop(1, '#ffffff00');
  brush.fillStyle = glow;
  brush.fillRect(0, 0, 32, 32);
  const texture = new T.CanvasTexture(dot);
  const pollen = new T.Points(
    dust,
    new T.PointsMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      color: '#fffad1',
      size: 0.068,
    }),
  );
  scene.add(pollen);
  const keys = new Set<string>(),
    abort = new AbortController(),
    { signal } = abort;
  let yaw = 0,
    pitch = 0.205,
    drag = -1,
    px = 0,
    py = 0;
  const pointer = new T.Vector2(),
    ray = new T.Raycaster(),
    floor = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const marker = new T.Mesh(
    new T.RingGeometry(0.22, 0.29, 32),
    new T.MeshBasicMaterial({ color: '#fff7d0', side: T.DoubleSide }),
  );
  marker.rotation.x = -PI / 2;
  marker.visible = false;
  scene.add(marker);
  const destination = marker.position;
  let selectedSite = -1,
    waypoints: ReturnType<typeof route> = [];
  const target = (x: number, z: number) => {
    selectedSite = -1;
    const scale = Math.max(1, hypot(x, z) / 8.8);
    waypoints = route(pos, { x: x / scale, z: z / scale }, obstacles);
    const end = waypoints[waypoints.length - 1];
    destination.set(end.x, 0.18, end.z);
    marker.visible = true;
  };
  // Stand on the bank to the east of the pond, clear of the planted beds.
  const approach=(token:T.Group)=>target(token.position.x+(token===tokens[2]?0.84:-0.89),token.position.z+0.42);
  let tapX = 0,
    tapY = 0,
    moved = false;
  function reset() {
    input.watering = false;
    keys.clear();
    marker.visible = false;
    drag = -1;
    input.next = false;
  }
  window.addEventListener('blur', reset, { signal });
  window.addEventListener(
    'keydown',
    (e) => {
      if (input.paused || e.altKey || e.ctrlKey || e.metaKey) return;
      if (!/^(Key[WASD]|Arrow(Left|Right|Up|Down))$/.test(e.code)) return;
      e.preventDefault();
      keys.add(e.code);
    },
    { signal },
  );
  window.addEventListener('keyup', (e) => keys.delete(e.code), { signal });
  canvas.onpointerdown = (e) => {
    if (drag !== -1 || input.paused) return;
    canvas.setPointerCapture(e.pointerId);
    drag = e.pointerId;
    tapX = e.clientX;
    tapY = e.clientY;
    moved = false;
    px = e.clientX;
    py = e.clientY;
  };
  canvas.onpointermove = (e) => {
    if (e.pointerId !== drag) return;
    if (!moved && hypot(e.clientX - tapX, e.clientY - tapY) < 7) return;
    moved = true;
    yaw -= (e.clientX - px) * 0.007;
    pitch = clamp(pitch + (e.clientY - py) * 0.005, -0.09, 0.9);
    px = e.clientX;
    py = e.clientY;
  };
  canvas.onpointerup = (e) => {
    if (e.pointerId !== drag || moved || input.paused || flight < 1) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      (2 * (e.clientX - rect.left)) / rect.width - 1,
      1 - (2 * (e.clientY - rect.top)) / rect.height,
    );
    ray.setFromCamera(pointer, camera);
    const hit = new T.Vector3();
    const hot = tokens
      .filter((t) => t.visible)
      .map((t) => ({ t, d: ray.ray.distanceToPoint(t.position) }))
      .filter((o) => o.d < 0.54)
      .sort((a, b) => a.d - b.d)[0];
    if (hot) {
      approach(hot.t);
      return;
    }
    const flower = plants
      .filter((f) => f.material.opacity > 0.5 && ray.ray.distanceToPoint(f.face.position) < f.r * 1.08)
      .sort(
        (a, b) => camera.position.distanceTo(a.face.position) - camera.position.distanceTo(b.face.position),
      )[0];
    if (flower) {
      const a = Math.atan2(pos.x - flower.x, pos.z - flower.z);
      target(flower.x + sin(a) * 1.48, flower.z + cos(a) * 1.48);
      return;
    }
    if (ray.ray.intersectPlane(floor, hit)) target(hit.x, hit.z);
  };
  canvas.onlostpointercapture = () => {
    drag = -1;
  };
  // Keep DPR independent of CSS space, camera projection and hit testing.
  let quality = 1;
  let measuredFrames = 0;
  let frameTime = 0;
  function resize() {
    const w = root.clientWidth,
      h = root.clientHeight;
    if (!w || !h) return;
    const pixelLimit = mobile ? 840000 : 1900000;
    const ratio = Math.min(mobile ? 1.35 : 1.6, devicePixelRatio, Math.sqrt(pixelLimit / (w * h)));
    renderer.setDrawingBufferSize(w, h, ratio * quality);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();
  const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
  let last = 0,
    time = 0,
    flight = 0,
    step = 0,
    frame = 0,
    lastPrompt = -1,
    first = true;
  let origin = visit.rect;
  const board = root.parentElement?.querySelector('canvas[aria-label="Bloomies garden pot playfield"]');
  const updateOrigin = () => {
    if (board?.clientWidth) origin = board.getBoundingClientRect();
  };
  window.addEventListener('resize', updateOrigin, { signal });
  function tick(now: number) {
    // Sample sustained pressure, ignoring loading, transitions and tab suspension.
    const interval = now - last;
    if (mobile && !input.exit && flight === 1 && !input.paused && !document.hidden &&
        interval > 0 && interval < 250) {
      frameTime += interval;
      if (++measuredFrames >= 45) {
        const average = frameTime / measuredFrames;
        const target = average > 39 ? Math.max(.7, quality - .15)
          : average < 20 ? Math.min(1, quality + .1) : quality;
        if (target !== quality) { quality = target; resize(); }
        measuredFrames = frameTime = 0;
      }
    }
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    if (input.paused || document.hidden) {
      reset();
      frame = requestAnimationFrame(tick);
      return;
    }
    time += dt;
    flight = clamp(flight + ((input.exit ? -1 : 1) * dt) / (reduced ? 0.16 : 0.94), 0, 1);
    if (input.exit && flight === 0) {
      leave();
      return;
    }
    const t = smoothstep(flight, 0, 1);
    const phase = flight === 1 ? 'explore' : 'flight';
    if (root.dataset.phase !== phase)root.dataset.phase=phase;
    const active = flight === 1 && !input.exit;
    const dx = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
    const dz = held('KeyS', 'ArrowDown') - held('KeyW', 'ArrowUp');
    if (input.site >= 0) {
      const site = sites[input.site];
      target(site.x, site.z + (input.site === 0 ? 1.96 : input.site === 1 ? 1.84 : 0.9));
      selectedSite = input.site;
      input.site = -1;
    }
    if (input.next) {
      const next = tokens.find((t) => t.visible);
      if (next){next.scale.setScalar(1.35);approach(next);}
      input.next = false;
    }
    if (dx || dz) {
      marker.visible = false;
      selectedSite = -1;
    }
    const aim = waypoints[0] ?? destination;
    const vx = marker.visible ? aim.x - pos.x : dx * cos(yaw) + dz * sin(yaw);
    const vz = marker.visible ? aim.z - pos.z : dz * cos(yaw) - dx * sin(yaw);
    const distanceLeft = hypot(vx, vz);
    const walking = active && distanceLeft > 0.003;
    if (walking) {
      const dist = Math.min(distanceLeft, dt * (marker.visible?2.65:2.1)) / distanceLeft;
      pos.x += vx * dist;
      pos.z += vz * dist;
      const turn = Math.atan2(-vx, -vz) - hero.body.rotation.y;
      hero.body.rotation.y += Math.atan2(sin(turn), cos(turn)) * Math.min(1, dt * 14);
      step += dt * 11;
    } else if (active && marker.visible) {
      waypoints.shift();
      marker.visible = waypoints.length > 0;
    }
    let hint = -1,
      closest = 2.14;
    let greeting = false;
    for (const plant of plants) {
      const { face, stem, x, z, h, r, phase } = plant;
      const distance = hypot(pos.x - x, pos.z - z);
      if (distance < closest) {
        hint = plant.stage;
        closest = distance;
        greeting = true;
      }
      face.rotation.y = t * Math.atan2(pos.x - x + sin(yaw) * 3, pos.z - z + cos(yaw) * 3);
      face.rotation.order = 'YXZ';
      face.rotation.x = lerp(-PI / 2, clamp((h - 1.7) * 0.13, -0.18, 0.34), t);
      face.rotation.z = reduced ? 0 : 0.058 * sin(phase + time * 1.6);
      face.position.y = h + (reduced ? 0 : 0.046 * sin(phase + time * 2));
      const attention = 1 - smoothstep(distance, 1, 2.5);
      const eyes = face.getObjectByName('eyes');
      if (eyes) eyes.scale.y = reduced ? 1 : 1 - 0.96 * Math.pow(Math.max(0, cos(time * 1.75 + phase)), 110);
      if (!reduced) {
        face.rotation.x += attention * 0.19;
        face.position.y += attention * (0.11 + 0.065 * sin(time * 5));
      }
    }
    for (const [i, site] of sites.entries()) {
      if(!visit.species.includes(site.stage))continue;
      const distance = hypot(site.x - pos.x, site.z - pos.z);
      if (distance < 2.45 && (distance < closest || selectedSite === i)) {
        hint = 11 + i;
        closest = distance;
        greeting = false;
      }
    }
    const sanctuary = visit.species.includes(10) ? 1 - smoothstep(hypot(pos.x, pos.z + 7.75), 1.25, 3.6) : 0;
    sun.color.set(0xfff3da).lerp(golden, sanctuary);
    fog.color.set(sky).lerp(golden, sanctuary);
    fog.far = 37 - 12 * sanctuary;
    pollen.material.size = 0.068 + 0.028 * sanctuary;
    const movingToTarget=marker.visible && walking;
    if(navigating!==movingToTarget){navigating=movingToTarget;setWalking(navigating)}
    if(walking)hint=-1;
    if (hint !== lastPrompt) {
      prompt(hint);
      lastPrompt = hint;
    }
    for (const o of obstacles) {
      const d = hypot(pos.x - o.x, pos.z - o.z);
      if (d < o.r) {
        const a = Math.atan2(pos.x - o.x, pos.z - o.z);
        pos.x = o.x + o.r * sin(a);
        pos.z = o.z + o.r * cos(a);
        marker.visible = false;
      }
    }
    const edge = Math.max(1, hypot(pos.x, pos.z) / 8.85);
    pos.x /= edge;
    pos.z /= edge;
    const stride = walking ? sin(step) : 0;
    hero.torso.position.y = reduced ? 0 : walking ? Math.abs(stride) * 0.05 : 0.016 * sin(time * 3);
    hero.torso.rotation.z = reduced ? 0 : stride * 0.07;
    hero.torso.rotation.x = walking ? -0.09 : 0;
    hero.arms.forEach((arm, i) => {
      const d = i ? 1 : -1;
      arm.rotation.x = stride * d * 0.8;
      arm.rotation.z = d * (greeting && !walking && i ? 1.94 + (reduced ? 0 : 0.35 * sin(time * 6)) : 0.22);
    });
    hero.feet.forEach((foot, i) => {
      const swing = stride * (i ? 1 : -1);
      foot.position.y = 0.12 + Math.max(0, swing) * 0.12;
      foot.position.z = swing * 0.14;
    });
    shade.position.set(pos.x, 0.06, pos.z);
    shade.scale.setScalar(0.38);
    stream.visible = false;
    let nearby = -1;
    tokens.forEach((token, i) => {
      const patch = gardens[i],
        { plant, crown } = patch;
      const age = time - patch.opened;
      const pop = reduced ? 0 : Math.exp(-4 * age) * Math.sin(13 * Math.min(age, 1)) * 0.56;
      const growth = patch.established ? 1 : patch.progress;
      plant.scale.set(1, 0.48 + 1.18 * growth + pop, 1);
      crown.scale.setScalar((patch.established ? 1.42 : 0.13 + 0.27 * growth) * (1 + pop));
      crown.scale.y/=plant.scale.y;
      crown.rotation.z = reduced ? 0 : 0.07 * sin(time * 2 + i) + pop * 0.5;
      plant.rotation.y = yaw;
      if (!token.visible) return;
      if(token.scale.x>1)token.scale.setScalar(Math.max(1,token.scale.x-dt*.65));
      token.position.y = 1.05 + 0.09 * sin(time * 3 + i);

      if (active && !walking && hypot(token.position.x - pos.x, token.position.z - pos.z) < 1.12) {
        nearby = i;
        if (input.watering && bed === i) {
          stream.visible = true;
          hero.torso.rotation.x = -0.28;
          hero.body.rotation.y = Math.atan2(pos.x - plant.position.x, pos.z - plant.position.z);
          stream.children.forEach((drop, j) => {
            const along = (time * 1.6 + j / 10) % 1;
            drop.position.set(
              lerp(pos.x, plant.position.x, along),
              1.04 - 0.65 * along + 0.36 * sin(PI * along),
              lerp(pos.z, plant.position.z, along),
            );
          });
          patch.progress = Math.min(1, patch.progress + dt / 0.99);
          token.scale.setScalar(1 - 0.84 * patch.progress);
          if (patch.progress >= 1) {
            patch.established = true;
            patch.opened = time;
            revealUntil = time + 0.95;
            token.visible = false;
            nearby = -1;
            const screen=plant.position.clone().add(new T.Vector3(0,1,0)).project(camera);
            cancelPollen();
            cancelPollen=flyPollen(-1,{x:(1+screen.x)*root.clientWidth/2,y:(1-screen.y)*root.clientHeight/2},'.rain-meter i:nth-child('+(++gathered)+')',false);
            discover({ index: i });
            celebrate(plant);
          }
        }
        root.style.setProperty('--water', patch.progress * 100 + '%');
      }
    });
    if (nearby !== bed) {
      bed = nearby;
      input.watering = false;
      selectBed(bed);
    }
    const age = (time - bloomTime) / 0.78;
    if(!reduced&&age<1&&gathered===3)hero.torso.position.y+=.23*Math.sin(Math.PI*age);
    burst.visible = age < 1;
    if (burst.visible)
      burst.children.forEach((spark, i) => {
        const a = (tau * i) / 18,
          r = 0.6 + age * (0.65 + 0.26 * (i % 3));
        spark.position.set(r * cos(a), sin(age * PI) * 0.38 + age * ((i % 4) * 0.47 - 0.48), r * sin(a));
        spark.scale.set(1 - age, 2 * (1 - age), 1 - age);
      });
    butterflies.forEach(({ insect, wings }, i) => {
      const phase = (i * tau) / 3 + time * 0.28;
      insect.position.set(sin(phase) * 4, 2.1 + 0.45 * sin(time * 1.75 + i), cos(phase) * 3);
      // Keep the scout visible when a butterfly crosses the camera's path.
      const ox = insect.position.x - pos.x,
        oz = insect.position.z - pos.z;
      const foreground = smoothstep(ox * sin(yaw) + oz * cos(yaw), 0, 1);
      const across = Math.abs(ox * cos(yaw) - oz * sin(yaw));
      insect.scale.setScalar(1 - foreground * (1 - smoothstep(across, 0.52, 1.45)));
      insect.rotation.set(0.17, yaw, 0.23 * sin(phase * 6));
      wings.forEach((wing, j) => (wing.rotation.y = (j ? 1 : -1) * (0.59 + 0.51 * sin(time * 14))));
    });
    pollen.position.y = 0.25 * sin(time * 0.68);
    pollen.rotation.y = time * 0.023;
    const vista = selectedSite === 1 ? 1 - smoothstep(hypot(pos.x - 5.5, pos.z + 2.5), 1.9, 5) : 0;
    const dist = (camera.aspect < 0.8 ? 5.75 : 4.5) + 2.9 * vista + 0.65 * sanctuary;
    const focusY = 1.14 + 1.16 * vista;
    lift = lerp(lift, bed >= 0 || time < revealUntil ? 1 : 0, Math.min(1, dt * 7));
    const rim=smoothstep(hypot(pos.x,pos.z),5.8,8.5);
    const safePitch=Math.max(pitch,0.06+rim*.28);
    const viewPitch = reduced ? safePitch : lerp(safePitch, Math.max(safePitch, 0.55), lift);
    const follow = dist * cos(viewPitch);
    const zoom = reduced ? 1 : t;
    const w = root.clientWidth,
      h = root.clientHeight;
    if (!w || !h) {
      frame = requestAnimationFrame(tick);
      return;
    }
    // Match the projected 420 x 600 board before descending to the scout.
    camera.zoom = lerp((19 * Math.tan((camera.fov * PI) / 360) * origin.height) / (10 * h), 1, zoom);
    if (zoom < 1) {
      camera.setViewOffset(
        w,
        h,
        (w / 2 - origin.left - origin.width / 2) * (1 - zoom),
        (h / 2 - origin.top - origin.height / 2) * (1 - zoom),
        w,
        h,
      );
    } else if (camera.view?.enabled) camera.clearViewOffset();
    fog.near = lerp(22, 12 - 7 * sanctuary, zoom);
    camera.position.set(
      zoom * (pos.x + sin(yaw) * follow),
      lerp(19, focusY + dist * sin(viewPitch), zoom),
      lerp(-5, pos.z + cos(yaw) * follow, zoom),
    );
    camera.lookAt(pos.x * zoom, focusY * zoom, lerp(-5.01, pos.z, zoom));
    // Fade before a head or stem can cross the camera-to-scout segment.
    // Deeply overlapping petals stack alpha, so fully clear the center.
    for (const {plant,material} of gardens){
      const depth=(plant.position.x-pos.x)*sin(yaw)+(plant.position.z-pos.z)*cos(yaw);
      const alpha=1-smoothstep(depth,.14,1.48);
      material.opacity=lerp(material.opacity,alpha,Math.min(1,dt*18));
      plant.visible=material.opacity>.01;
    }
    sight.set(camera.position, focus.set(pos.x, 1, pos.z));
    for (const f of plants) {
      sight.closestPointToPoint(f.face.position, true, closestPoint);
      const headGap = closestPoint.distanceTo(f.face.position) - 1.28 * f.r;
      const stemGap = hypot(closestPoint.x - f.x, closestPoint.z - f.z) - 0.52 * f.r;
      const depth = (f.x - pos.x) * sin(yaw) + (f.z - pos.z) * cos(yaw);
      const gap = Math.min(headGap, stemGap, camera.position.distanceTo(f.face.position) - 2 * f.r);
      // Also soften large foreground heads at either edge, away from the sightline.
      const side = Math.abs((f.x - pos.x) * cos(yaw) - (f.z - pos.z) * sin(yaw));
      const close = 1 - smoothstep((follow-depth)/f.r,4.15,5.7);
      const edge = smoothstep(side,.5,1.35)*smoothstep(depth,-.5,.42)*close;
      const center = smoothstep(depth, -0.78 * f.r, 0) * (1 - smoothstep(gap, 0.26, 1.29));
      // In a narrow viewport a large, cropped head can flank the scout.
      const distance = Math.max(.1, follow - depth);
      const halfWidth = distance * Math.tan(camera.fov * PI / 360) * camera.aspect;
      const cropped = smoothstep(side + f.r, halfWidth * .9, halfWidth * 1.32);
      const foreground = cropped * smoothstep(f.r / distance, .095, .2) * .86;
      const opacity = 1 - smoothstep(t, .6, .9) * Math.max(center, edge, foreground);
      const mat = f.material;
      mat.opacity = lerp(mat.opacity, opacity, Math.min(1, dt * (opacity < mat.opacity ? 24 : 8)));
      if(mat.transparent !== (mat.opacity<.99)){
        mat.transparent=mat.opacity<.99;
        mat.needsUpdate=true;
      }
      mat.depthWrite = !mat.transparent;
      f.face.visible = f.stem.visible = mat.opacity > 0.009;
    }
    if (flight < 1 || canvas.dataset.open !== 'yes') {
      canvas.dataset.open = flight === 1 ? 'yes' : 'no';
      canvas.style.clipPath = reduced
        ? 'none'
        : 'inset(' +
          [origin.top, w - origin.right, h - origin.bottom, origin.left]
            .map((n) => Math.max(0, n) * (1 - t) + 'px')
            .join(' ') +
          ' round ' +
          (1 - t) * 28 +
          'px)';
      canvas.style.opacity = String(smoothstep(flight, 0, 0.43));
    }
    renderer.render(scene, camera);
    if (first) {
      first = false;
      ready();
    }
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  return () => {
    cancelPollen();
    cancelAnimationFrame(frame);
    observer.disconnect();
    abort.abort();
    const resources = new Set<T.BufferGeometry | T.Material>();
    scene.traverse((obj) => {
      if (obj instanceof T.Mesh || obj instanceof T.Points) {
        resources.add(obj.geometry);
        resources.add(obj.material);
        if (obj instanceof T.InstancedMesh) obj.dispose();
      }
    });
    resources.forEach((r) => r.dispose());
    texture.dispose();
    renderer.dispose();
    canvas.remove();
    renderer.forceContextLoss();
  };
}
