import * as THREE from 'three';
import { sampleHeart2D } from './heartMath.js';

const SPARK_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = aSize * uPixelRatio * (22.0 / max(1.5, -mvPos.z));
    vColor = aColor;
    vAlpha = aAlpha;
  }
`;

const SPARK_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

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
    vec2 uv = gl_PointCoord * 2.0 - 1.0;
    uv.y = -uv.y;
    uv *= 0.78;
    uv.y += 0.52;
    float d = sdHeart(uv);
    float core = smoothstep(0.06, -0.2, d);
    float glow = exp(-max(d, 0.0) * 4.8) * 0.68;
    float alpha = (core + glow) * vAlpha;
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(vColor * (1.5 + core * 0.6), alpha);
  }
`;

const MAX_SPARKS = 2400;
const SPARKS_PER_HEART = 150;

export class HeartFireworks {
  constructor({ isMobile = false } = {}) {
    this.group = new THREE.Group();
    this.autoFire = false;
    this.cooldown = 0.6;
    this.rockets = [];
    this.hasActiveSparks = false;
    this.sparksPerHeart = isMobile ? 75 : SPARKS_PER_HEART;

    this.positions = new Float32Array(MAX_SPARKS * 3);
    this.velocities = new Float32Array(MAX_SPARKS * 3);
    this.colors = new Float32Array(MAX_SPARKS * 3);
    this.sizes = new Float32Array(MAX_SPARKS);
    this.alphas = new Float32Array(MAX_SPARKS);
    this.ages = new Float32Array(MAX_SPARKS);
    this.lifetimes = new Float32Array(MAX_SPARKS);
    this.active = new Uint8Array(MAX_SPARKS);
    this.cursor = 0;

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.positions, 3)
    );
    this.geometry.setAttribute(
      'aColor',
      new THREE.BufferAttribute(this.colors, 3)
    );
    this.geometry.setAttribute(
      'aSize',
      new THREE.BufferAttribute(this.sizes, 1)
    );
    this.geometry.setAttribute(
      'aAlpha',
      new THREE.BufferAttribute(this.alphas, 1)
    );

    this.material = new THREE.ShaderMaterial({
      vertexShader: SPARK_VERT,
      fragmentShader: SPARK_FRAG,
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.group.add(this.points);

    this.palettes = [
      [new THREE.Color('#ff2a6d'), new THREE.Color('#ffd6ba')],
      [new THREE.Color('#ff4d88'), new THREE.Color('#fff0f3')],
      [new THREE.Color('#e0115f'), new THREE.Color('#ffb3c6')],
      [new THREE.Color('#ff758f'), new THREE.Color('#ffe5ec')],
    ];
  }

  setAutoFire(enabled) {
    this.autoFire = enabled;
    if (enabled) {
      this.cooldown = 0.15;
    }
  }

  setPixelRatio(pr) {
    this.material.uniforms.uPixelRatio.value = Math.min(pr, 2);
  }

  setTheme(isLight) {
    this.material.blending = isLight
      ? THREE.NormalBlending
      : THREE.AdditiveBlending;
    this.material.needsUpdate = true;
  }

  launchRocket(targetPos) {
    const startX = (targetPos?.x ?? (Math.random() - 0.5) * 11);
    const startY = -5.5;
    const startZ = targetPos?.z ?? (-4 - Math.random() * 5);
    const peakY = targetPos?.y ?? (2.4 + Math.random() * 3.4);

    this.rockets.push({
      pos: new THREE.Vector3(startX, startY, startZ),
      targetY: peakY,
      speedY: 7.5 + Math.random() * 2.5,
      trailTimer: 0,
      palette:
        this.palettes[Math.floor(Math.random() * this.palettes.length)],
    });
  }

  detonateHeart(center, palette) {
    const yaw = (Math.random() - 0.5) * 0.7;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const scale = 3.2 + Math.random() * 1.8;

    for (let i = 0; i < this.sparksPerHeart; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_SPARKS;
      const i3 = idx * 3;

      const t = (i / this.sparksPerHeart) * Math.PI * 2;
      const ring = i % 3 === 0 ? 0.65 : 1.0;
      const hp = sampleHeart2D(t, scale * ring);
      const jitter = (Math.random() - 0.5) * 0.35;

      const vx = (hp.x + jitter) * 1.15;
      const vy = (hp.y + 0.14 + jitter) * 1.15;
      const vz = (Math.random() - 0.5) * 0.85;

      this.positions[i3] = center.x;
      this.positions[i3 + 1] = center.y;
      this.positions[i3 + 2] = center.z;

      this.velocities[i3] = vx * cosY + vz * sinY;
      this.velocities[i3 + 1] = vy;
      this.velocities[i3 + 2] = -vx * sinY + vz * cosY;

      const c = palette[i % palette.length];
      this.colors[i3] = c.r;
      this.colors[i3 + 1] = c.g;
      this.colors[i3 + 2] = c.b;

      this.sizes[idx] = 2.4 + Math.random() * 2.4;
      this.alphas[idx] = 1.0;
      this.ages[idx] = 0;
      this.lifetimes[idx] = 1.6 + Math.random() * 0.9;
      this.active[idx] = 1;
    }
    this.hasActiveSparks = true;
    this.geometry.attributes.aColor.needsUpdate = true;
    this.geometry.attributes.aSize.needsUpdate = true;
  }

  _spawnTrailSpark(pos, color) {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_SPARKS;
    const i3 = idx * 3;

    this.positions[i3] = pos.x + (Math.random() - 0.5) * 0.1;
    this.positions[i3 + 1] = pos.y;
    this.positions[i3 + 2] = pos.z + (Math.random() - 0.5) * 0.1;

    this.velocities[i3] = (Math.random() - 0.5) * 0.4;
    this.velocities[i3 + 1] = -0.8 - Math.random() * 0.5;
    this.velocities[i3 + 2] = (Math.random() - 0.5) * 0.4;

    this.colors[i3] = color.r;
    this.colors[i3 + 1] = color.g;
    this.colors[i3 + 2] = color.b;

    this.sizes[idx] = 1.6;
    this.alphas[idx] = 0.9;
    this.ages[idx] = 0;
    this.lifetimes[idx] = 0.45;
    this.active[idx] = 1;
    this.hasActiveSparks = true;
    this.geometry.attributes.aColor.needsUpdate = true;
    this.geometry.attributes.aSize.needsUpdate = true;
  }

  update(dt) {
    if (!this.autoFire && this.rockets.length === 0 && !this.hasActiveSparks) {
      return;
    }

    if (this.autoFire) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) {
        this.launchRocket();
        this.cooldown = 0.75 + Math.random() * 0.75;
      }
    }

    // Update ascending rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.pos.y += r.speedY * dt;
      r.speedY *= Math.pow(0.985, dt * 60);
      r.trailTimer += dt;
      if (r.trailTimer > 0.025) {
        r.trailTimer = 0;
        this._spawnTrailSpark(r.pos, r.palette[1]);
      }
      if (r.pos.y >= r.targetY || r.speedY < 1.2) {
        this.detonateHeart(r.pos, r.palette);
        this.rockets.splice(i, 1);
      }
    }

    // Update all firework sparks
    let dirty = false;
    const drag = Math.pow(0.955, dt * 60);
    for (let i = 0; i < MAX_SPARKS; i++) {
      if (!this.active[i]) continue;
      dirty = true;
      this.ages[i] += dt;
      const t = this.ages[i] / this.lifetimes[i];
      if (t >= 1) {
        this.active[i] = 0;
        this.alphas[i] = 0;
        continue;
      }

      const i3 = i * 3;
      this.velocities[i3] *= drag;
      this.velocities[i3 + 1] = this.velocities[i3 + 1] * drag - 0.65 * dt;
      this.velocities[i3 + 2] *= drag;

      this.positions[i3] += this.velocities[i3] * dt;
      this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
      this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;

      const twinkle = 0.75 + 0.25 * Math.sin(this.ages[i] * 24 + i);
      this.alphas[i] = Math.pow(1 - t, 1.45) * twinkle;
    }

    this.hasActiveSparks = dirty;
    if (dirty) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.aAlpha.needsUpdate = true;
    }
  }
}
