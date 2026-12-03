// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Moon explorer: a rotatable Moon with the NASA LROC colour map, lit by the real Sun for the chosen moment.
// The Sun and Earth directions are converted into lunar coordinates with the IAU rotation model, so the lit side,
// the terminator and the face turned to Earth (libration included) are the real ones.
import * as THREE from 'three';
import * as A from 'astronomy-engine';
import mapUrl from './assets/moon/moon-2k.jpg?url';
import { moonGeometry } from './sky/moonframe.js';

const DEG = Math.PI / 180;
export const SITES = [
  { name: 'Shiv Shakti Point', lat: -69.37, lon: 32.32, note: 'Chandrayaan-3 landed here on 23 August 2023, the first landing near the lunar south pole.', india: true },
  { name: 'Apollo 11', lat: 0.67408, lon: 23.47297, note: 'First crewed landing, 20 July 1969.' },
  { name: 'Apollo 12', lat: -3.01239, lon: -23.42157, note: 'Landed beside the Surveyor 3 probe, November 1969.' },
  { name: 'Apollo 14', lat: -3.6453, lon: -17.47136, note: 'Fra Mauro highlands, February 1971.' },
  { name: 'Apollo 15', lat: 26.13222, lon: 3.63386, note: 'First lunar rover, at Hadley Rille, July 1971.' },
  { name: 'Apollo 16', lat: -8.97301, lon: 15.50019, note: 'Descartes highlands, April 1972.' },
  { name: 'Apollo 17', lat: 20.1908, lon: 30.77168, note: 'Last crewed landing so far, December 1972.' },
  { name: 'Tycho', lat: -43.31, lon: -11.36, note: 'A young crater whose bright rays cross much of the near side.', feature: true },
  { name: 'Copernicus', lat: 9.62, lon: -20.08, note: 'A 93 km crater, easy to spot in binoculars.', feature: true },
  { name: 'Plato', lat: 51.62, lon: -9.38, note: 'A dark, lava-flooded crater on the edge of Mare Imbrium.', feature: true },
  { name: 'Sea of Tranquillity', lat: 8.35, lon: 30.83, note: 'Mare Tranquillitatis, where Apollo 11 landed.', feature: true },
  { name: 'Sea of Rains', lat: 32.8, lon: -15.6, note: 'Mare Imbrium, the largest of the round lava seas.', feature: true },
  { name: 'Sea of Crises', lat: 17.0, lon: 59.1, note: 'Mare Crisium, close to the eastern edge seen from Earth.', feature: true },
  { name: 'Ocean of Storms', lat: 18.4, lon: -57.4, note: 'Oceanus Procellarum, the biggest dark plain on the Moon.', feature: true },
];

// selenographic latitude/longitude → point on the unit sphere (lon 0 faces +x, east is −z, north is +y)
const point = (lat, lon, r = 1) => new THREE.Vector3(Math.cos(lat * DEG) * Math.cos(lon * DEG), Math.sin(lat * DEG), -Math.cos(lat * DEG) * Math.sin(lon * DEG)).multiplyScalar(r);

const vert = /* glsl */ `
varying vec2 vUv; varying vec3 vN;
void main(){ vUv = uv; vN = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const frag = /* glsl */ `
uniform sampler2D uMap; uniform vec3 uSun; uniform float uEarthshine; uniform vec3 uCam;
varying vec2 vUv; varying vec3 vN;
void main(){
  vec3 albedo = texture2D(uMap, vUv).rgb;
  float mu0 = dot(vN, uSun), mu = max(dot(vN, normalize(uCam)), 0.0);
  // Lommel–Seeliger: the Moon's limb stays bright instead of fading like a matte ball
  float ls = mu0 > 0.0 ? 2.0 * mu0 / (mu0 + mu + 1e-3) : 0.0;
  float soft = smoothstep(-0.03, 0.06, mu0);
  vec3 col = albedo * (ls * soft * 1.75 + uEarthshine);
  gl_FragColor = vec4(pow(col, vec3(1.0 / 1.1)), 1.0);
}`;

export function createMoonView(canvas, labelsEl) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const tex = new THREE.TextureLoader().load(mapUrl, () => { ready = true; });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  let ready = false;
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag,
    uniforms: { uMap: { value: tex }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uEarthshine: { value: 0.02 }, uCam: { value: new THREE.Vector3(1, 0, 0) } } });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), mat);
  scene.add(globe);
  const dots = new THREE.Group();
  scene.add(dots);
  const dotGeo = new THREE.SphereGeometry(0.008, 8, 6);
  const marks = SITES.map((s) => {
    const m = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: s.india ? 0xffb35c : s.feature ? 0x9fc3ff : 0xffffff }));
    m.position.copy(point(s.lat, s.lon, 1.002));
    if (!s.feature) dots.add(m);
    const tag = Object.assign(document.createElement('span'), { textContent: s.name, className: s.india ? 'india' : s.feature ? 'feature' : '' });
    labelsEl.append(tag);
    return { ...s, m, tag, pos: point(s.lat, s.lon, 1.0) };
  });

  // camera orbits the Moon; north stays up
  const view = { lat: 0, lon: 0, dist: 4.2, target: null };
  let geo = null, running = false, raf = 0;
  function setMoment(date) {
    geo = moonGeometry(date);
    mat.uniforms.uSun.value.copy(point(geo.sun.lat, geo.sun.lon));
    const illum = A.Illumination(A.Body.Moon, date);
    mat.uniforms.uEarthshine.value = 0.012 + 0.03 * (1 - illum.phase_fraction);   // a thin Moon shows more earthshine
    view.lat = geo.earth.lat; view.lon = geo.earth.lon;
    return { geo, illum };
  }
  function flyTo(lat, lon, dist = 2.6) { view.target = { lat, lon, dist }; }
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix();
  }
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); view.target = null; });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const k = 0.25 * view.dist / 4;
    view.lon -= (e.clientX - drag.x) * k; view.lat = Math.max(-89, Math.min(89, view.lat + (e.clientY - drag.y) * k));
    drag = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.dist = Math.max(1.6, Math.min(8, view.dist * Math.exp(e.deltaY * 0.001))); view.target = null; }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const s = 5;
    if (e.key === 'ArrowLeft') view.lon -= s; else if (e.key === 'ArrowRight') view.lon += s;
    else if (e.key === 'ArrowUp') view.lat = Math.min(89, view.lat + s); else if (e.key === 'ArrowDown') view.lat = Math.max(-89, view.lat - s);
    else if (e.key === '+' || e.key === '=') view.dist = Math.max(1.6, view.dist / 1.15); else if (e.key === '-') view.dist = Math.min(8, view.dist * 1.15);
  });
  canvas.tabIndex = 0;

  const proj = new THREE.Vector3();
  function frame() {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (view.target) {
      const t = view.target;
      let dl = t.lon - view.lon; if (dl > 180) dl -= 360; if (dl < -180) dl += 360;
      view.lon += dl * 0.08; view.lat += (t.lat - view.lat) * 0.08; view.dist += (t.dist - view.dist) * 0.08;
      if (Math.abs(dl) < 0.05 && Math.abs(t.lat - view.lat) < 0.05) view.target = null;
    }
    camera.position.copy(point(view.lat, view.lon, view.dist));
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    mat.uniforms.uCam.value.copy(camera.position).normalize();
    renderer.render(scene, camera);
    const w = canvas.clientWidth, h = canvas.clientHeight, camDir = camera.position.clone().normalize();
    for (const m of marks) {
      const facing = m.pos.dot(camDir);
      proj.copy(m.pos).project(camera);
      const show = facing > 0.25 && (!m.feature || view.dist < 3.4);
      m.tag.style.opacity = show ? Math.min(1, (facing - 0.25) * 4) : 0;
      m.tag.style.transform = `translate(${(proj.x * 0.5 + 0.5) * w + 8}px, ${(-proj.y * 0.5 + 0.5) * h - 8}px)`;
    }
  }
  return {
    setMoment, flyTo, sites: SITES,
    start() { if (running) return; running = true; resize(); frame(); },
    stop() { running = false; cancelAnimationFrame(raf); },
    resize,
    get ready() { return ready; },
  };
}
