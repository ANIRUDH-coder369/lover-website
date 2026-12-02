import * as THREE from 'three';
import { createMiniHeartGeometry, sampleHeart2D } from './heartMath.js';

const PETAL_COUNT = 240;
const BURST_POOL_SIZE = 280;

export class HeartPetalsAndBursts {
  constructor({ isMobile = false } = {}) {
    this.group = new THREE.Group();
    this.mode = 'sanctuary';
    this.dummy = new THREE.Object3D();
    this.tmpColor = new THREE.Color();
    this.petalCount = isMobile ? 85 : PETAL_COUNT;
    this.burstPoolSize = isMobile ? 140 : BURST_POOL_SIZE;

    const miniGeom = createMiniHeartGeometry(0.11);
    const petalMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      emissive: new THREE.Color('#ff2e6a'),
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.15,
    });

    const palette = [
      '#ff2a6d',
      '#ff6584',
      '#ff9ebb',
      '#ffc2d1',
      '#ffd6ba',
      '#e0115f',
    ];

    // 1. Ambient floating 3D heart petals
    this.petalMesh = new THREE.InstancedMesh(miniGeom, petalMat, this.petalCount);
    this.petalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.petals = [];

    for (let i = 0; i < this.petalCount; i++) {
      const p = {
        pos: new THREE.Vector3(
          (Math.random() - 0.5) * 20,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 16
        ),
        rot: new THREE.Euler(
          Math.random() * Math.PI,
          Math.random() * Math.PI,
          Math.random() * Math.PI
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 1.6,
          (Math.random() - 0.5) * 1.1
        ),
        speedY: 0.35 + Math.random() * 0.65,
        swayAmp: 0.25 + Math.random() * 0.55,
        swayFreq: 0.5 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
        scale: 0.45 + Math.random() * 0.95,
      };
      this.petals.push(p);
      this.tmpColor.set(palette[i % palette.length]);
      this.petalMesh.setColorAt(i, this.tmpColor);
    }
    this.petalMesh.instanceColor.needsUpdate = true;
    this.group.add(this.petalMesh);

    // 2. Interactive 3D heart burst pool (clicks, trails, photo kisses, Send Love)
    const burstMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffffff'),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.burstMesh = new THREE.InstancedMesh(
      miniGeom,
      burstMat,
      this.burstPoolSize
    );
    this.burstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bursts = [];
    this.burstCursor = 0;

    for (let i = 0; i < this.burstPoolSize; i++) {
      this.bursts.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 1.4,
        baseScale: 0.8,
        gravity: -0.9,
      });
      this.tmpColor.set(palette[i % palette.length]).multiplyScalar(1.35);
      this.burstMesh.setColorAt(i, this.tmpColor);
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.burstMesh.instanceColor.needsUpdate = true;
    this.group.add(this.burstMesh);
  }

  setMode(mode) {
    this.mode = mode;
  }

  /**
   * Spawn a burst of 3D mini hearts arranged around a 3D heart silhouette or fountain.
   */
  spawnHeartBurst(origin, { count = 30, speed = 3.2, scale = 1.0, heartPattern = true } = {}) {
    const yaw = (Math.random() - 0.5) * 0.7;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    for (let i = 0; i < count; i++) {
      const slot = this.bursts[this.burstCursor];
      this.burstCursor = (this.burstCursor + 1) % this.burstPoolSize;

      slot.active = true;
      slot.life = 0;
      slot.maxLife = 1.1 + Math.random() * 0.85;
      slot.baseScale = (0.55 + Math.random() * 0.85) * scale;
      slot.gravity = heartPattern ? -0.45 : 0.75;
      slot.pos.copy(origin);

      if (heartPattern) {
        const t = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
        const hp = sampleHeart2D(t, 1);
        const radial = speed * (0.65 + Math.random() * 0.45);
        const vx = hp.x * radial;
        const vy = (hp.y + 0.14) * radial + 0.35;
        const vz = (Math.random() - 0.5) * 1.1;
        slot.vel.set(
          vx * cosY + vz * sinY,
          vy,
          -vx * sinY + vz * cosY
        );
      } else {
        slot.vel.set(
          (Math.random() - 0.5) * speed,
          0.9 + Math.random() * speed * 0.85,
          (Math.random() - 0.5) * speed
        );
      }

      slot.rot.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      slot.rotVel.set(
        (Math.random() - 0.5) * 4,
        (Math.random() - 0.5) * 4,
        (Math.random() - 0.5) * 4
      );
    }
  }

  /**
   * Spawn a delicate cursor trail mini-heart.
   */
  spawnTrailHeart(origin) {
    this.spawnHeartBurst(origin, {
      count: 2,
      speed: 0.75,
      scale: 0.55,
      heartPattern: false,
    });
  }

  update(dt, elapsed, beat) {
    const isRain = this.mode === 'rain';
    const verticalDir = isRain ? -1.85 : 0.65;

    for (let i = 0; i < this.petalCount; i++) {
      const p = this.petals[i];
      p.pos.y += p.speedY * verticalDir * dt;
      p.pos.x += Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp * dt;
      p.pos.z += Math.cos(elapsed * p.swayFreq * 0.8 + p.phase) * p.swayAmp * 0.6 * dt;

      if (p.pos.y > 7.5) p.pos.y = -7.5;
      if (p.pos.y < -7.5) p.pos.y = 7.5;

      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;

      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.setScalar(p.scale * (1 + beat * 0.14));
      this.dummy.updateMatrix();
      this.petalMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.petalMesh.instanceMatrix.needsUpdate = true;

    let anyBurst = false;
    for (let i = 0; i < this.burstPoolSize; i++) {
      const b = this.bursts[i];
      if (!b.active) continue;
      anyBurst = true;
      b.life += dt;
      const t = b.life / b.maxLife;
      if (t >= 1) {
        b.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.burstMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      b.vel.y += b.gravity * dt;
      b.vel.multiplyScalar(Math.pow(0.96, dt * 60));
      b.pos.addScaledVector(b.vel, dt);

      b.rot.x += b.rotVel.x * dt;
      b.rot.y += b.rotVel.y * dt;
      b.rot.z += b.rotVel.z * dt;

      // Pop in fast, shrink gently out
      const popIn = Math.min(1, t * 8);
      const fadeOut = 1 - Math.pow(t, 2);
      this.dummy.position.copy(b.pos);
      this.dummy.rotation.copy(b.rot);
      this.dummy.scale.setScalar(b.baseScale * popIn * fadeOut);
      this.dummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (anyBurst) {
      this.burstMesh.instanceMatrix.needsUpdate = true;
    }
  }
}
