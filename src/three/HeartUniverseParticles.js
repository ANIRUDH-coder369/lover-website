import * as THREE from 'three';
import { sampleHeart2D, sampleHeartVolume3D } from './heartMath.js';

const PARTICLE_VERTEX = /* glsl */ `
  attribute vec3 aPosSanctuary;
  attribute vec3 aPosGalaxy;
  attribute vec3 aPosRain;
  attribute vec3 aPosFireworks;
  attribute vec3 aPosForever;
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBeat;
  uniform float uSizeFactor;
  uniform vec4 uWeights; // x: sanctuary, y: galaxy, z: rain, w: fireworks
  uniform float uForeverWeight;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 pos =
      aPosSanctuary * uWeights.x +
      aPosGalaxy * uWeights.y +
      aPosRain * uWeights.z +
      aPosFireworks * uWeights.w +
      aPosForever * uForeverWeight;

    // Gentle romantic orbital drift & breathing with the heartbeat
    float swirl = uTime * (0.14 + 0.08 * sin(aPhase)) + aPhase;
    float radial = length(pos.xz);
    float breath = 1.0 + uBeat * 0.045 * smoothstep(12.0, 1.5, radial);
    pos *= breath;

    // Subtle floating wave
    pos.y += sin(uTime * 0.9 + aPhase * 3.0) * 0.14;
    pos.x += cos(swirl * 0.45) * 0.08;
    pos.z += sin(swirl * 0.45) * 0.08;

    // Slow gentle rotation in galaxy & rain modes
    float angle = uTime * (0.04 * uWeights.x + 0.06 * uWeights.y + 0.16 * uWeights.z);
    float cs = cos(angle);
    float sn = sin(angle);
    pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.72 + 0.35 * sin(uTime * 2.4 + aPhase * 6.2831);
    gl_PointSize = aSize * uPixelRatio * twinkle * (uSizeFactor / max(1.5, -mvPosition.z));

    vColor = aColor * (1.0 + uBeat * 0.32);
    vAlpha = clamp(twinkle * 0.92, 0.25, 1.0);
  }
`;

const PARTICLE_FRAGMENT = /* glsl */ `
  uniform float uLightMode;
  varying vec3 vColor;
  varying float vAlpha;

  // Signed distance to a heart shape inside [-1, 1] point sprite coordinates
  float sdHeart(vec2 p) {
    p.x = abs(p.x);
    if (p.y + p.x > 1.0) {
      return sqrt(dot(p - vec2(0.25, 0.75), p - vec2(0.25, 0.75))) - sqrt(2.0) / 4.0;
    }
    return sqrt(min(
      dot(p - vec2(0.0, 1.0), p - vec2(0.0, 1.0)),
      dot(p - 0.5 * max(p.x + p.y, 0.0), p - 0.5 * max(p.x + p.y, 0.0))
    )) * sign(p.x - p.y);
  }

  void main() {
    // Map gl_PointCoord [0..1] -> centered upright heart coords (x in [-0.6,0.6], y in [0,1.1])
    vec2 uv = gl_PointCoord * 2.0 - 1.0;
    uv.y = -uv.y;
    uv *= 0.78;
    uv.y += 0.52;

    float d = sdHeart(uv);
    float core = smoothstep(0.06, -0.18, d);
    float halo = exp(-max(d, 0.0) * 5.4) * 0.62;
    float alpha = (core + halo) * vAlpha;

    if (alpha < 0.02) discard;
    vec3 darkCol = vColor * (1.15 + core * 0.5);
    vec3 lightCol = mix(vec3(0.84, 0.07, 0.34), vec3(1.0, 0.42, 0.62), core);
    gl_FragColor = vec4(mix(darkCol, lightCol, uLightMode), alpha);
  }
`;

export class HeartUniverseParticles {
  constructor(count = 7500, { isMobile = false } = {}) {
    this.count = count;
    this.isMobile = isMobile;
    this.weights = new THREE.Vector4(0, 0, 0, 0);
    this.targetWeights = new THREE.Vector4(0, 0, 0, 0);
    this.foreverWeight = 1;
    this.targetForeverWeight = 1;

    const posSanctuary = new Float32Array(count * 3);
    const posGalaxy = new Float32Array(count * 3);
    const posRain = new Float32Array(count * 3);
    const posFireworks = new Float32Array(count * 3);
    const posForever = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    const palette = [
      new THREE.Color('#ff2a6d'),
      new THREE.Color('#ff758f'),
      new THREE.Color('#ffb3c6'),
      new THREE.Color('#ffd6ba'),
      new THREE.Color('#ffe5ec'),
      new THREE.Color('#ff4d88'),
    ];

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const frac = i / count;

      // 1. Sanctuary: Swirling Heart Vortex + Halo + Deep Stars
      if (frac < 0.42) {
        const t = (i / (count * 0.42)) * Math.PI * 2 * 5;
        const hp = sampleHeart2D(t, 4.2 + (Math.random() - 0.5) * 1.4);
        posSanctuary[i3] = hp.x + (Math.random() - 0.5) * 0.55;
        posSanctuary[i3 + 1] = hp.y * 0.45 + (Math.random() - 0.5) * 1.3;
        posSanctuary[i3 + 2] =
          hp.y * 0.85 + (Math.random() - 0.5) * 0.9;
      } else if (frac < 0.72) {
        const hv = sampleHeartVolume3D(3.1, 0.75);
        posSanctuary[i3] = hv.x * 1.85;
        posSanctuary[i3 + 1] = hv.y * 1.65;
        posSanctuary[i3 + 2] = hv.z * 2.2 - 1.5;
      } else {
        const r = 10 + Math.random() * 18;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        posSanctuary[i3] = r * Math.sin(phi) * Math.cos(theta);
        posSanctuary[i3 + 1] = r * Math.cos(phi) * 0.85;
        posSanctuary[i3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      }

      // 2. Galaxy: Grand Nested Twin 3D Heart Constellation
      if (frac < 0.78) {
        const t = Math.random() * Math.PI * 2;
        const ringScale = frac < 0.45 ? 6.6 : 8.4;
        const hp = sampleHeart2D(t, ringScale);
        const spread = (Math.random() - 0.5) * 0.9;
        posGalaxy[i3] = hp.x + spread;
        posGalaxy[i3 + 1] = hp.y + 0.8 + (Math.random() - 0.5) * 0.85;
        posGalaxy[i3 + 2] =
          Math.sin(t * 2.0) * 1.4 + (Math.random() - 0.5) * 1.3;
      } else {
        const r = 11 + Math.random() * 14;
        const a = Math.random() * Math.PI * 2;
        posGalaxy[i3] = Math.cos(a) * r;
        posGalaxy[i3 + 1] = (Math.random() - 0.5) * 12;
        posGalaxy[i3 + 2] = Math.sin(a) * r;
      }

      // 3. Rain: Twin Flame DNA Heart Ribbons
      if (frac < 0.75) {
        const strand = i % 2 === 0 ? 0 : Math.PI;
        const y = ((i / (count * 0.75)) - 0.5) * 14;
        const radius = 2.6 + Math.sin(y * 0.45) * 1.1;
        const angle = y * 0.95 + strand;
        posRain[i3] = Math.cos(angle) * radius + (Math.random() - 0.5) * 0.5;
        posRain[i3 + 1] = y + (Math.random() - 0.5) * 0.4;
        posRain[i3 + 2] = Math.sin(angle) * radius + (Math.random() - 0.5) * 0.5;
      } else {
        const hp = sampleHeart2D(Math.random() * Math.PI * 2, 7.2);
        posRain[i3] = hp.x;
        posRain[i3 + 1] = 4.6 + (Math.random() - 0.5) * 1.2;
        posRain[i3 + 2] = hp.y * 0.7;
      }

      // 4. Fireworks: Twilight Sky Heart Dome
      if (frac < 0.55) {
        const r = 11 + Math.random() * 12;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.62;
        posFireworks[i3] = r * Math.sin(phi) * Math.cos(theta);
        posFireworks[i3 + 1] = r * Math.cos(phi) - 1.5;
        posFireworks[i3 + 2] = -Math.abs(r * Math.sin(phi) * Math.sin(theta)) - 2;
      } else {
        const hp = sampleHeart2D(Math.random() * Math.PI * 2, 9.2);
        posFireworks[i3] = hp.x;
        posFireworks[i3 + 1] = hp.y * 0.8 + 3.2 + (Math.random() - 0.5) * 0.8;
        posFireworks[i3 + 2] = -7.5 + (Math.random() - 0.5) * 2.5;
      }

      // 5. Forever: Starry Balcony Sky & Sparkler Dust around Neon Heart
      if (frac < 0.35) {
        const hp = sampleHeart2D(Math.random() * Math.PI * 2, 2.55 + Math.random() * 0.8);
        posForever[i3] = hp.x + 0.65 + (Math.random() - 0.5) * 0.45;
        posForever[i3 + 1] = hp.y + 2.55 + (Math.random() - 0.5) * 0.45;
        posForever[i3 + 2] = -2.5 + (Math.random() - 0.5) * 0.9;
      } else {
        const r = 10 + Math.random() * 16;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.52;
        posForever[i3] = r * Math.sin(phi) * Math.cos(theta);
        posForever[i3 + 1] = r * Math.cos(phi) + 0.8;
        posForever[i3 + 2] = -Math.abs(r * Math.sin(phi) * Math.sin(theta)) - 3.5;
      }

      sizes[i] = 1.6 + Math.pow(Math.random(), 2.2) * 3.8;
      phases[i] = Math.random();

      const c = palette[Math.floor(Math.random() * palette.length)];
      colors[i3] = c.r;
      colors[i3 + 1] = c.g;
      colors[i3 + 2] = c.b;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(posForever, 3)
    );
    geometry.setAttribute(
      'aPosSanctuary',
      new THREE.BufferAttribute(posSanctuary, 3)
    );
    geometry.setAttribute(
      'aPosGalaxy',
      new THREE.BufferAttribute(posGalaxy, 3)
    );
    geometry.setAttribute('aPosRain', new THREE.BufferAttribute(posRain, 3));
    geometry.setAttribute(
      'aPosFireworks',
      new THREE.BufferAttribute(posFireworks, 3)
    );
    geometry.setAttribute(
      'aPosForever',
      new THREE.BufferAttribute(posForever, 3)
    );
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    this.material = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX,
      fragmentShader: PARTICLE_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uBeat: { value: 0 },
        uSizeFactor: { value: this.isMobile ? 16.5 : 25.0 },
        uLightMode: { value: 0 },
        uWeights: { value: this.weights },
        uForeverWeight: { value: this.foreverWeight },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
  }

  setMode(mode) {
    this.targetWeights.set(
      mode === 'sanctuary' ? 1 : 0,
      mode === 'galaxy' ? 1 : 0,
      mode === 'rain' ? 1 : 0,
      mode === 'fireworks' ? 1 : 0
    );
    this.targetForeverWeight = mode === 'forever' ? 1 : 0;
  }

  setPixelRatio(pr) {
    this.material.uniforms.uPixelRatio.value = Math.min(pr, 2);
  }

  setTheme(isLight) {
    this.material.uniforms.uLightMode.value = isLight ? 1 : 0;
    this.material.blending = isLight
      ? THREE.NormalBlending
      : THREE.AdditiveBlending;
    this.material.needsUpdate = true;
  }

  update(dt, elapsed, beat) {
    const k = 1 - Math.exp(-dt * 2.6);
    this.weights.lerp(this.targetWeights, k);
    this.foreverWeight += (this.targetForeverWeight - this.foreverWeight) * k;
    this.material.uniforms.uTime.value = elapsed;
    this.material.uniforms.uBeat.value = beat;
    this.material.uniforms.uForeverWeight.value = this.foreverWeight;
  }
}
