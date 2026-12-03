// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// Real cloud cover drawn in three layers (low, middle, high) from the Open-Meteo forecast for the city.
// Each layer is a noise field thresholded so the covered share of the sky matches the forecast percentage,
// drifting with the wind and lit by the Sun, the Moon or, at night, the city's own glow from below.
import * as THREE from 'three';

const vert = /* glsl */ `
varying vec3 vDir;
void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const frag = /* glsl */ `
uniform float uLow, uMid, uHigh, uTime, uDay, uNight, uMoon, uRain, uDetail;
uniform vec2 uWind;
uniform vec3 uSunDir, uMoonDir, uSunCol, uHor, uZen, uGlow;
varying vec3 vDir;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm2(vec2 p, int oct){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ if (i >= oct) break; s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
// coverage (0..1) → noise threshold, tuned so the covered fraction of sky ≈ coverage
float cover(float n, float c, float soft){ if (c < 0.02) return 0.0; float th = mix(0.74, 0.22, c); return smoothstep(th - soft, th + soft, n); }
void main(){
  vec3 d = normalize(vDir);
  if (d.y < 0.0) discard;
  float h = d.y + 0.07;
  vec2 base = d.xz / h;
  int oct = uDetail > 0.5 ? 5 : 3;
  // layers: low clouds are big and close (fast parallax), high clouds small, thin and streaky
  vec2 uvL = base * 0.55 + uWind * uTime * 0.020;
  vec2 uvM = base * 0.95 + uWind * uTime * 0.028 + 17.0;
  vec2 uvH = base * 0.45 + uWind * uTime * 0.045 + 41.0;
  float nL = fbm2(uvL * 1.4, oct);
  float lowD = cover(nL, uLow, 0.12);
  float nM = fbm2(uvM * 3.2, oct) * 0.85 + n2(uvM * 11.0) * 0.15;
  float midD = cover(nM, uMid, 0.07);
  vec2 wdir = normalize(uWind + vec2(0.001));
  mat2 rot = mat2(wdir.x, -wdir.y, wdir.y, wdir.x);
  vec2 s = rot * uvH;
  float nH = fbm2(vec2(s.x * 0.6, s.y * 4.5), oct) * 0.8 + n2(vec2(s.x * 2.0, s.y * 26.0)) * 0.2;
  float highD = cover(nH, uHigh, 0.1) * 0.55;

  // light: daylight from the Sun's colour, twilight from the horizon glow, night from the Moon and the city
  float sunUp = max(dot(d, uSunDir), 0.0);
  float moonUp = max(dot(d, uMoonDir), 0.0);
  vec3 dayLit = mix(vec3(0.95), uSunCol, 0.35) * (0.55 + 0.6 * uDay);
  vec3 twilight = uGlow * 1.6 + uHor * 0.6;
  vec3 night = vec3(0.020, 0.024, 0.034) + vec3(0.050, 0.036, 0.022) * (1.0 - smoothstep(0.0, 0.5, d.y)) + vec3(0.11, 0.12, 0.14) * uMoon;
  vec3 lit = mix(night, mix(twilight, dayLit, uDay), clamp(uDay + (1.0 - uNight) * 0.6, 0.0, 1.0));
  vec3 shade = lit * mix(0.42, 0.62, uDay) * (1.0 - uRain * 0.45);
  float silver = pow(sunUp, 10.0) * (1.0 - uNight) * 1.4 + pow(moonUp, 20.0) * uMoon * 0.5;

  vec3 col = vec3(0.0); float a = 0.0;
  // back to front: high, middle, low
  vec3 cH = lit * 1.05 + silver * uSunCol;
  col = mix(col, cH, highD); a = a + highD * (1.0 - a);
  vec3 cM = mix(shade, lit, smoothstep(0.3, 0.9, nM)) + silver * uSunCol * 0.6;
  col = mix(col, cM, midD); a = a + midD * (1.0 - a);
  float thick = smoothstep(0.35, 0.95, nL);
  vec3 cL = mix(lit * 1.02, shade * 0.85, thick) + silver * uSunCol * 0.35 * (1.0 - thick);
  col = mix(col, cL, lowD); a = a + lowD * (1.0 - a);

  // haze towards the horizon so distant cloud melts into the sky
  float far = 1.0 - smoothstep(0.02, 0.35, d.y);
  col = mix(col, uHor * 1.1, far * 0.55);
  a *= 1.0 - far * 0.25;
  gl_FragColor = vec4(col, a * 0.97);
}`;

export function createClouds(parent) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.BackSide,
    uniforms: {
      uLow: { value: 0 }, uMid: { value: 0 }, uHigh: { value: 0 }, uTime: { value: 0 }, uDay: { value: 0 }, uNight: { value: 1 },
      uMoon: { value: 0 }, uRain: { value: 0 }, uDetail: { value: 1 }, uWind: { value: new THREE.Vector2(0.4, 0.2) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 0.9, 0.8) },
      uHor: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
    },
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 24), mat);
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  parent.add(mesh);
  const target = { low: 0, mid: 0, high: 0 };
  return {
    mesh,
    // cover in 0..1 per layer, wind speed in km/h and the direction it blows FROM (meteorological degrees)
    set({ low = 0, mid = 0, high = 0, windKmh = 8, windFrom = 270, rain = 0 } = {}) {
      Object.assign(target, { low, mid, high });
      const to = (windFrom + 180) * Math.PI / 180, s = Math.min(1.6, 0.15 + windKmh / 25);
      // world: +x is west, +z is north; wind blowing towards bearing `to`
      mat.uniforms.uWind.value.set(-Math.sin(to) * s, Math.cos(to) * s);
      mat.uniforms.uRain.value = rain;
    },
    update(dt, t, { day, night, colours, sunDir, moonDir, moonLight, sunCol, detail }) {
      const u = mat.uniforms, k = 1 - Math.exp(-dt * (target.low + target.mid + target.high > 0 ? 0.8 : 3));
      u.uLow.value += (target.low - u.uLow.value) * k;
      u.uMid.value += (target.mid - u.uMid.value) * k;
      u.uHigh.value += (target.high - u.uHigh.value) * k;
      u.uTime.value = t; u.uDay.value = day; u.uNight.value = night; u.uMoon.value = moonLight; u.uDetail.value = detail ? 1 : 0;
      u.uHor.value.setRGB(...colours.hor); u.uZen.value.setRGB(...colours.zen); u.uGlow.value.setRGB(...colours.glow);
      u.uSunDir.value.copy(sunDir); u.uMoonDir.value.copy(moonDir); u.uSunCol.value.copy(sunCol);
      mesh.visible = u.uLow.value + u.uMid.value + u.uHigh.value > 0.01;
    },
    get cover() { return target; },
  };
}
