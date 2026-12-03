// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Meteors: short streaks that run away from their shower's radiant along great circles,
// at a speed and colour set by the shower's entry velocity. Positions go through the same sky mapping as the stars.
import * as THREE from 'three';

const MAX = 8, TRAIL = 28;
const DEG = Math.PI / 180;

const vert = /* glsl */ `
attribute float aA; attribute vec3 aCol; uniform float uPx; varying float vA; varying vec3 vCol;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
  gl_PointSize = (1.2 + 3.4 * aA) * uPx; vA = aA; vCol = aCol; }`;
const frag = /* glsl */ `
varying float vA; varying vec3 vCol;
void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vCol * a * vA * 3.0, 1.0); }`;

// alt/az (degrees) ↔ unit vector, x = east, y = north, z = up
const toVec = (alt, az) => [Math.cos(alt * DEG) * Math.sin(az * DEG), Math.cos(alt * DEG) * Math.cos(az * DEG), Math.sin(alt * DEG)];
const toAltAz = (v) => [Math.asin(Math.max(-1, Math.min(1, v[2]))) / DEG, (Math.atan2(v[0], v[1]) / DEG + 360) % 360];
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

export function createMeteors(parent, mapToSky) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAX * TRAIL * 3), alpha = new Float32Array(MAX * TRAIL), col = new Float32Array(MAX * TRAIL * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aA', new THREE.BufferAttribute(alpha, 1));
  geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx: { value: 1 } } });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 4;   // in front of stars, behind clouds
  parent.add(points);
  const live = [];
  const tmp = new THREE.Vector3();

  // radiant: { alt, az } or null for a sporadic meteor; velocity in km/s
  function spawn(radiant, velocity = 40, bright = 1, inView = () => true) {
    if (live.length >= MAX) return;
    for (let attempt = 0; attempt < 12; attempt++) {
      const alt = 12 + Math.random() * 68, az = Math.random() * 360;
      if (!inView(alt, az)) continue;
      const p = toVec(alt, az);
      let dir;
      if (radiant) {
        const r = toVec(radiant.alt, radiant.az);
        const c = p[0] * r[0] + p[1] * r[1] + p[2] * r[2];
        const dist = Math.acos(Math.max(-1, Math.min(1, c))) / DEG;
        if (dist < 12 || dist > 95) continue;
        dir = norm([p[0] - r[0] * c, p[1] - r[1] * c, p[2] - r[2] * c]);       // away from the radiant
      } else {
        const t = norm([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]);
        const c = t[0] * p[0] + t[1] * p[1] + t[2] * p[2];
        dir = norm([t[0] - p[0] * c, t[1] - p[1] * c, t[2] - p[2] * c]);
      }
      const len = (6 + Math.random() * 16) * (radiant ? 1 : 0.8);          // degrees of sky
      const dur = Math.max(0.25, Math.min(1.4, len / (0.35 * velocity)));    // faster meteors cross the same arc quicker
      const fast = Math.min(1, Math.max(0, (velocity - 20) / 50));
      const color = new THREE.Color().setRGB(1.0 - 0.25 * fast, 0.92 + 0.06 * fast, 0.7 + 0.28 * fast);
      live.push({ p, dir, len, dur, t: 0, bright: Math.min(1.6, bright * (0.6 + Math.random() * 0.9)), color });
      return;
    }
  }

  function update(dt) {
    let k = 0;
    for (let i = live.length - 1; i >= 0; i--) { live[i].t += dt; if (live[i].t > live[i].dur + 0.35) live.splice(i, 1); }
    for (const m of live) {
      const head = Math.min(1, m.t / m.dur);
      const fade = m.t > m.dur ? 1 - (m.t - m.dur) / 0.35 : 1;
      const flare = Math.sin(Math.min(1, m.t / m.dur) * Math.PI) * 0.6 + 0.4;
      for (let j = 0; j < TRAIL; j++, k++) {
        const f = head - (j / TRAIL) * 0.55;          // trail behind the head
        if (f < 0) { alpha[k] = 0; continue; }
        const a = f * m.len * DEG;
        const v = norm([m.p[0] * Math.cos(a) + m.dir[0] * Math.sin(a), m.p[1] * Math.cos(a) + m.dir[1] * Math.sin(a), m.p[2] * Math.cos(a) + m.dir[2] * Math.sin(a)]);
        const [alt, az] = toAltAz(v);
        mapToSky(alt, az, tmp);
        pos[k * 3] = tmp.x; pos[k * 3 + 1] = tmp.y; pos[k * 3 + 2] = tmp.z;
        alpha[k] = Math.pow(1 - j / TRAIL, 1.6) * m.bright * fade * flare;
        col[k * 3] = m.color.r; col[k * 3 + 1] = m.color.g; col[k * 3 + 2] = m.color.b;
      }
    }
    for (; k < MAX * TRAIL; k++) alpha[k] = 0;
    geo.attributes.position.needsUpdate = true; geo.attributes.aA.needsUpdate = true; geo.attributes.aCol.needsUpdate = true;
  }
  return { spawn, update, setPixelRatio(px) { mat.uniforms.uPx.value = px; }, get count() { return live.length; } };
}
