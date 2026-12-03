// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The OpenCleave Authors
// GLSL for particles, dust, light shafts, the wet floor and the final lens pass.

export const noiseGLSL = /* glsl */ `
float hash13(vec3 p){ p = fract(p*0.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  float n000 = hash13(i), n100 = hash13(i+vec3(1,0,0)), n010 = hash13(i+vec3(0,1,0)), n110 = hash13(i+vec3(1,1,0));
  float n001 = hash13(i+vec3(0,0,1)), n101 = hash13(i+vec3(1,0,1)), n011 = hash13(i+vec3(0,1,1)), n111 = hash13(i+vec3(1,1,1));
  return mix(mix(mix(n000,n100,f.x), mix(n010,n110,f.x), f.y), mix(mix(n001,n101,f.x), mix(n011,n111,f.x), f.y), f.z);
}
float fbm(vec3 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*vnoise(p); p *= 2.03; a *= 0.5; } return s; }
`;

// ---------- morphing particle field ----------
export const fieldVert = /* glsl */ `
uniform float uTime, uMix, uIntro, uPixelRatio, uSize, uRain, uGlobeRot, uMouseStrength;
uniform int uA, uB;
uniform vec3 uMouse, uGlobeCenter;
attribute vec3 p0; attribute vec3 p1; attribute vec3 p2; attribute vec3 p3; attribute vec3 p4;
attribute vec4 aRand;   // x stagger, y size/rain flag, z phase, w land flag
varying vec3 vColor; varying float vAlpha; varying float vDepth;

const vec3 BRASS = vec3(0.95, 0.70, 0.38);
const vec3 MOON  = vec3(0.80, 0.86, 1.00);
const vec3 ICE   = vec3(0.40, 0.62, 1.00);

vec3 globePos(){
  float c = cos(uGlobeRot), s = sin(uGlobeRot);
  vec3 p = p4;
  return uGlobeCenter + vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z);
}
vec3 pick(int i){
  if (i == 0) return p0; if (i == 1) return p1; if (i == 2) return p2; if (i == 3) return p3; return globePos();
}
vec3 shapeColor(int i, vec3 p){
  float r = aRand.z;
  if (i == 0) return mix(mix(ICE, MOON, smoothstep(0.2, 0.9, r)), BRASS, step(0.86, r));
  if (i == 1) return aRand.y < 0.22 ? ICE * 1.8 : MOON;
  if (i == 2) return mix(MOON, BRASS, step(0.62, r));
  if (i == 3) return mix(ICE, BRASS, clamp((p.y - 0.1) / 5.6, 0.0, 1.0));
  return aRand.w > 0.5 ? mix(BRASS, MOON, r*0.35) : ICE * 0.7;
}
float shapeAlpha(int i){
  if (i == 2) return 0.85;
  if (i == 4) return aRand.w > 0.5 ? 1.0 : 0.22;
  if (i == 1) return aRand.y < 0.22 ? 1.0 : 0.7;
  return 0.8;
}

void main(){
  float st = aRand.x * 0.45;
  float m = smoothstep(st, st + 0.55, uMix);
  vec3 a = pick(uA), b = pick(uB);
  vec3 pos = mix(a, b, m);

  // fluid swirl while a morph is in flight
  float swirl = sin(m * 3.14159);
  float ph = aRand.z * 6.2831;
  pos += swirl * 0.9 * vec3(sin(ph + uTime*0.7 + a.y*1.3), cos(ph*1.3 + uTime*0.6 + a.x), sin(ph*0.7 + uTime*0.5 + a.z*1.1));

  // breathing
  pos += 0.035 * vec3(sin(uTime*0.9 + ph*3.0), cos(uTime*0.8 + ph*2.0), sin(uTime*0.7 + ph*5.0));

  // rain falls out of the cloud
  float cloudW = (uA == 1 ? 1.0 - m : 0.0) + (uB == 1 ? m : 0.0);
  float isRain = step(aRand.y, 0.22);
  pos.y -= cloudW * isRain * uRain * mod(uTime*2.2 + aRand.z*3.2, 3.2);

  // intro: converge from the scatter cloud (stored in position)
  float ii = smoothstep(aRand.x*0.5, aRand.x*0.5 + 0.5, uIntro);
  pos = mix(position, pos, ii);

  // pointer pushes particles away like a soft force field
  vec3 d = pos - uMouse;
  float dist = length(d);
  pos += (d / max(dist, 1e-3)) * uMouseStrength * 0.85 * exp(-dist*dist*0.9);

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float sz = uSize * (0.55 + aRand.y * 1.1);
  gl_PointSize = sz * uPixelRatio / max(-mv.z, 0.5);

  vColor = mix(shapeColor(uA, a), shapeColor(uB, b), m);
  float tw = 0.75 + 0.25*sin(uTime*2.0 + ph*7.0);
  vAlpha = mix(shapeAlpha(uA), shapeAlpha(uB), m) * tw * mix(0.35, 1.0, ii);
  // far side of the globe fades so the continents read cleanly
  float globeW = (uA == 4 ? 1.0 - m : 0.0) + (uB == 4 ? m : 0.0);
  if (globeW > 0.0) {
    vec3 gp = globePos();
    float facing = dot(normalize(gp - uGlobeCenter), normalize(cameraPosition - gp));
    vAlpha *= mix(1.0, mix(0.06, 1.0, smoothstep(-0.15, 0.35, facing)), globeW);
  }
  vDepth = -mv.z;
}
`;

export const pointFrag = /* glsl */ `
uniform float uFogDensity, uBright;
varying vec3 vColor; varying float vAlpha; varying float vDepth;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  a = a*a;
  float fog = exp(-uFogDensity*uFogDensity*vDepth*vDepth);
  gl_FragColor = vec4(vColor * a * vAlpha * fog * uBright, 1.0);
}
`;

// ---------- dust drifting through the hall, lit where it crosses the main beam ----------
export const dustVert = /* glsl */ `
uniform float uTime, uPixelRatio, uSize, uBeam;
attribute vec4 aRand;
varying vec3 vColor; varying float vAlpha; varying float vDepth;
${noiseGLSL}
void main(){
  vec3 p = position;
  float t = uTime * 0.05;
  p.x += (vnoise(vec3(p.xz*0.3, t + aRand.x*9.0)) - 0.5) * 2.0;
  p.z += (vnoise(vec3(p.zy*0.3, t*1.1 + aRand.y*9.0)) - 0.5) * 2.0;
  p.y = mod(p.y + uTime * (0.03 + aRand.z*0.05), 9.0);
  // main beam: a cone from (0,11,0.4) widening towards the floor
  float r = mix(1.7, 0.25, clamp(p.y/11.0, 0.0, 1.0));
  float dxz = length(p.xz - vec2(0.0, 0.4));
  float lit = exp(-pow(dxz/r, 2.0) * 2.5) * uBeam;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.4 + aRand.w) * uPixelRatio / max(-mv.z, 0.5);
  vColor = mix(vec3(0.35, 0.45, 0.7), vec3(1.0, 0.92, 0.8), lit);
  vAlpha = 0.12 + lit * 1.4;
  vDepth = -mv.z;
}
`;

// ---------- volumetric light shaft (cone shell with animated scattering) ----------
export const shaftVert = /* glsl */ `
varying vec3 vWorld; varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vDepth;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vec4 mv = viewMatrix * w;
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vUv = uv;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
export const shaftFrag = /* glsl */ `
uniform vec3 uColor; uniform float uTime, uIntensity, uFogDensity;
varying vec3 vWorld; varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vDepth;
${noiseGLSL}
void main(){
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float core = pow(facing, 3.0);
  float h = vUv.y;                      // 1 at the source, 0 at the floor
  float fall = smoothstep(0.0, 0.18, h) * (0.35 + 0.65*h);
  float n = fbm(vWorld*0.55 + vec3(0.0, -uTime*0.12, uTime*0.04));
  float streak = 0.6 + 0.4*sin(atan(vWorld.z, vWorld.x)*9.0 + n*4.0);
  float a = core * fall * (0.45 + 0.75*n) * streak * uIntensity;
  float nearFade = smoothstep(0.6, 2.5, vDepth);
  float fog = exp(-uFogDensity*uFogDensity*vDepth*vDepth*0.5);
  gl_FragColor = vec4(uColor, a * nearFade * fog);
}
`;

// ---------- planar reflection floor: rough, wet patches, fogged ----------
export const FloorShader = {
  name: 'WetFloor',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uFogColor: { value: null },
    uFogDensity: { value: 0.05 },
    uStrength: { value: 1.0 },
    uTexel: { value: null },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv; varying vec3 vWorld; varying float vDepth;
    void main(){
      vUv = textureMatrix * vec4(position, 1.0);
      vec4 w = modelMatrix * vec4(position, 1.0);
      vWorld = w.xyz;
      vec4 mv = viewMatrix * w;
      vDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec3 color; uniform vec3 uFogColor;
    uniform float uFogDensity, uStrength; uniform vec2 uTexel;
    varying vec4 vUv; varying vec3 vWorld; varying float vDepth;
    ${noiseGLSL}
    void main(){
      float n = fbm(vec3(vWorld.xz*0.45, 0.0));
      float wet = smoothstep(0.38, 0.72, n);
      vec2 jitter = (vec2(vnoise(vWorld*6.0), vnoise(vWorld*6.0+7.1)) - 0.5) * 0.012 * (1.0 - wet);
      vec2 uv = vUv.xy / vUv.w + jitter;
      float b = mix(3.5, 1.0, wet);
      vec3 r = texture2D(tDiffuse, uv).rgb * 0.36;
      r += texture2D(tDiffuse, uv + vec2( uTexel.x, 0.0)*b).rgb * 0.16;
      r += texture2D(tDiffuse, uv + vec2(-uTexel.x, 0.0)*b).rgb * 0.16;
      r += texture2D(tDiffuse, uv + vec2(0.0,  uTexel.y)*b*2.0).rgb * 0.16;
      r += texture2D(tDiffuse, uv + vec2(0.0, -uTexel.y)*b*2.0).rgb * 0.16;
      float tiles = smoothstep(0.02, 0.0, abs(fract(vWorld.x*0.5)-0.5)-0.48) + smoothstep(0.02, 0.0, abs(fract(vWorld.z*0.5)-0.5)-0.48);
      vec3 base = color * (0.85 + 0.3*n) * (1.0 - 0.25*clamp(tiles,0.0,1.0));
      vec3 col = base + r * mix(0.22, 0.75, wet) * uStrength;
      float fog = 1.0 - exp(-uFogDensity*uFogDensity*vDepth*vDepth);
      gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
    }`,
};

// ---------- final lens pass (after tone mapping): vignette, grain, edge dispersion ----------
export const LensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrain: { value: 0.035 },
    uAberration: { value: 0.0004 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uGrain, uAberration;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime*13.7) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec2 off = c * r2 * uAberration * 40.0;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      col *= mix(1.0, 0.45, smoothstep(0.12, 0.75, r2*2.2));
      col += (h(vUv*1000.0) - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }`,
};
