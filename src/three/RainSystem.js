import * as THREE from 'three';

const RAIN_COUNT = 2000;
const RIPPLE_COUNT = 48;

export class RainSystem {
  constructor(floorY = -1.64, { isMobile = false } = {}) {
    this.group = new THREE.Group();
    this.floorY = floorY;
    this.enabled = true;
    this.intensity = 1.0; // 1.0 = steady romantic rain, 1.8 = heavy rain mode
    this.rainCount = isMobile ? 620 : RAIN_COUNT;
    this.rippleCount = isMobile ? 18 : RIPPLE_COUNT;

    this._initStreaks();
    this._initRipples();
  }

  _initStreaks() {
    this.positions = new Float32Array(this.rainCount * 2 * 3);
    this.speeds = new Float32Array(this.rainCount);
    this.lengths = new Float32Array(this.rainCount);
    this.windX = -0.75;

    for (let i = 0; i < this.rainCount; i++) {
      this._resetDrop(i, true);
    }

    this.rainGeom = new THREE.BufferGeometry();
    this.rainGeom.setAttribute(
      'position',
      new THREE.BufferAttribute(this.positions, 3)
    );

    this.rainMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#c8dfff'),
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.rainLines = new THREE.LineSegments(this.rainGeom, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.group.add(this.rainLines);
  }

  _resetDrop(i, randomY = false) {
    const x = (Math.random() - 0.5) * 24;
    const y = randomY ? this.floorY + Math.random() * 13 : 9.5 + Math.random() * 3.5;
    const z = (Math.random() - 0.5) * 18 - 1;
    const speed = 11.5 + Math.random() * 6.5;
    const len = 0.32 + Math.random() * 0.34;

    this.speeds[i] = speed;
    this.lengths[i] = len;

    const idx = i * 6;
    this.positions[idx] = x;
    this.positions[idx + 1] = y;
    this.positions[idx + 2] = z;

    this.positions[idx + 3] = x + this.windX * len * 0.08;
    this.positions[idx + 4] = y + len;
    this.positions[idx + 5] = z;
  }

  _initRipples() {
    const ringGeom = new THREE.RingGeometry(0.06, 0.085, 28);
    ringGeom.rotateX(-Math.PI / 2);

    this.rippleMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffd6ea'),
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.rippleMesh = new THREE.InstancedMesh(
      ringGeom,
      this.rippleMat,
      this.rippleCount
    );
    this.rippleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.ripples = [];
    this.dummy = new THREE.Object3D();

    for (let i = 0; i < this.rippleCount; i++) {
      this.ripples.push({
        x: (Math.random() - 0.5) * 10.5,
        z: (Math.random() - 0.5) * 7.2 - 0.2,
        age: Math.random(),
        duration: 0.65 + Math.random() * 0.55,
        maxScale: 1.5 + Math.random() * 1.4,
      });
    }
    this.group.add(this.rippleMesh);
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.group.visible = enabled;
  }

  setIntensity(value) {
    this.intensity = value;
    this.rainMat.opacity = Math.min(0.55, (this.isLight ? 0.42 : 0.34) * value);
  }

  setTheme(isLight) {
    this.isLight = isLight;
    if (isLight) {
      this.rainMat.color.set('#4c76b8');
      this.rainMat.blending = THREE.NormalBlending;
      this.rippleMat.color.set('#d92662');
      this.rippleMat.blending = THREE.NormalBlending;
      this.rippleMat.opacity = 0.48;
    } else {
      this.rainMat.color.set('#c8dfff');
      this.rainMat.blending = THREE.AdditiveBlending;
      this.rippleMat.color.set('#ffd6ea');
      this.rippleMat.blending = THREE.AdditiveBlending;
      this.rippleMat.opacity = 0.42;
    }
    this.rainMat.needsUpdate = true;
    this.rippleMat.needsUpdate = true;
    this.setIntensity(this.intensity);
  }

  update(dt) {
    if (!this.enabled) return;

    const windStep = this.windX * dt * this.intensity;
    for (let i = 0; i < this.rainCount; i++) {
      const idx = i * 6;
      const dy = -this.speeds[i] * dt * this.intensity;
      const len = this.lengths[i] * (0.85 + this.intensity * 0.2);

      let x = this.positions[idx] + windStep;
      let y = this.positions[idx + 1] + dy;
      const z = this.positions[idx + 2];

      if (y < this.floorY) {
        this._resetDrop(i, false);
      } else {
        this.positions[idx] = x;
        this.positions[idx + 1] = y;
        this.positions[idx + 3] = x - this.windX * 0.04;
        this.positions[idx + 4] = y + len;
        this.positions[idx + 5] = z;
      }
    }
    this.rainGeom.attributes.position.needsUpdate = true;

    // Update terrace puddle ripples
    for (let i = 0; i < this.rippleCount; i++) {
      const r = this.ripples[i];
      r.age += (dt * this.intensity) / r.duration;
      if (r.age >= 1) {
        r.age = 0;
        r.x = (Math.random() - 0.5) * 11;
        r.z = (Math.random() - 0.5) * 7.2 - 0.2;
      }
      const s = 0.25 + r.age * r.maxScale;
      const taper = r.age < 0.82 ? 1 : Math.max(0.001, (1 - r.age) / 0.18);
      this.dummy.position.set(r.x, this.floorY + 0.015, r.z);
      this.dummy.scale.setScalar(s * taper);
      this.dummy.updateMatrix();
      this.rippleMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.rippleMesh.instanceMatrix.needsUpdate = true;
  }
}
