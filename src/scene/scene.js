// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import * as S from './shapes.js';
import { fieldVert, pointFrag, dustVert, shaftVert, shaftFrag, FloorShader, LensShader } from './shaders.js';
import { createSky, STAGE, stagePos } from './sky.js';
import { landFromMask } from '../data/fibonacci.js';

const FOG = new THREE.Color(0x060a16);
const FOG_DENSITY = 0.052;
const MAX_FIELD = 48000;
const MAX_DUST = 9000;

export const TIERS = {
  ultra:  { name: 'ultra',  dpr: 1.5,  msaa: 4, bloom: true,  reflect: 0.5,  reflectFx: true,  shadows: true,  glass: 1,    field: 48000, dust: 9000, grain: true },
  high:   { name: 'high',   dpr: 1.0,  msaa: 0, bloom: true,  reflect: 0.35, reflectFx: false, shadows: true,  glass: 0.6,  field: 40000, dust: 7000, grain: true },
  medium: { name: 'medium', dpr: 0.85, msaa: 0, bloom: true,  reflect: 0.25, reflectFx: false, shadows: false, glass: 0.5,  field: 24000, dust: 4000, grain: true },
  low:    { name: 'low',    dpr: 0.75, msaa: 0, bloom: false, reflect: 0,    reflectFx: false, shadows: false, glass: 0,    field: 12000, dust: 2000, grain: false },
};
const ORDER = ['ultra', 'high', 'medium', 'low'];
// particle shape shown in each section (the sky section keeps the galaxy, dimmed, so the real sky leads)
const SHAPE = [0, 0, 1, 2, 3, 4];
const COMPASS = [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]];
// Effects layer: particles, dust and light shafts render on layer 1, so cheaper tiers can leave them out of the floor reflection.
const FX = 1;

// Camera keyframes per section: [position, look-at]. The look-at sits left of the subject on wide screens
// so the instrument lands right of the text column.
const KEYS = [
  { pos: [0.0, 2.05, 7.4],  look: [-0.6, 2.2, 0.0] },   // home
  { pos: [0.4, 1.0, 7.9],   look: [1.5, 3.9, -4.0] },    // tonight's sky: tilt up to the open sky
  { pos: [3.6, 3.1, 7.2],   look: [-1.1, 3.55, 0.0] },   // weather
  { pos: [-3.4, 1.1, 7.8],  look: [1.4, 4.4, -2.0] },    // links
  { pos: [4.8, 1.6, 6.0],   look: [-0.6, 2.6, 0.0] },    // notes
  { pos: [0.6, 3.1, 9.0],   look: [-2.2, 2.75, 0.0] },   // world
];


function buildEnvironment(renderer) {
  // A dark studio of soft boxes; it is what metal and glass reflect.
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x02040a);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const add = (color, intensity, pos, scale) => {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }));
    m.position.set(...pos); m.scale.set(...scale); env.add(m);
  };
  add(0xbfd4ff, 6, [0, 9, 0], [6, 0.2, 6]);           // overhead skylight
  add(0xffb36b, 3.2, [-8, 2, -2], [0.2, 3, 9]);       // warm side strip
  add(0x6f9bff, 2.4, [8, 3, 3], [0.2, 4, 6]);         // cool side strip
  add(0xffffff, 1.2, [0, 2, -9], [12, 0.15, 0.2]);    // rear rim line
  add(0x1a2440, 1.0, [0, -4, 0], [20, 0.2, 20]);      // faint floor bounce
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.035).texture;
  pmrem.dispose();
  return tex;
}

export function createScene(canvas, { onTier, onNamedStars, onIdentify } = {}) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = null;
  scene.fog = new THREE.FogExp2(FOG.clone(), FOG_DENSITY);
  scene.environment = buildEnvironment(renderer);
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 80);
  camera.position.set(0, 9, 22);
  camera.layers.enable(FX);

  // ---------------- lights ----------------
  const hemi = new THREE.HemisphereLight(0x8aa6ff, 0x0a0c12, 0.25);
  scene.add(hemi);
  const key = new THREE.SpotLight(0xdfe8ff, 260, 24, 0.24, 0.85, 2);
  key.position.set(0, 11, 0.4);
  key.target.position.set(0, 1.4, 0);
  scene.add(key, key.target);
  const rim = new THREE.SpotLight(0xffa35c, 90, 22, 0.3, 0.9, 2);
  rim.position.set(-6, 6, -6); rim.target.position.set(0, 1.6, 0);
  scene.add(rim, rim.target);

  // ---------------- the hall: floor, inlays, columns ----------------
  const floorGeo = new THREE.PlaneGeometry(80, 80);
  let reflector = null;
  const matteFloor = new THREE.Mesh(floorGeo, new THREE.MeshStandardMaterial({ color: 0x0b0f1a, roughness: 0.38, metalness: 0.3 }));
  matteFloor.rotation.x = -Math.PI / 2;
  scene.add(matteFloor);


  const inlayMat = new THREE.MeshStandardMaterial({ color: 0xb58a50, metalness: 1, roughness: 0.4, emissive: 0x2a1a08, emissiveIntensity: 0.6 });
  for (const [ri, ro] of [[2.4, 2.43], [2.6, 2.62], [4.2, 4.24]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(ri, ro, 160), inlayMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.004; scene.add(ring);
  }
  // compass spokes engraved into the floor
  const spokes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.02, 1.6), inlayMat, 16);
  const dm = new THREE.Object3D();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, len = i % 4 === 0 ? 1.6 : 0.8;
    dm.position.set(Math.cos(a) * (2.62 + len / 2), 0.004, Math.sin(a) * (2.62 + len / 2));
    dm.rotation.set(-Math.PI / 2, 0, -a + Math.PI / 2);
    dm.scale.set(1, len / 1.6, 1);
    dm.updateMatrix(); spokes.setMatrixAt(i, dm.matrix);
  }
  scene.add(spokes);

  const stone = new THREE.MeshStandardMaterial({ color: 0x151a26, roughness: 0.55, metalness: 0.1 });
  // columns ring the hall but leave the southern sky open
  const columns = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.34, 0.42, 16, 24), stone, 12);
  for (let i = 0; i < 12; i++) {
    const a = Math.PI * 0.08 + (i / 11) * Math.PI * 0.84;
    dm.position.set(Math.cos(a) * 13, 8, Math.sin(a) * 13); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1);
    dm.updateMatrix(); columns.setMatrixAt(i, dm.matrix);
  }
  scene.add(columns);

  // ---------------- the live sky: real Sun and Moon ----------------
  // `hero` stays as an invisible anchor: the globe centres on it and the pointer force field uses its plane.
  const hero = new THREE.Group();
  hero.position.set(...S.CENTER);
  scene.add(hero);
  const sky = createSky(scene);
  sky.onNamed = (list) => onNamedStars && onNamedStars(list);
  // names of planets and bright stars, drawn as page text over the sky
  const labelLayer = document.createElement('div');
  labelLayer.className = 'sky-labels';
  labelLayer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(labelLayer);
  const labelPool = [];
  const proj = new THREE.Vector3();
  const placed = [];
  const RANK = { body: 0, sat: 1, planet: 2, compass: 3, star: 4 };
  const compassLabels = COMPASS.map(([name, az]) => ({ name, az, pos: new THREE.Vector3(), alpha: 0.9, kind: 'compass' }));
  let shown = [];   // what is on screen now, for tap-to-identify
  function drawLabels(show) {
    // bodies, satellites and planets first, then brighter stars; drop any label that would collide with one already placed
    let src = sky.labels;
    if (skyMode.on) { for (const c of compassLabels) stagePos(1.2, c.az, c.pos).multiplyScalar(0.95); src = src.concat(compassLabels); }
    const list = show ? src.slice().sort((p, q) => RANK[p.kind] - RANK[q.kind]).slice(0, skyMode.on ? 40 : 14) : [];
    shown = [];
    placed.length = 0;
    while (labelPool.length < list.length) { const el = document.createElement('span'); labelLayer.appendChild(el); labelPool.push(el); }
    labelPool.forEach((el, i) => {
      const l = list[i];
      if (!l) { el.style.opacity = 0; return; }
      proj.copy(l.pos).project(camera);
      const x = (proj.x * 0.5 + 0.5) * innerWidth, y = (-proj.y * 0.5 + 0.5) * innerHeight;
      const left = skyMode.on ? 10 : innerWidth * 0.42;
      let onScreen = proj.z < 1 && x > left && x < innerWidth - 90 && y > 30 && y < innerHeight - 30;
      // on narrow screens the text fills the page, so sky labels keep to the open strip at the top
      if (!skyMode.on && innerWidth < 820 && y > innerHeight * 0.34) onScreen = false;
      if (onScreen && placed.some(([px, py]) => Math.abs(px - x) < 78 && Math.abs(py - y) < 18)) onScreen = false;
      if (onScreen) { placed.push([x, y]); shown.push({ ...l, x, y }); }
      if (el.textContent !== l.name) el.textContent = l.name;
      el.className = l.kind;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.opacity = onScreen ? (l.alpha * show).toFixed(2) : 0;
    });
  }
  const sunLight = new THREE.DirectionalLight(0xffffff, 0);
  scene.add(sunLight, sunLight.target);
  let skyData = null, cloudCover = 0, haze = 0, timeTravel = false, weatherNow = null, meteorSources = [];

  // ---------------- volumetric light shafts ----------------
  const shafts = [];
  const makeShaft = (color, intensity, pos, rTop, rBottom, h, tilt = 0) => {
    const mat = new THREE.ShaderMaterial({
      vertexShader: shaftVert, fragmentShader: shaftFrag, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uIntensity: { value: intensity }, uFogDensity: { value: FOG_DENSITY } },
    });
    const geo = new THREE.CylinderGeometry(rTop, rBottom, h, 64, 1, true);
    geo.translate(0, -h / 2, 0);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos); m.rotation.z = tilt; m.renderOrder = 2; m.layers.set(FX); m.userData.base = intensity;
    scene.add(m); shafts.push(m);
    return m;
  };
  const mainShaft = makeShaft(0xb9ccff, 0.42, [0, 11, 0.4], 0.22, 1.75, 11);
  makeShaft(0xffb880, 0.22, [-7, 12, -5], 0.3, 2.4, 13, 0.18);
  makeShaft(0x7fa2ff, 0.18, [7.5, 12, -3], 0.3, 2.2, 13, -0.15);

  // ---------------- dust ----------------
  const dustGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(MAX_DUST * 3), rnd = new Float32Array(MAX_DUST * 4);
    for (let i = 0; i < MAX_DUST; i++) {
      const near = i % 3 === 0;
      const rad = near ? Math.random() * 2.2 : Math.random() * 11;
      const a = Math.random() * Math.PI * 2;
      pos[i * 3] = Math.cos(a) * rad; pos[i * 3 + 1] = Math.random() * 9; pos[i * 3 + 2] = Math.sin(a) * rad + (near ? 0.4 : 0);
      rnd[i * 4] = Math.random(); rnd[i * 4 + 1] = Math.random(); rnd[i * 4 + 2] = Math.random(); rnd[i * 4 + 3] = Math.random();
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    dustGeo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 4));
  }
  const dustMat = new THREE.ShaderMaterial({
    vertexShader: dustVert, fragmentShader: pointFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uSize: { value: 26 }, uBeam: { value: 1 }, uFogDensity: { value: FOG_DENSITY }, uBright: { value: 1 } },
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  dust.layers.set(FX);
  scene.add(dust);

  // ---------------- morphing particle field ----------------
  const fieldGeo = new THREE.BufferGeometry();
  const rnd = S.randoms(MAX_FIELD);
  const randY = new Float32Array(MAX_FIELD);
  for (let i = 0; i < MAX_FIELD; i++) randY[i] = rnd[i * 4 + 1];
  fieldGeo.setAttribute('position', new THREE.BufferAttribute(S.scatter(MAX_FIELD), 3));
  fieldGeo.setAttribute('p0', new THREE.BufferAttribute(S.galaxy(MAX_FIELD), 3));
  fieldGeo.setAttribute('p1', new THREE.BufferAttribute(S.cloud(MAX_FIELD, randY), 3));
  fieldGeo.setAttribute('p2', new THREE.BufferAttribute(S.constellations(MAX_FIELD), 3));
  fieldGeo.setAttribute('p3', new THREE.BufferAttribute(S.helix(MAX_FIELD), 3));
  fieldGeo.setAttribute('p4', new THREE.BufferAttribute(new Float32Array(MAX_FIELD * 3), 3)); // filled when land data loads
  fieldGeo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 4));
  const fieldMat = new THREE.ShaderMaterial({
    vertexShader: fieldVert, fragmentShader: pointFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uMix: { value: 0 }, uIntro: { value: reduceMotion ? 1 : 0 }, uPixelRatio: { value: 1 }, uSize: { value: 24 },
      uRain: { value: 0 }, uGlobeRot: { value: 0 }, uMouseStrength: { value: 0 }, uA: { value: 0 }, uB: { value: 1 },
      uMouse: { value: new THREE.Vector3(0, -50, 0) }, uGlobeCenter: { value: new THREE.Vector3(...S.CENTER) }, uFogDensity: { value: FOG_DENSITY * 0.55 }, uBright: { value: 1 },
    },
  });
  const field = new THREE.Points(fieldGeo, fieldMat);
  field.frustumCulled = false;
  field.layers.set(FX);
  scene.add(field);

  import('../data/land-mask.js').then(({ default: mask }) => {
    const meta = new Float32Array(MAX_FIELD);
    fieldGeo.attributes.p4.array.set(S.globe(MAX_FIELD, landFromMask(mask), meta));
    fieldGeo.attributes.p4.needsUpdate = true;
    for (let i = 0; i < MAX_FIELD; i++) rnd[i * 4 + 3] = meta[i];
    fieldGeo.attributes.aRand.needsUpdate = true;
  });

  // pin for the weather city on the globe
  const pin = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.8, 1.0).multiplyScalar(10), transparent: true }));
  const pinHalo = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.085, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.8, 1.0).multiplyScalar(4), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  scene.add(pin, pinHalo);
  let pinLatLon = null;

  // ---------------- post ----------------
  const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.42, 0.6, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const lens = new ShaderPass(LensShader);
  composer.addPass(lens);

  // ---------------- quality tiers ----------------
  let tier = null;
  function applyTier(t) {
    tier = t;
    const dpr = Math.min(devicePixelRatio || 1, t.dpr);
    renderer.setPixelRatio(dpr);
    composer.setPixelRatio(dpr);
    for (const target of [composer.renderTarget1, composer.renderTarget2]) {
      if (target.samples !== t.msaa) { target.samples = t.msaa; target.dispose(); }
    }
    bloom.enabled = t.bloom;
    lens.uniforms.uGrain.value = t.grain ? 0.018 : 0;
    fieldGeo.setDrawRange(0, t.field);
    dustGeo.setDrawRange(0, t.dust);
    fieldMat.uniforms.uSize.value = 24 * Math.sqrt(MAX_FIELD / t.field) * 0.75 + 7;
    if (t.reflect > 0) {
      const w = Math.round(innerWidth * dpr * t.reflect), h = Math.round(innerHeight * dpr * t.reflect);
      if (!reflector) {
        reflector = new Reflector(floorGeo, { textureWidth: w, textureHeight: h, color: 0x0a0e18, shader: FloorShader, multisample: 0 });
        reflector.rotation.x = -Math.PI / 2;
        reflector.material.uniforms.uFogColor.value = FOG;
        reflector.material.uniforms.uFogDensity.value = FOG_DENSITY;
        reflector.material.uniforms.uTexel.value = new THREE.Vector2(1 / w, 1 / h);
        scene.add(reflector);
      } else {
        reflector.getRenderTarget().setSize(w, h);
        reflector.material.uniforms.uTexel.value.set(1 / w, 1 / h);
      }
      reflector.visible = true; matteFloor.visible = false;
      const rc = reflector.getReflectionCamera(camera);
      if (t.reflectFx) rc.layers.enable(FX); else rc.layers.disable(FX);
    } else {
      if (reflector) reflector.visible = false;
      matteFloor.visible = true;
    }
    resize();
    onTier && onTier(t.name);
  }

  function reflectorFog(fog) {
    if (reflector) { reflector.material.uniforms.uFogColor.value = fog.color; reflector.material.uniforms.uFogDensity.value = fog.density; }
    for (const sh of shafts) sh.material.uniforms.uFogDensity.value = fog.density;
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const halfH = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect) * 180 / Math.PI;
    sky.fit(halfH, w / h > 1.15 && w > 820);
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.setSize(w / 2, h / 2);
    const px = renderer.getPixelRatio();
    fieldMat.uniforms.uPixelRatio.value = px * (h / 900);
    dustMat.uniforms.uPixelRatio.value = px * (h / 900);
    sky.setPixelRatio(px);
    if (reflector && tier && tier.reflect > 0) {
      const rw = Math.round(w * px * tier.reflect), rh = Math.round(h * px * tier.reflect);
      reflector.getRenderTarget().setSize(rw, rh);
      reflector.material.uniforms.uTexel.value.set(1 / rw, 1 / rh);
    }
  }
  addEventListener('resize', resize);

  // ---------------- input ----------------
  const pointer = new THREE.Vector2(0, 0), pointerSmooth = new THREE.Vector2(0, 0);
  let pointerEnergy = 0, lastInput = performance.now();
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(), hit = new THREE.Vector3(), camDir = new THREE.Vector3();
  addEventListener('pointermove', (e) => {
    const nx = (e.clientX / innerWidth) * 2 - 1, ny = -(e.clientY / innerHeight) * 2 + 1;
    pointerEnergy = Math.min(1.4, pointerEnergy + Math.hypot(nx - pointer.x, ny - pointer.y) * 4);
    pointer.set(nx, ny);
    lastInput = performance.now();
  }, { passive: true });
  for (const ev of ['scroll', 'keydown', 'pointerdown', 'wheel']) addEventListener(ev, () => { lastInput = performance.now(); }, { passive: true });


  // ---------------- state driven from the page ----------------
  let progressTarget = 0, progress = 0, intro = reduceMotion ? 1 : 0;
  const wide = () => innerWidth / innerHeight > 1.15 && innerWidth > 820;
  const curvePos = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k.pos)), false, 'centripetal');
  const curveLook = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k.look)), false, 'centripetal');
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), lookNow = new THREE.Vector3(0, 6, 0);
  let rainTarget = 0, beamTarget = 1;

  // ---------------- sky mode: stand in the open and look around the real sky ----------------
  const skyMode = { on: false, yaw: 180, pitch: 25, fov: 62, device: null, offset: 0 };
  const hallBits = [columns, field, dust, ...shafts, spokes];
  const devQ = new THREE.Quaternion(), qTmp = new THREE.Quaternion(), eTmp = new THREE.Euler();
  // device frame (x right, y up, z out of the screen) in east-north-up → our world (x west, y up, z north)
  const ENU_TO_WORLD = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1));
  function setSkyMode(on) {
    if (skyMode.on === on) return;
    skyMode.on = on;
    sky.setTrue(on);
    for (const o of hallBits) o.visible = !on;
    if (!on) { camera.fov = 38; skyMode.device = null; camera.updateProjectionMatrix(); resize(); }
    else { const sun = skyData && skyData.sun; skyMode.yaw = skyData && skyData.moon.alt > 0 ? skyData.moon.az : sun && sun.alt > 0 ? sun.az : 180; skyMode.pitch = 25; }
  }
  let drag = null;
  const touches = new Map();   // two fingers pinch to zoom
  let pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (!skyMode.on) return;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); drag = null; return; }
    drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointercancel', (e) => { touches.delete(e.pointerId); drag = null; });
  canvas.addEventListener('pointermove', (e) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 2 && pinch) {
      const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      skyMode.fov = Math.max(20, Math.min(100, skyMode.fov * pinch / Math.max(1, d))); pinch = d; return;
    }
    if (!drag || skyMode.device) return;
    const s = skyMode.fov / innerHeight;
    skyMode.yaw = (skyMode.yaw - (e.clientX - drag.x) * s + 360) % 360;
    skyMode.pitch = Math.max(-10, Math.min(89, skyMode.pitch + (e.clientY - drag.y) * s));
    drag.x = e.clientX; drag.y = e.clientY;
  });
  canvas.addEventListener('pointerup', (e) => {
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = 0;
    if (!drag) return;
    const moved = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0);
    drag = null;
    if (moved < 6 && onIdentify) {
      let best = null, bd = 44;
      for (const l of shown) { const d = Math.hypot(l.x - e.clientX, l.y - e.clientY); if (d < bd && l.kind !== 'compass') { bd = d; best = l; } }
      onIdentify(best);
    }
  });
  canvas.addEventListener('wheel', (e) => { if (!skyMode.on) return; e.preventDefault(); skyMode.fov = Math.max(20, Math.min(100, skyMode.fov * Math.exp(e.deltaY * 0.001))); }, { passive: false });
  addEventListener('keydown', (e) => {
    if (!skyMode.on) return;
    const step = e.shiftKey ? 15 : 5;
    if (e.key === 'ArrowLeft') skyMode.yaw = (skyMode.yaw - step + 360) % 360;
    else if (e.key === 'ArrowRight') skyMode.yaw = (skyMode.yaw + step) % 360;
    else if (e.key === 'ArrowUp') skyMode.pitch = Math.min(89, skyMode.pitch + step);
    else if (e.key === 'ArrowDown') skyMode.pitch = Math.max(-10, skyMode.pitch - step);
    else if (e.key === '+' || e.key === '=') skyMode.fov = Math.max(20, skyMode.fov / 1.15);
    else if (e.key === '-') skyMode.fov = Math.min(100, skyMode.fov * 1.15);
  });
  const lookTarget = new THREE.Vector3();
  function skyCamera(dt) {
    camera.position.set(0, 1.7, 0);
    if (Math.abs(camera.fov - skyMode.fov) > 0.01) { camera.fov += (skyMode.fov - camera.fov) * (1 - Math.exp(-dt * 8)); camera.updateProjectionMatrix(); }
    if (skyMode.device) {
      camera.quaternion.slerp(devQ, 1 - Math.exp(-dt * 14));
    } else {
      stagePos(skyMode.pitch, skyMode.yaw, lookTarget).add(camera.position);
      camera.lookAt(lookTarget);
    }
  }
  // alpha/beta/gamma in degrees with alpha measured from north; screen = screen.orientation.angle
  function setDeviceOrientation(o) {
    if (!o) { skyMode.device = null; return; }
    skyMode.device = o;
    const D = Math.PI / 180;
    eTmp.set(o.beta * D, o.gamma * D, (o.alpha + skyMode.offset) * D, 'ZXY');
    qTmp.setFromEuler(eTmp);
    devQ.copy(ENU_TO_WORLD).multiply(qTmp).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -(o.screen || 0) * D));
  }
  // turn the phone view so a body that is centred on screen lands on its real position
  function alignTo(alt, az) {
    if (!skyMode.device) return false;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(devQ);
    const want = stagePos(alt, az, new THREE.Vector3()).normalize();
    const a1 = Math.atan2(fwd.x, fwd.z), a2 = Math.atan2(want.x, want.z);
    skyMode.offset += (a1 - a2) * 180 / Math.PI * -1;
    setDeviceOrientation(skyMode.device);
    return true;
  }

  let pendingCapture = null;
  function finishCapture() {
    const { resolve, wasOn, keep } = pendingCapture;
    pendingCapture = null;
    const px = renderer.getPixelRatio(), target = Math.min(2, Math.max(px, 2));
    renderer.setPixelRatio(target); composer.setPixelRatio(target);
    renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
    composer.render(0);
    const url = canvas.toDataURL('image/png');
    const labels = shown.map((l) => ({ name: l.name, kind: l.kind, x: l.x / innerWidth, y: l.y / innerHeight }));
    renderer.setPixelRatio(px); composer.setPixelRatio(px);
    if (!wasOn) { setSkyMode(false); Object.assign(skyMode, keep); }
    resize();
    resolve({ url, labels });
  }

  // ---------------- loop ----------------
  const timer = new THREE.Timer();
  let running = true, last = 0, frameAcc = 0, frames = 0, slowStreak = 0, autoQuality = true, sinceTierChange = 0;

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    // save power when nobody is touching the page: ~30fps after 45 s, ~20fps after 3 min, ~12fps when the window is in the background
    const quiet = now - lastInput;
    const idle = quiet > 45000;
    const minGap = !document.hasFocus() ? 80 : quiet > 180000 ? 48 : idle ? 32 : 0;
    if (minGap && now - last < minGap) return;
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.1);
    last = now;
    const t = timer.getElapsed();
    const k = (rate) => 1 - Math.exp(-dt * rate);

    // intro: camera glides down out of the fog while particles converge
    if (intro < 1) intro = Math.min(1, intro + dt / 4.2);
    const introE = 1 - Math.pow(1 - intro, 3);

    progress += (progressTarget - progress) * k(reduceMotion ? 50 : 4.5);
    const sec = progress * (KEYS.length - 1);
    const a = Math.min(Math.floor(sec), KEYS.length - 2);
    fieldMat.uniforms.uA.value = SHAPE[a];
    fieldMat.uniforms.uB.value = SHAPE[a + 1];
    fieldMat.uniforms.uMix.value = sec - a;
    const skyW = Math.max(0, 1 - Math.abs(sec - 1));   // 1 in the Tonight section
    fieldMat.uniforms.uIntro.value = introE;

    curvePos.getPoint(progress, camPos);
    curveLook.getPoint(progress, camLook);
    if (!wide()) { camLook.x = camLook.x * 0.15; camPos.z += 2.2; camPos.y += 0.4; camLook.y -= 0.35; }
    // intro offset
    camPos.y += (1 - introE) * 6; camPos.z += (1 - introE) * 9;
    // pointer parallax
    pointerSmooth.lerp(pointer, k(3));
    camPos.x += pointerSmooth.x * 0.35; camPos.y += pointerSmooth.y * 0.2;
    if (skyMode.on) skyCamera(dt);
    else {
      camera.position.lerp(camPos, k(reduceMotion ? 50 : 6));
      lookNow.lerp(camLook, k(reduceMotion ? 50 : 6));
      camera.lookAt(lookNow);
    }

    const sp = reduceMotion ? 0 : 1;
    const worldW = skyMode.on ? 0 : Math.max(0, Math.min(1, sec - 4));
    hero.position.y = S.CENTER[1] + worldW * 1.0;

    // the sky, and the light it throws into the hall
    if (skyData) {
      sky.update(skyData, camera, t, cloudCover);
      const st = sky.state, c = st.colours;
      const horizon = new THREE.Color(c.hor[0], c.hor[1], c.hor[2]);
      const hazeCol = new THREE.Color(0.32, 0.29, 0.25).multiplyScalar(0.25 + 0.75 * st.day);
      scene.fog.color.copy(horizon).multiplyScalar(0.5).lerp(hazeCol, haze * 0.3);
      scene.fog.density = FOG_DENSITY * (1 - st.day * 0.45) * (1 + haze * 0.45);
      reflectorFog(scene.fog);
      hemi.color.setRGB(c.zen[0] * 2 + 0.04, c.zen[1] * 2 + 0.05, c.zen[2] * 2 + 0.1);
      hemi.intensity = 0.25 + st.day * 1.2;
      sunLight.position.copy(sky.sun.position.y > 0 ? sky.sun.position : sky.moon.position);
      sunLight.target.position.set(0, 0, 4);
      const sunUp = THREE.MathUtils.smoothstep(skyData.sun.alt, -2, 10);
      const moonUp = THREE.MathUtils.smoothstep(skyData.moon.alt, -2, 10) * skyData.moon.fraction * (1 - sunUp);
      sunLight.color.setRGB(1, 0.7 + 0.25 * sunUp, 0.5 + 0.4 * sunUp).lerp(new THREE.Color(0.65, 0.75, 1), moonUp > sunUp ? 1 : 0);
      sunLight.intensity = (sunUp * 3.2 + moonUp * 0.5) * (1 - cloudCover * 0.6);
      key.intensity = 260 * (1 - st.day * 0.75);
      renderer.toneMappingExposure = 1.05 - st.day * 0.22;
      if (tier.bloom) { bloom.strength = 0.42 * (1 - st.day * 0.8); bloom.threshold = 0.9 + st.day * 0.4; }
      const bright = (1 - st.day * 0.55) * (1 - 0.9 * skyW);
      fieldMat.uniforms.uBright.value = bright; dustMat.uniforms.uBright.value = bright;
      for (const sh of shafts) sh.material.uniforms.uIntensity.value = sh.userData.base * (1 - st.day * 0.6) * (sh === mainShaft ? beamTarget : 1);
    }

    // clouds drift and meteors fly; new meteors arrive at the rate the page asked for
    if (skyData) {
      const moonLight = THREE.MathUtils.smoothstep(skyData.moon.alt, -2, 15) * skyData.moon.fraction;
      sky.tick(dt, t, skyData, camera, { moonLight, detail: tier !== TIERS.low });
      for (const src of meteorSources) {
        if (Math.random() < src.perSecond * dt) {
          sky.meteors.spawn(src.radiant, src.v, src.bright, (alt, az) => skyMode.on || Math.abs(((az - 180 + 540) % 360) - 180) < 115);
        }
      }
    }

    // globe rotation and city pin
    const globeRot = Math.sin(t * 0.05) * 0.55 * sp + (pinLatLon ? -pinLatLon[1] * Math.PI / 180 : 0);
    fieldMat.uniforms.uGlobeRot.value = globeRot;
    fieldMat.uniforms.uGlobeCenter.value.set(0, hero.position.y, 0);
    if (pinLatLon) {
      const v = S.latLonToVec(pinLatLon[0], pinLatLon[1], S.GLOBE_RADIUS + 0.03);
      const c = Math.cos(globeRot), sn = Math.sin(globeRot);
      pin.position.set(c * v[0] + sn * v[2], hero.position.y + v[1], -sn * v[0] + c * v[2]);
      pinHalo.position.copy(pin.position);
      pinHalo.lookAt(0, hero.position.y, 0);
      pinHalo.scale.setScalar(1 + (t * 0.8 % 1) * 2.2);
      pinHalo.material.opacity = (1 - (t * 0.8 % 1)) * worldW;
      pin.material.opacity = worldW;
    }
    pin.visible = pinHalo.visible = !!pinLatLon && worldW > 0.02;

    // weather → scene
    fieldMat.uniforms.uRain.value += (rainTarget - fieldMat.uniforms.uRain.value) * k(2);
    dustMat.uniforms.uBeam.value = beamTarget;

    // pointer force field in the plane through the subject
    ray.setFromCamera(pointer, camera);
    camera.getWorldDirection(camDir);
    plane.setFromNormalAndCoplanarPoint(camDir.negate(), hero.position);
    if (ray.ray.intersectPlane(plane, hit)) fieldMat.uniforms.uMouse.value.lerp(hit, k(10));
    pointerEnergy *= Math.exp(-dt * 1.6);
    fieldMat.uniforms.uMouseStrength.value = reduceMotion ? 0 : Math.min(1, pointerEnergy);

    fieldMat.uniforms.uTime.value = t; dustMat.uniforms.uTime.value = t;
    for (const sh of shafts) sh.material.uniforms.uTime.value = t;
    lens.uniforms.uTime.value = t;

    composer.render(dt);
    drawLabels(skyMode.on ? 1 : Math.max(0, 1 - Math.max(0, sec - 1) * 1.6));
    if (pendingCapture && --pendingCapture.wait <= 0) finishCapture();

    // adaptive quality: step down if frames stay slow
    sinceTierChange += dt;
    if (autoQuality && intro >= 1 && !idle && sinceTierChange > 1.5) {
      frameAcc += dt; frames++;
      if (frames >= 60) {
        const avg = frameAcc / frames;
        slowStreak = avg > 1 / 45 ? slowStreak + 1 : 0;
        const next = ORDER[ORDER.indexOf(tier.name) + 1];
        if (slowStreak >= 2 && next) { applyTier(TIERS[next]); sinceTierChange = 0; slowStreak = 0; }
        frameAcc = 0; frames = 0;
      }
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { running = false; }
    else if (!running) { running = true; requestAnimationFrame(frame); }
  });

  const coarse = matchMedia('(pointer: coarse)').matches || innerWidth < 700;
  applyTier(coarse ? TIERS.low : TIERS.high);
  requestAnimationFrame(frame);

  return {
    setProgress(p) { progressTarget = Math.max(0, Math.min(1, p)); },
    setWeather({ rain = 0, cloud = 0, layers = null, windKmh, windFrom } = {}) {
      weatherNow = { rain, cloud, layers, windKmh, windFrom };
      if (timeTravel) return;
      rainTarget = rain; beamTarget = 1 - cloud * 0.55; cloudCover = cloud;
      if (layers) sky.clouds.set({ ...layers, windKmh, windFrom, rain });
    },
    // looking at another date: today's clouds and rain do not belong there
    setTimeTravel(on) {
      timeTravel = on;
      if (on) { rainTarget = 0; beamTarget = 1; cloudCover = 0; sky.clouds.set({}); }
      else if (weatherNow) this.setWeather(weatherNow);
    },
    // [{ radiant: {alt, az} | null, v, perSecond, bright }]
    setMeteors(list) { meteorSources = list || []; },
    burst(radiant, v, n = 6) { for (let i = 0; i < n; i++) setTimeout(() => sky.meteors.spawn(radiant, v, 1.2), i * 260); },
    setSats(list) { sky.setSats(list); },
    setSkyMode, setDeviceOrientation, alignTo,
    get skyMode() { return skyMode.on; },
    getView() { return { yaw: skyMode.yaw, pitch: skyMode.pitch }; },
    // A photo of the open sky for the postcard: stands outside (sky mode) facing the Moon, or the south,
    // renders one frame at up to 2× resolution and returns it with the labels that were on screen.
    captureSky() {
      return new Promise((resolve) => {
        const wasOn = skyMode.on, keep = { yaw: skyMode.yaw, pitch: skyMode.pitch, fov: skyMode.fov };
        if (!wasOn) {
          setSkyMode(true);
          for (const o of hallBits) o.visible = false;
          skyMode.pitch = skyData && skyData.moon.alt > 5 ? Math.min(60, skyData.moon.alt + 12) : 28;
          skyMode.fov = 70; camera.fov = 70; camera.updateProjectionMatrix();
        }
        pendingCapture = { wait: 3, resolve, wasOn, keep };
      });
    },
    setAir(pm25) { haze = Math.max(0, Math.min(1, (pm25 - 15) / 150)); },
    setSky(data) { skyData = data; },
    setPaths(info) { sky.setPaths(info); },
    setCity(lat, lon) { pinLatLon = [lat, lon]; },
    setQuality(name) {
      autoQuality = name === 'auto';
      applyTier(name === 'auto' ? TIERS.high : TIERS[name]);
      sinceTierChange = 0;
    },
    get tier() { return tier.name; },
  };
}
