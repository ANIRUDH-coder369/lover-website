import * as THREE from 'three';
import {
  createHeartOutlineGeometry,
  createMiniHeartGeometry,
  createSculptedHeartGeometry,
  heartbeatWaveform,
} from './heartMath.js';

const FRESNEL_VERTEX = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRESNEL_FRAGMENT = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uPulse;
  uniform float uOpacity;

  varying vec3 vNormalWorld;
  varying vec3 vViewDir;

  void main() {
    float fresnel = pow(1.0 - max(dot(normalize(vNormalWorld), normalize(vViewDir)), 0.0), 2.4);
    vec3 col = mix(uColorA, uColorB, fresnel) * (1.2 + uPulse * 1.4);
    gl_FragColor = vec4(col, fresnel * uOpacity);
  }
`;

export class HeroHeart {
  constructor({ isMobile = false } = {}) {
    this.isMobile = isMobile;
    this.group = new THREE.Group();
    this.beatBpm = 68;
    this.phase = 0;
    this.prevPhase = 0;
    this.superBoost = 0;
    this.totalBeats = 0;

    this._buildHeartMeshes();
    this._buildOrbitingRings();
    this._buildShockwaves();
  }

  _buildHeartMeshes() {
    this.heartContainer = new THREE.Group();
    this.group.add(this.heartContainer);

    // 1. Primary Sculpted Ruby-Rose Crystal Heart
    const mainGeom = createSculptedHeartGeometry({
      scale: 1.55,
      segU: this.isMobile ? 24 : 48,
      segT: this.isMobile ? 56 : 120,
      depthRatio: 0.54,
    });
    this.crystalMaterial = this.isMobile
      ? new THREE.MeshStandardMaterial({
          color: new THREE.Color('#d10b40'),
          emissive: new THREE.Color('#ff1755'),
          emissiveIntensity: 0.55,
          roughness: 0.14,
          metalness: 0.22,
        })
      : new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#c90a3d'),
          emissive: new THREE.Color('#ff1755'),
          emissiveIntensity: 0.45,
          roughness: 0.09,
          metalness: 0.14,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
          iridescence: 0.72,
          iridescenceIOR: 1.38,
          sheen: 0.9,
          sheenRoughness: 0.25,
          sheenColor: new THREE.Color('#ffd0dc'),
          envMapIntensity: 1.35,
        });
    this.crystalMesh = new THREE.Mesh(mainGeom, this.crystalMaterial);
    this.heartContainer.add(this.crystalMesh);

    // 2. Inner Bioluminescent Rose-Gold Core
    const coreGeom = createSculptedHeartGeometry({
      scale: 1.18,
      segU: this.isMobile ? 14 : 28,
      segT: this.isMobile ? 32 : 64,
      depthRatio: 0.48,
    });
    this.innerMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.0, 0.55, 0.72), // HDR tint for subtle bloom
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.innerMesh = new THREE.Mesh(coreGeom, this.innerMaterial);
    this.heartContainer.add(this.innerMesh);

    // 3. Fresnel Aura Shell
    const auraGeom = createSculptedHeartGeometry({
      scale: 1.66,
      segU: this.isMobile ? 18 : 36,
      segT: this.isMobile ? 42 : 90,
      depthRatio: 0.56,
    });
    this.auraMaterial = new THREE.ShaderMaterial({
      vertexShader: FRESNEL_VERTEX,
      fragmentShader: FRESNEL_FRAGMENT,
      uniforms: {
        uColorA: { value: new THREE.Color('#ff3d77') },
        uColorB: { value: new THREE.Color('#ffd6ba') },
        uPulse: { value: 0 },
        uOpacity: { value: 0.72 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.auraMesh = new THREE.Mesh(auraGeom, this.auraMaterial);
    this.heartContainer.add(this.auraMesh);

    // 4. Delicate Rose-Gold Heart Facet Wire Lattice
    const wireGeom = createSculptedHeartGeometry({
      scale: 1.59,
      segU: 16,
      segT: 40,
      depthRatio: 0.55,
    });
    this.wireMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffb5c5'),
      wireframe: true,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.wireMesh = new THREE.Mesh(wireGeom, this.wireMaterial);
    this.heartContainer.add(this.wireMesh);

    // Warm heart point light radiating into the surrounding frames & particles
    this.coreLight = new THREE.PointLight('#ff3b78', 5.5, 18, 1.6);
    this.coreLight.position.set(0, 0.2, 0.8);
    this.group.add(this.coreLight);
  }

  _buildOrbitingRings() {
    this.orbitGroup = new THREE.Group();
    this.group.add(this.orbitGroup);

    const miniGeom = createMiniHeartGeometry(0.11);
    const miniMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffb3c6'),
      emissive: new THREE.Color('#ff3366'),
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.65,
    });

    const ringConfigs = [
      { radius: 2.65, tiltX: 0.55, tiltZ: 0.34, speed: 0.42, count: 4 },
      { radius: 3.15, tiltX: -0.48, tiltZ: -0.4, speed: -0.31, count: 5 },
    ];

    this.ringAssemblies = ringConfigs.map((cfg) => {
      const holder = new THREE.Group();
      holder.rotation.set(cfg.tiltX, 0, cfg.tiltZ);

      const torusGeom = new THREE.TorusGeometry(cfg.radius, 0.011, 10, 128);
      const torusMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ff85a1'),
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      holder.add(new THREE.Mesh(torusGeom, torusMat));

      const hearts = [];
      for (let i = 0; i < cfg.count; i++) {
        const angle = (i / cfg.count) * Math.PI * 2;
        const m = new THREE.Mesh(miniGeom, miniMat);
        m.position.set(
          Math.cos(angle) * cfg.radius,
          Math.sin(angle) * cfg.radius,
          0
        );
        holder.add(m);
        hearts.push(m);
      }

      this.orbitGroup.add(holder);
      return { holder, speed: cfg.speed, hearts, torusMat };
    });
  }

  _buildShockwaves() {
    const outlineGeom = createHeartOutlineGeometry(1.42, 130);
    this.shockwaves = [];
    for (let i = 0; i < 5; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.8, 0.5, 0.78),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(outlineGeom, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.shockwaves.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 1.9,
        maxScale: 2.8,
      });
    }
  }

  emitHeartShockwave(strength = 1.0) {
    const slot = this.shockwaves.find((s) => !s.active) || this.shockwaves[0];
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 1.65 + strength * 0.4;
    slot.maxScale = 2.4 + strength * 1.1;
    slot.mesh.visible = true;
    slot.mesh.scale.setScalar(1.0);
    slot.mesh.rotation.set(
      (Math.random() - 0.5) * 0.25,
      this.heartContainer.rotation.y,
      (Math.random() - 0.5) * 0.16
    );
    slot.mat.opacity = 0.72 * Math.min(1.25, strength);
  }

  triggerSuperPulse(strength = 1.0) {
    this.superBoost = Math.min(1.6, this.superBoost + 0.9 * strength);
    this.emitHeartShockwave(1.35 * strength);
  }

  update(dt, elapsed, onBeat) {
    this.superBoost = Math.max(0, this.superBoost - dt * 1.4);
    const effectiveBpm = this.beatBpm + this.superBoost * 26;
    const beatsPerSec = effectiveBpm / 60;

    this.prevPhase = this.phase;
    this.phase = (this.phase + dt * beatsPerSec) % 1;

    // Detect primary systole peak crossing (~0.11)
    if (this.prevPhase < 0.11 && this.phase >= 0.11) {
      this.totalBeats += 1;
      this.emitHeartShockwave(0.85 + this.superBoost * 0.45);
      if (onBeat) onBeat(this.totalBeats);
    }

    const pulse = heartbeatWaveform(this.phase);
    const boostPulse = pulse + this.superBoost * 0.45;

    // Smooth scale & buoyancy
    const targetScale = 1 + pulse * 0.085 + this.superBoost * 0.06;
    this.heartContainer.scale.setScalar(targetScale);
    this.heartContainer.position.y = Math.sin(elapsed * 1.35) * 0.14;
    this.heartContainer.rotation.y =
      Math.sin(elapsed * 0.42) * 0.38 + elapsed * 0.16;

    // Materials & glow
    this.crystalMaterial.emissiveIntensity = 0.35 + boostPulse * 0.95;
    this.innerMaterial.opacity = 0.18 + boostPulse * 0.35;
    this.wireMaterial.opacity = 0.05 + boostPulse * 0.14;
    this.auraMaterial.uniforms.uPulse.value = boostPulse;
    this.auraMaterial.uniforms.uOpacity.value = 0.55 + boostPulse * 0.35;
    this.coreLight.intensity = 4.5 + boostPulse * 6.5;

    // Orbiting mini-heart rings
    this.ringAssemblies.forEach((ring, idx) => {
      ring.holder.rotation.z += dt * ring.speed * (1 + this.superBoost * 0.8);
      ring.holder.rotation.y = Math.sin(elapsed * 0.3 + idx) * 0.25;
      ring.torusMat.opacity = 0.22 + boostPulse * 0.2;
      ring.hearts.forEach((h, hIdx) => {
        h.rotation.y = elapsed * 1.8 + hIdx;
        h.rotation.z = -ring.holder.rotation.z;
        h.scale.setScalar(1 + pulse * 0.25);
      });
    });

    // Update shockwaves
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life += dt;
      const t = sw.life / sw.maxLife;
      if (t >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      sw.mesh.scale.setScalar(1 + easeOut * (sw.maxScale - 1));
      sw.mat.opacity = Math.pow(1 - t, 1.8) * 0.72;
    }

    return pulse;
  }
}
