// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// The live sky: dome colour, stars, the Sun and the Moon placed by their real altitude and azimuth,
// and today's paths. The view faces south: east is left, west is right, the floor is the horizon.
import * as THREE from 'three';
import { noiseGLSL } from './shaders.js';
import { createClouds } from './clouds.js';
import { createMeteors } from './meteors.js';

const DEG = Math.PI / 180;
// Bodies sit on a far sphere around the hall, so altitude 0 lands exactly on the floor's horizon line.
// Azimuth and altitude are compressed to fit the camera: the whole southern sky spans the view.
// In sky mode (trueSky) nothing is compressed: altitude and azimuth are drawn as they are, all the way round.
export const STAGE = { dist: 36, yawSpan: 20, yawBias: 8, maxElev: 16, radius: 1.6, trueSky: false };
// Altitude → on-screen elevation (degrees). Near the horizon it is scaled so the drawn disc's top edge
// touches the horizon exactly when the real Sun or Moon sets (upper limb at -0.83° with refraction).
// Higher up it is compressed so the whole day fits under the top of the view.
export function elevation(alt) {
  if (STAGE.trueSky) return Math.max(alt, -15);
  const rAng = Math.atan(STAGE.radius / STAGE.dist) / DEG;
  const slope = rAng / 0.83, knee = 1.5, kneeEl = slope * knee;
  if (alt <= knee) return slope * Math.max(alt, -15);
  return kneeEl + (STAGE.maxElev - kneeEl) * Math.pow(Math.min(1, (alt - knee) / (90 - knee)), 0.6);
}
export function stagePos(alt, az, out = new THREE.Vector3()) {
  let d = az - 180; // degrees from south, positive towards west
  if (d > 180) d -= 360; if (d < -180) d += 360;
  const yaw = STAGE.trueSky ? d * DEG : (Math.max(-1.1, Math.min(1.1, d / 120)) * STAGE.yawSpan + STAGE.yawBias) * DEG;
  const el = elevation(alt) * DEG;
  const D = STAGE.dist;
  return out.set(D * Math.sin(yaw) * Math.cos(el), D * Math.sin(el), -D * Math.cos(yaw) * Math.cos(el));
}

// Sky colour keyframes by the Sun's altitude (linear colour, before tone mapping).
const KEYS = [
  { h: -90, zen: [0.003, 0.006, 0.016], hor: [0.010, 0.016, 0.036], glow: [0.0, 0.0, 0.0] },
  { h: -18, zen: [0.004, 0.008, 0.022], hor: [0.014, 0.020, 0.045], glow: [0.0, 0.0, 0.0] },
  { h: -10, zen: [0.010, 0.020, 0.060], hor: [0.060, 0.050, 0.110], glow: [0.10, 0.04, 0.05] },
  { h: -4,  zen: [0.030, 0.055, 0.150], hor: [0.420, 0.180, 0.110], glow: [0.60, 0.22, 0.08] },
  { h: 1,   zen: [0.090, 0.160, 0.380], hor: [0.850, 0.420, 0.180], glow: [1.10, 0.50, 0.18] },
  { h: 8,   zen: [0.080, 0.200, 0.520], hor: [0.640, 0.540, 0.480], glow: [0.70, 0.45, 0.25] },
  { h: 20,  zen: [0.050, 0.170, 0.560], hor: [0.330, 0.520, 0.860], glow: [0.40, 0.36, 0.30] },
  { h: 90,  zen: [0.040, 0.150, 0.540], hor: [0.300, 0.500, 0.860], glow: [0.30, 0.28, 0.24] },
];
export function skyColours(sunAlt) {
  let i = 0;
  while (i < KEYS.length - 2 && sunAlt > KEYS[i + 1].h) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = Math.max(0, Math.min(1, (sunAlt - a.h) / (b.h - a.h)));
  const mix = (p, q) => p.map((v, k) => v + (q[k] - v) * t);
  return { zen: mix(a.zen, b.zen), hor: mix(a.hor, b.hor), glow: mix(a.glow, b.glow) };
}

const domeVert = /* glsl */ `
varying vec3 vDir;
void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const domeFrag = /* glsl */ `
uniform vec3 uZen, uHor, uGlow, uSunDir; uniform float uNight, uTime, uCloud;
varying vec3 vDir;
${noiseGLSL}
void main(){
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  vec3 col = mix(uHor, uZen, pow(up, 0.45));
  float s = max(dot(d, uSunDir), 0.0);
  col += uGlow * (pow(s, 24.0) * 0.45 + pow(s, 220.0) * 1.1) * (1.0 - uCloud * 0.7);
  float lum = dot(col, vec3(0.3, 0.55, 0.15));
  col = mix(col, vec3(lum) * vec3(0.95, 0.97, 1.0), uCloud * 0.65);
  if (d.y < 0.0) col = uHor * 0.7;
  gl_FragColor = vec4(col, 1.0);
}`;

const sunVert = /* glsl */ `
varying vec3 vN; varying vec3 vObj;
void main(){ vN = normalize(normalMatrix * normal); vObj = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const sunFrag = /* glsl */ `
uniform float uTime, uIntensity; uniform vec3 uTint;
varying vec3 vN; varying vec3 vObj;
${noiseGLSL}
void main(){
  float mu = clamp(normalize(vN).z, 0.0, 1.0);
  float limb = 1.0 - 0.62 * (1.0 - mu) - 0.18 * (1.0 - mu) * (1.0 - mu);   // limb darkening
  vec3 p = normalize(vObj);
  float gran = fbm(p * 14.0 + vec3(0.0, uTime * 0.04, uTime * 0.02));
  float cells = vnoise(p * 48.0 + uTime * 0.12);
  float spots = smoothstep(0.78, 0.86, fbm(p * 3.0 + 11.0)) * 0.55;
  vec3 col = uTint * (0.82 + 0.28 * gran + 0.12 * cells) * limb * (1.0 - spots);
  col = mix(col, col * vec3(1.0, 0.72, 0.45), (1.0 - mu) * 0.5);
  gl_FragColor = vec4(col * uIntensity, 1.0);
}`;

const moonVert = sunVert;
// Albedo of the near side: the major maria and best-known craters at their real selenographic positions.
const moonFrag = /* glsl */ `
uniform vec3 uL; uniform float uIntensity, uEarthshine, uDay; uniform vec3 uDayTint, uSkyBehind;
varying vec3 vN; varying vec3 vObj;
${noiseGLSL}
vec3 sel(float lat, float lon){ float a = radians(lat), o = radians(lon); return vec3(cos(a)*sin(o), sin(a), cos(a)*cos(o)); }
float mare(vec3 p, float lat, float lon, float r, float n){
  float d = degrees(acos(clamp(dot(p, sel(lat, lon)), -1.0, 1.0)));
  float rr = r * (0.7 + 0.6 * n);
  return smoothstep(rr * 1.05, rr * 0.55, d) * (0.75 + 0.25 * n);
}
float crater(vec3 p, float lat, float lon, float r){
  float d = degrees(acos(clamp(dot(p, sel(lat, lon)), -1.0, 1.0)));
  return smoothstep(r, r * 0.4, d);
}
void main(){
  vec3 p0 = normalize(vObj);
  // warp the surface so the seas get ragged, irregular shores instead of circles
  vec3 w = vec3(fbm(p0 * 3.0), fbm(p0 * 3.0 + 5.2), fbm(p0 * 3.0 + 9.7)) - 0.5;
  vec3 p = normalize(p0 + w * 0.22);
  float n = fbm(p0 * 4.0 + 3.1);
  float m = 0.0;
  m = max(m, mare(p, 33.0, -16.0, 17.0, n));   // Imbrium
  m = max(m, mare(p, 28.0, 17.5, 10.5, n));    // Serenitatis
  m = max(m, mare(p, 8.5, 31.4, 13.0, n));     // Tranquillitatis
  m = max(m, mare(p, 17.0, 59.1, 8.5, n));     // Crisium
  m = max(m, mare(p, -7.8, 51.3, 10.5, n));    // Fecunditatis
  m = max(m, mare(p, -15.2, 35.5, 5.8, n));    // Nectaris
  m = max(m, mare(p, -21.3, -16.6, 10.0, n));  // Nubium
  m = max(m, mare(p, -24.4, -38.6, 6.5, n));   // Humorum
  m = max(m, mare(p, 13.3, 3.6, 4.5, n));      // Vaporum
  m = max(m, mare(p, -10.0, -23.1, 6.0, n));   // Cognitum
  m = max(m, mare(p, 7.5, -30.9, 7.0, n));     // Insularum
  m = max(m, mare(p, 18.0, -57.0, 16.0, n));   // Procellarum (north)
  m = max(m, mare(p, 2.0, -50.0, 13.0, n));    // Procellarum (south)
  m = max(m, mare(p, 30.0, -62.0, 11.0, n));   // Procellarum (west)
  m = max(m, mare(p, 56.0, -25.0, 6.0, n));    // Frigoris
  m = max(m, mare(p, 57.0, 0.0, 5.5, n));
  m = max(m, mare(p, 56.0, 22.0, 5.0, n));
  m = max(m, mare(p, 51.6, -9.3, 2.2, 0.0) * 0.9); // Plato's dark floor
  float hi = 0.68 + 0.10 * fbm(p0 * 16.0) + 0.07 * (fbm(p0 * 60.0) - 0.5) - 0.06 * smoothstep(0.6, 0.8, vnoise(p0 * 90.0));
  float albedo = mix(hi, 0.40 + 0.06 * fbm(p0 * 24.0), m);
  // bright young craters, Tycho with its ray system
  vec3 ty = sel(-43.3, -11.4);
  float dT = degrees(acos(clamp(dot(p0, ty), -1.0, 1.0)));
  vec3 tang = normalize(p0 - ty * dot(p0, ty));
  float ang = atan(dot(tang, normalize(cross(ty, vec3(0,1,0)))), dot(tang, vec3(0,1,0)));
  float rays = pow(max(0.0, sin(ang * 23.0 + sin(ang * 7.0) * 2.0)), 18.0) * smoothstep(55.0, 4.0, dT);
  albedo += 0.22 * crater(p0, -43.3, -11.4, 2.4) + 0.12 * rays;
  albedo += 0.18 * crater(p0, 9.6, -20.1, 2.0) + 0.16 * crater(p0, 8.1, -38.0, 1.4) + 0.24 * crater(p0, 23.7, -47.4, 1.3);
  vec3 base = mix(vec3(0.74, 0.73, 0.70), vec3(0.62, 0.64, 0.68), m) * albedo;

  vec3 N = normalize(vN);
  float mu0 = dot(N, uL), mu = max(N.z, 0.0);
  float lit = mu0 > 0.0 ? (mu0 / (mu0 + mu + 1e-3)) * 1.6 * 0.7 + mu0 * 0.3 : 0.0;   // Lommel-Seeliger + Lambert
  lit *= smoothstep(-0.02, 0.06, mu0);
  vec3 col = base * lit * uIntensity + base * vec3(0.55, 0.65, 1.0) * uEarthshine + uSkyBehind * (1.0 - clamp(lit * 3.0, 0.0, 1.0)) * 0.9;
  col = mix(col, col * 0.55 + uDayTint * 0.45, uDay);  // a daytime moon looks washed into the blue
  gl_FragColor = vec4(col, 1.0);
}`;

const haloFrag = /* glsl */ `
uniform vec3 uColor; uniform float uStrength;
varying vec2 vUv;
void main(){ float r = length(vUv - 0.5) * 2.0; float a = exp(-r * r * 9.0) * 0.6 + exp(-r * 4.5) * 0.4; gl_FragColor = vec4(uColor * uStrength, a * smoothstep(1.0, 0.7, r)); }`;
const haloVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// Real stars: catalogue RA/Dec turned into altitude/azimuth on the GPU, then through the same stage mapping as the Sun and Moon.
const starVert = /* glsl */ `
uniform float uLst, uLat, uDist, uSpan, uBias, uMaxEl, uSlope, uPx, uTime, uNight, uTrue;
attribute vec2 aRaDec; attribute float aMag; attribute float aTemp;
varying vec3 vColor; varying float vAlpha;
const float D2R = 0.017453292519943295;
float elevation(float alt){
  float knee = 1.5, kneeEl = uSlope * knee;
  if (alt <= knee) return uSlope * max(alt, -15.0);
  return kneeEl + (uMaxEl - kneeEl) * pow(min(1.0, (alt - knee) / 88.5), 0.6);
}
vec3 tempColor(float k){
  float t = clamp((k - 3000.0) / 9000.0, 0.0, 1.0);
  return mix(mix(vec3(1.0, 0.62, 0.38), vec3(1.0, 0.96, 0.9), smoothstep(0.0, 0.35, t)), vec3(0.72, 0.82, 1.0), smoothstep(0.35, 1.0, t));
}
void main(){
  float ha = (uLst * 15.0 - aRaDec.x) * D2R, dec = aRaDec.y * D2R, lat = uLat * D2R;
  float sinAlt = sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(ha);
  float alt = asin(clamp(sinAlt, -1.0, 1.0)) / D2R;
  float azS = atan(sin(ha), cos(ha) * sin(lat) - tan(dec) * cos(lat)) / D2R;   // from south, + towards west
  float yaw = uTrue > 0.5 ? azS * D2R : (clamp(azS / 120.0, -1.1, 1.1) * uSpan + uBias) * D2R;
  float el = (uTrue > 0.5 ? max(alt, -15.0) : elevation(alt)) * D2R;
  vec3 p = uDist * vec3(sin(yaw) * cos(el), sin(el), -cos(yaw) * cos(el));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float bright = pow(10.0, -0.4 * (aMag - 1.0));
  gl_PointSize = clamp(1.8 + 2.2 * sqrt(bright), 1.6, 7.5) * uPx;
  float tw = 0.82 + 0.18 * sin(uTime * (2.0 + fract(aRaDec.x * 7.13) * 3.0) + aRaDec.y);
  float north = uTrue > 0.5 ? 1.0 : 1.0 - smoothstep(118.0, 130.0, abs(azS));
  vAlpha = clamp(0.3 + 0.7 * sqrt(bright), 0.0, 1.4) * tw * uNight * smoothstep(0.0, 1.5, alt) * north;
  vColor = tempColor(aTemp);
}`;
const starFrag = /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vColor * a * vAlpha * 2.4, 1.0); }`;
const planetFrag = /* glsl */ `
uniform float uAlpha; varying vec3 vColor; varying float vMag;
void main(){ float d = length(gl_PointCoord - 0.5); float core = smoothstep(0.5, 0.15, d); float glow = exp(-d * d * 18.0) * 0.5;
  gl_FragColor = vec4(vColor * (core + glow) * uAlpha * 2.2, 1.0); }`;
const planetVert = /* glsl */ `
uniform float uPx; attribute float aMag; attribute vec3 aColor; attribute float aVis;
varying vec3 vColor; varying float vMag;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(5.0 - aMag * 1.1, 2.5, 9.0) * uPx * aVis; vColor = aColor * aVis; vMag = aMag; }`;
const PLANET_COLORS = { Mercury: [0.85, 0.82, 0.78], Venus: [1.0, 0.97, 0.88], Mars: [1.0, 0.55, 0.38], Jupiter: [1.0, 0.92, 0.8], Saturn: [0.98, 0.86, 0.62] };

export function createSky(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), new THREE.ShaderMaterial({
    vertexShader: domeVert, fragmentShader: domeFrag, side: THREE.BackSide, depthWrite: false,
    uniforms: {
      uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uNight: { value: 1 }, uTime: { value: 0 }, uCloud: { value: 0 },
    },
  }));
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  group.add(dome);

  const sphere = new THREE.SphereGeometry(1, 96, 64);
  const sunMat = new THREE.ShaderMaterial({ vertexShader: sunVert, fragmentShader: sunFrag, uniforms: { uTime: { value: 0 }, uIntensity: { value: 5 }, uTint: { value: new THREE.Color(1, 0.93, 0.8) } } });
  const sun = new THREE.Mesh(sphere, sunMat);
  const moonMat = new THREE.ShaderMaterial({ vertexShader: moonVert, fragmentShader: moonFrag, uniforms: { uL: { value: new THREE.Vector3(0, 0, 1) }, uIntensity: { value: 1.6 }, uEarthshine: { value: 0.02 }, uDay: { value: 0 }, uDayTint: { value: new THREE.Color(0.4, 0.55, 0.8) }, uSkyBehind: { value: new THREE.Color() } } });
  const moon = new THREE.Mesh(sphere, moonMat);
  const halo = (color) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    vertexShader: haloVert, fragmentShader: haloFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uStrength: { value: 1 } },
  }));
  const sunHalo = halo(0xffc78a), moonHalo = halo(0xb8c8ff);
  group.add(sun, moon, sunHalo, moonHalo);

  // stars from the Yale Bright Star Catalogue
  const starMat = new THREE.ShaderMaterial({
    vertexShader: starVert, fragmentShader: starFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uLst: { value: 0 }, uLat: { value: 26.85 }, uDist: { value: 40 }, uSpan: { value: STAGE.yawSpan }, uBias: { value: STAGE.yawBias },
      uMaxEl: { value: STAGE.maxElev }, uSlope: { value: 1 }, uPx: { value: 1 }, uTime: { value: 0 }, uNight: { value: 0 }, uTrue: { value: 0 } },
  });
  const starGeo = new THREE.BufferGeometry();
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  group.add(stars);
  import('../data/stars.json').then(({ default: cat }) => {
    const n = cat.stars.length / 4, rd = new Float32Array(n * 2), mag = new Float32Array(n), temp = new Float32Array(n);
    for (let i = 0; i < n; i++) { rd[i * 2] = cat.stars[i * 4]; rd[i * 2 + 1] = cat.stars[i * 4 + 1]; mag[i] = cat.stars[i * 4 + 2]; temp[i] = cat.stars[i * 4 + 3]; }
    starGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    starGeo.setAttribute('aRaDec', new THREE.BufferAttribute(rd, 2));
    starGeo.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
    starGeo.setAttribute('aTemp', new THREE.BufferAttribute(temp, 1));
    onNamed && onNamed(cat.named);
  });
  let onNamed = null;

  // planets: five bright points placed like the Sun and Moon
  const PL = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
  const plGeo = new THREE.BufferGeometry();
  plGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(15), 3));
  plGeo.setAttribute('aMag', new THREE.BufferAttribute(new Float32Array(5), 1));
  plGeo.setAttribute('aVis', new THREE.BufferAttribute(new Float32Array(5), 1));
  plGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(PL.flatMap((p) => PLANET_COLORS[p])), 3));
  const plMat = new THREE.ShaderMaterial({ vertexShader: planetVert, fragmentShader: planetFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uPx: { value: 1 }, uAlpha: { value: 1 } } });
  const planets = new THREE.Points(plGeo, plMat);
  planets.frustumCulled = false;
  group.add(planets);
  const labels = [];   // { name, pos: Vector3, alpha } for the page to draw

  // real clouds, meteors and satellites
  const clouds = createClouds(group);
  const toSky = (alt, az, out) => stagePos(alt, az, out).multiplyScalar(38 / STAGE.dist);
  const meteors = createMeteors(group, toSky);
  const satGeo = new THREE.BufferGeometry();
  satGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  satGeo.setAttribute('aMag', new THREE.BufferAttribute(new Float32Array(3), 1));
  satGeo.setAttribute('aVis', new THREE.BufferAttribute(new Float32Array(3), 1));
  satGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array([1, 1, 1, 1, 0.95, 0.9, 0.9, 0.95, 1]), 3));
  const satMat = new THREE.ShaderMaterial({ vertexShader: planetVert, fragmentShader: planetFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uPx: { value: 1 }, uAlpha: { value: 1 } } });
  const satPoints = new THREE.Points(satGeo, satMat);
  satPoints.frustumCulled = false;
  group.add(satPoints);
  let sats = [];

  // today's paths, drawn as fine dotted arcs
  const pathMat = (color, opacity) => new THREE.PointsMaterial({ color, size: 0.16, transparent: true, opacity, depthWrite: false, sizeAttenuation: true });
  const sunPath = new THREE.Points(new THREE.BufferGeometry(), pathMat(0xe8b878, 0.75));
  const moonPath = new THREE.Points(new THREE.BufferGeometry(), pathMat(0xaebbd8, 0.45));
  group.add(sunPath, moonPath);
  let lastInfo = null;
  function setPaths(info) {
    lastInfo = info;
    for (const [pts, path] of [[info.sunPath, sunPath], [info.moonPath, moonPath]]) {
      const arr = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const [a0, z0] = pts[i], [a1, z1] = pts[i + 1];
        if (a0 < -1 && a1 < -1) continue;
        for (let k = 0; k < 4; k++) {   // 4 dots per 10 minutes
          const t = k / 4;
          let dz = z1 - z0; if (dz > 180) dz -= 360; if (dz < -180) dz += 360;
          const alt = a0 + (a1 - a0) * t, az = z0 + dz * t;
          if (alt < 0) continue;
          const v = stagePos(alt, az); arr.push(v.x * 1.01, v.y, v.z * 1.01);
        }
      }
      path.geometry.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      path.geometry.computeBoundingSphere();
    }
  }

  const tmp = new THREE.Vector3(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), e = new THREE.Euler();
  const Z = new THREE.Vector3(0, 0, 1);
  const state = { night: 1, day: 0, sunAlt: -30, colours: skyColours(-30), cloud: 0 };

  function update(sky, camera, t, cloud = 0) {
    const s = sky.sun, m = sky.moon;
    state.sunAlt = s.alt; state.cloud = cloud;
    const c = skyColours(s.alt);
    state.colours = c;
    state.day = THREE.MathUtils.smoothstep(s.alt, -4, 8);
    state.night = 1 - THREE.MathUtils.smoothstep(s.alt, -16, -4);
    const u = dome.material.uniforms;
    u.uZen.value.setRGB(...c.zen); u.uHor.value.setRGB(...c.hor); u.uGlow.value.setRGB(...c.glow);
    u.uNight.value = state.night; u.uTime.value = t; u.uCloud.value = cloud * 0.45;

    // Sun
    stagePos(s.alt, s.az, sun.position);
    const sunR = STAGE.radius * (1 / s.distAU);
    sun.scale.setScalar(sunR);
    const low = THREE.MathUtils.smoothstep(s.alt, -1, 14);   // reddening near the horizon
    sunMat.uniforms.uTint.value.setRGB(1.0, 0.55 + 0.4 * low, 0.28 + 0.55 * low);
    sunMat.uniforms.uIntensity.value = (1.6 + 1.4 * low) * (1 - cloud * 0.75);
    sunMat.uniforms.uTime.value = t;
    sun.visible = s.alt > -2;
    sunHalo.position.copy(sun.position).multiplyScalar(1.02);
    sunHalo.scale.setScalar(sunR * (5 + 4 * (1 - low)));
    sunHalo.material.uniforms.uColor.value.setRGB(1.0, 0.62 + 0.25 * low, 0.35 + 0.35 * low);
    sunHalo.material.uniforms.uStrength.value = (0.45 + 0.5 * (1 - low)) * (1 - cloud * 0.6);
    sunHalo.visible = sun.visible;
    sunHalo.quaternion.copy(camera.quaternion);
    u.uSunDir.value.copy(sun.position).sub(camera.position).normalize();

    // Moon: placed by altitude and azimuth, lit from the real Sun direction, turned so lunar north matches the sky
    stagePos(m.alt, m.az, moon.position);
    const moonR = STAGE.radius * (m.diamDeg / 0.5181);   // 0.5181° ≈ mean apparent diameter
    moon.scale.setScalar(moonR);
    moon.visible = m.alt > -2;
    const i = m.phaseAngle * DEG;
    moonMat.uniforms.uL.value.set(Math.sin(i) * m.limb[0], Math.sin(i) * m.limb[1], Math.cos(i)).normalize();
    moonMat.uniforms.uEarthshine.value = 0.05 * Math.pow(1 - m.fraction, 2) * state.night;
    moonMat.uniforms.uDay.value = state.day * 0.85;
    const mlow = THREE.MathUtils.smoothstep(m.alt, -1, 12);
    moonMat.uniforms.uIntensity.value = (0.75 + 0.55 * mlow) * (1 - cloud * 0.6);
    const up = Math.pow(Math.max(0, m.alt) / 90, 0.45);
    moonMat.uniforms.uSkyBehind.value.setRGB(c.hor[0] + (c.zen[0] - c.hor[0]) * up, c.hor[1] + (c.zen[1] - c.hor[1]) * up, c.hor[2] + (c.zen[2] - c.hor[2]) * up);
    const roll = Math.atan2(-m.pole[0], m.pole[1]);
    q.copy(camera.quaternion);
    q.multiply(qa.setFromAxisAngle(Z, roll));
    q.multiply(qa.setFromEuler(e.set(m.libLat * DEG, -m.libLon * DEG, 0, 'XYZ')));
    moon.quaternion.copy(q);
    moonHalo.position.copy(moon.position).multiplyScalar(1.02);
    moonHalo.scale.setScalar(moonR * 7);
    moonHalo.material.uniforms.uStrength.value = 0.35 * m.fraction * state.night * (1 - cloud * 0.7);
    moonHalo.visible = moon.visible;
    moonHalo.quaternion.copy(camera.quaternion);

    // stars and planets: what the naked eye could see given the darkness and cloud
    const su = starMat.uniforms;
    su.uLst.value = sky.lst; su.uLat.value = sky.lat; su.uTime.value = t;
    su.uSpan.value = STAGE.yawSpan; su.uBias.value = STAGE.yawBias; su.uMaxEl.value = STAGE.maxElev;
    su.uSlope.value = (Math.atan(STAGE.radius / STAGE.dist) / DEG) / 0.83;
    const dark = 1 - THREE.MathUtils.smoothstep(s.alt, -16, -5);
    su.uNight.value = dark * (1 - cloud * 0.9) * (1 - 0.6 * m.fraction * THREE.MathUtils.smoothstep(m.alt, 0, 20) * 0.6);
    labels.length = 0;
    const pPos = plGeo.attributes.position.array, pMag = plGeo.attributes.aMag.array, pVis = plGeo.attributes.aVis.array;
    (sky.planets || []).forEach((p, i) => {
      stagePos(p.alt, p.az, tmp).multiplyScalar(39 / STAGE.dist);
      pPos[i * 3] = tmp.x; pPos[i * 3 + 1] = tmp.y; pPos[i * 3 + 2] = tmp.z;
      pMag[i] = p.mag;
      // bright planets show through twilight: Venus earliest
      const needDark = THREE.MathUtils.clamp(-3 - (p.mag + 4) * 1.6, -12, -2);
      const vis = p.alt > 0.5 ? (1 - THREE.MathUtils.smoothstep(s.alt, needDark - 3, needDark + 1)) * (1 - cloud * 0.85) : 0;
      pVis[i] = vis;
      if (vis > 0.15) labels.push({ name: p.name, pos: tmp.clone(), alpha: vis, kind: 'planet' });
    });
    plGeo.attributes.position.needsUpdate = true; plGeo.attributes.aMag.needsUpdate = true; plGeo.attributes.aVis.needsUpdate = true;
    for (const st of sky.stars || []) {
      if (st.alt < 3 || su.uNight.value < 0.25) continue;
      let d = st.az - 180; if (d > 180) d -= 360; if (!STAGE.trueSky && Math.abs(d) > 118) continue;
      labels.push({ name: st.name, pos: stagePos(st.alt, st.az).multiplyScalar(40 / STAGE.dist), alpha: su.uNight.value * 0.8, kind: 'star' });
    }

    // satellites: bright points while they are in sunlight
    const sPos = satGeo.attributes.position.array, sMag = satGeo.attributes.aMag.array, sVis = satGeo.attributes.aVis.array;
    for (let i = 0; i < 3; i++) {
      const o = sats[i];
      if (!o || o.alt < 0) { sVis[i] = 0; continue; }
      stagePos(o.alt, o.az, tmp).multiplyScalar(37 / STAGE.dist);
      sPos[i * 3] = tmp.x; sPos[i * 3 + 1] = tmp.y; sPos[i * 3 + 2] = tmp.z;
      sMag[i] = Math.max(-3, o.mag);
      const v = o.sunlit ? (1 - THREE.MathUtils.smoothstep(s.alt, -8, -2)) * (1 - cloud * 0.8) : 0;
      sVis[i] = v;
      if (v > 0.1 || STAGE.trueSky) labels.push({ name: o.name, pos: tmp.clone(), alpha: Math.max(v, 0.6), kind: 'sat' });
    }
    satGeo.attributes.position.needsUpdate = true; satGeo.attributes.aMag.needsUpdate = true; satGeo.attributes.aVis.needsUpdate = true;
    if (STAGE.trueSky) {
      if (s.alt > -1) labels.push({ name: 'Sun', pos: sun.position.clone(), alpha: 1, kind: 'body' });
      if (m.alt > -1) labels.push({ name: 'Moon', pos: moon.position.clone(), alpha: 1, kind: 'body' });
    }

    sunPath.material.opacity = 0.25 + 0.5 * state.day;
    moonPath.material.opacity = 0.2 + 0.35 * state.night;
  }

  // fit the arc to the camera: narrower views get a tighter sweep
  function fit(halfFovDeg, wide) {
    if (STAGE.trueSky) return;
    const span = Math.min(20, halfFovDeg * 0.72), bias = wide ? 8 : 0;
    if (span !== STAGE.yawSpan || bias !== STAGE.yawBias) { STAGE.yawSpan = span; STAGE.yawBias = bias; if (lastInfo) setPaths(lastInfo); }
  }

  function setPixelRatio(px) { starMat.uniforms.uPx.value = px; plMat.uniforms.uPx.value = px; satMat.uniforms.uPx.value = px; meteors.setPixelRatio(px); }
  function setTrue(on) {
    STAGE.trueSky = on;
    starMat.uniforms.uTrue.value = on ? 1 : 0;
    if (lastInfo) setPaths(lastInfo);
  }
  // per-frame extras: clouds drift, meteors fly
  function tick(dt, t, sky, camera, { moonLight = 0, detail = true } = {}) {
    meteors.update(dt);
    const sunDir = new THREE.Vector3().copy(sun.position).normalize();
    const moonDir = new THREE.Vector3().copy(moon.position).normalize();
    const sc = sunMat.uniforms.uTint.value;
    clouds.update(dt, t, { day: state.day, night: state.night, colours: state.colours, sunDir, moonDir, moonLight, sunCol: sc, detail });
  }

  return { group, sun, moon, update, tick, setPaths, fit, state, labels, setPixelRatio, setTrue, clouds, meteors, toSky,
    setSats(list) { sats = list || []; },
    set onNamed(f) { onNamed = f; }, sunDirTo: (target) => tmp.copy(sun.position).sub(target).normalize() };
}
