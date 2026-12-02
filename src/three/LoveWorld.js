import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { HeroHeart } from './HeroHeart.js';
import { HeartUniverseParticles } from './HeartUniverseParticles.js';
import { HeartPetalsAndBursts } from './HeartPetalsAndBursts.js';
import { HeartFireworks } from './HeartFireworks.js';
import { PhotoConstellation } from './PhotoConstellation.js';
import { ProposalScene3D } from './ProposalScene3D.js';
import { RainSystem } from './RainSystem.js';
import { heartbeatWaveform } from './heartMath.js';

const CAMERA_PRESETS = {
  forever: {
    pos: new THREE.Vector3(0, 1.05, 9.8),
    target: new THREE.Vector3(0, 0.85, -1.0),
  },
  sanctuary: {
    pos: new THREE.Vector3(0, 1.4, 12.8),
    target: new THREE.Vector3(0, 0.2, 0),
  },
  galaxy: {
    pos: new THREE.Vector3(0, 0.9, 16.2),
    target: new THREE.Vector3(0, 0.7, 0),
  },
  rain: {
    pos: new THREE.Vector3(0, 0.5, 13.2),
    target: new THREE.Vector3(0, 0.1, 0),
  },
  fireworks: {
    pos: new THREE.Vector3(0, 0.8, 13.8),
    target: new THREE.Vector3(0, 1.3, -1.5),
  },
};

export class LoveWorld {
  constructor(canvas, photos, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.mode = 'forever';
    this.rainEnabled = true;
    this.opened = false;
    this.focusedPhotoIndex = -1;
    this.loveCount = 0;

    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDownPos = { x: 0, y: 0 };
    this.trailTimer = 0;

    this.flyTargetPos = null;
    this.flyTargetLook = null;
    this.isFlying = false;
    this.isPaused = false;
    this.isMobile =
      window.innerWidth < 820 ||
      (navigator.maxTouchPoints > 0 && window.innerWidth < 1024);

    this._initRendererAndScene();
    if (!this.isMobile) {
      this._initPostProcessing();
    }
    this._initLightingAndBackdrop();
    this._initEntities(photos);
    this._initEvents();

    this._syncModeVisibility();
    this._animate();
  }

  _computeResponsiveFov(w, h) {
    const aspect = Math.max(0.4, w / Math.max(1, h));
    if (aspect >= 1) return 46;
    const halfRad = THREE.MathUtils.degToRad(46 / 2);
    const widened =
      2 *
      THREE.MathUtils.radToDeg(
        Math.atan(Math.tan(halfRad) / Math.max(0.56, Math.sqrt(aspect)))
      );
    return THREE.MathUtils.clamp(widened, 46, 66);
  }

  _initRendererAndScene() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      this.isMobile ? 1.25 : 2
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.isMobile ? 1.15 : 1.06;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#12061c', 0.018);

    const fov = this._computeResponsiveFov(width, height);
    this.camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 120);
    // Intro camera frames the complete 3D rainy proposal balcony scene
    const isPortrait = width < height;
    this.camera.position.set(0, isPortrait ? 0.85 : 0.62, isPortrait ? 9.1 : 7.65);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 22;
    this.controls.maxPolarAngle = Math.PI * 0.54;
    this.controls.minPolarAngle = Math.PI * 0.22;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 0.42;
    this.controls.enabled = false;
    this.controls.target.set(0.05, 0.45, -1.0);
  }

  _initPostProcessing() {
    const width = window.innerWidth;
    const height = window.innerHeight;

    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * this.pixelRatio)),
      Math.max(1, Math.floor(height * this.pixelRatio)),
      { type: THREE.HalfFloatType }
    );

    this.composer = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.56,
      0.46,
      1.04
    );
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  _initLightingAndBackdrop() {
    if (!this.isMobile) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envRT = pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRT.texture;
      roomEnv.dispose();
      pmrem.dispose();
    }

    // Twilight indigo-rose starry night sky gradient dome (switches cleanly for light/dark)
    const skyGeom = new THREE.SphereGeometry(55, 32, 24);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color('#070414') },
        uMid: { value: new THREE.Color('#190b2e') },
        uHorizon: { value: new THREE.Color('#2f0e2c') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.15, 0.56, h));
          col = mix(col, uTop, smoothstep(0.56, 0.94, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeom, this.skyMat));

    this.ambientLight = new THREE.AmbientLight(
      '#eed8f2',
      this.isMobile ? 0.78 : 0.62
    );
    this.scene.add(this.ambientLight);

    if (this.isMobile) {
      this.hemiLight = new THREE.HemisphereLight('#ffe8f2', '#42162e', 0.85);
      this.scene.add(this.hemiLight);
    }

    this.moonLight = new THREE.DirectionalLight('#d7e2ff', 1.45);
    this.moonLight.position.set(6, 9, -8);
    this.scene.add(this.moonLight);

    this.warmFrontLight = new THREE.DirectionalLight('#ffe4d4', 1.25);
    this.warmFrontLight.position.set(-4, 5, 8);
    this.scene.add(this.warmFrontLight);

    this.roseRim = new THREE.DirectionalLight('#ff4d88', 0.95);
    this.roseRim.position.set(-6, 1, -5);
    this.scene.add(this.roseRim);
  }

  _initEntities(photos) {
    const opts = { isMobile: this.isMobile };
    this.proposalScene = new ProposalScene3D(opts);
    this.scene.add(this.proposalScene.group);

    this.rainSystem = new RainSystem(-1.64, opts);
    this.scene.add(this.rainSystem.group);

    this.heroHeart = new HeroHeart(opts);
    this.scene.add(this.heroHeart.group);

    this.universe = new HeartUniverseParticles(this.isMobile ? 2200 : 6500, opts);
    this.scene.add(this.universe.points);

    this.petals = new HeartPetalsAndBursts(opts);
    this.scene.add(this.petals.group);

    this.fireworks = new HeartFireworks(opts);
    this.scene.add(this.fireworks.group);

    const maxAniso = this.isMobile ? 2 : this.renderer.capabilities.getMaxAnisotropy();
    this.gallery = new PhotoConstellation(photos, maxAniso, opts);
    this.scene.add(this.gallery.group);
  }

  _syncModeVisibility() {
    const isForever = this.mode === 'forever';
    this.proposalScene.group.visible = isForever;
    this.heroHeart.group.visible = !isForever;
    this.controls.maxPolarAngle = isForever ? Math.PI * 0.54 : Math.PI * 0.78;
    this.rainSystem.setIntensity(this.mode === 'rain' ? 1.65 : 1.0);
  }

  _initEvents() {
    this._onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.pixelRatio = Math.min(
        window.devicePixelRatio || 1,
        this.isMobile ? 1.25 : 2
      );

      this.camera.fov = this._computeResponsiveFov(w, h);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();

      this.renderer.setPixelRatio(this.pixelRatio);
      this.renderer.setSize(w, h);
      if (this.composer) {
        this.composer.setPixelRatio(this.pixelRatio);
        this.composer.setSize(w, h);
      }

      this.universe.setPixelRatio(this.pixelRatio);
      this.fireworks.setPixelRatio(this.pixelRatio);
    };
    window.addEventListener('resize', this._onResize);

    this._onVisibility = () => {
      this.isPaused = document.hidden;
      if (!this.isPaused) {
        this.clock.getDelta();
      }
    };
    document.addEventListener('visibilitychange', this._onVisibility);

    this._onPointerMove = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (!this.opened) return;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hitIdx = this.gallery.hitTest(this.raycaster);
      const sceneHit =
        this.mode === 'forever'
          ? this.proposalScene.hitTest(this.raycaster)
          : null;

      this.gallery.setHovered(hitIdx);
      this.canvas.style.cursor =
        hitIdx >= 0 || sceneHit ? 'pointer' : 'grab';

      const now = performance.now();
      if (e.pointerType === 'mouse' && now - this.trailTimer > 90) {
        this.trailTimer = now;
        const point = this._projectPointerToScene(7.5);
        this.petals.spawnTrailHeart(point);
      }
    };
    this.canvas.addEventListener('pointermove', this._onPointerMove);

    this._onPointerDown = (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      if (this.opened && this.isFlying) {
        this.isFlying = false;
      }
    };
    this.canvas.addEventListener('pointerdown', this._onPointerDown);

    this._onPointerUp = (e) => {
      const dist = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      if (dist > 7 || !this.opened) return;

      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);

      // 1. Photo frame click
      const hitIdx = this.gallery.hitTest(this.raycaster);
      if (hitIdx >= 0) {
        this.focusPhoto(hitIdx);
        return;
      }

      // 2. Interactive 3D Proposal Balcony objects
      if (this.mode === 'forever') {
        const sceneHit = this.proposalScene.hitTest(this.raycaster);
        if (sceneHit) {
          if (sceneHit.type === 'ring') {
            this.proposalScene.triggerRingSparkle();
            this.sendLoveSurge(sceneHit.point);
            if (this.callbacks.onSpecialInteraction) {
              this.callbacks.onSpecialInteraction('ring');
            }
          } else if (sceneHit.type === 'teddy') {
            this.proposalScene.triggerTeddyHug();
            this.petals.spawnHeartBurst(sceneHit.point, {
              count: 40,
              speed: 3.4,
              scale: 1.05,
              heartPattern: true,
            });
            this._incrementLove(2);
            if (this.callbacks.onSpecialInteraction) {
              this.callbacks.onSpecialInteraction('teddy');
            }
          } else if (sceneHit.type === 'card') {
            this.petals.spawnHeartBurst(sceneHit.point, {
              count: 26,
              speed: 2.5,
              scale: 0.9,
              heartPattern: true,
            });
            if (this.callbacks.onSpecialInteraction) {
              this.callbacks.onSpecialInteraction('card');
            }
          }
          return;
        }
      } else {
        // 3. Central Crystal Heart click
        const heartHit = this.raycaster.intersectObject(
          this.heroHeart.crystalMesh,
          false
        );
        if (heartHit.length > 0) {
          this.sendLoveSurge(heartHit[0].point);
          return;
        }
      }

      // 4. Clicked sky -> burst 3D hearts
      const worldPt = this._projectPointerToScene(8.5);
      this.petals.spawnHeartBurst(worldPt, {
        count: 34,
        speed: 3.1,
        scale: 1.0,
        heartPattern: true,
      });
      if (this.mode === 'fireworks') {
        this.fireworks.launchRocket(
          new THREE.Vector3(
            worldPt.x,
            Math.max(1.8, worldPt.y + 1.5),
            worldPt.z - 2.5
          )
        );
      }
      this._incrementLove(1);
    };
    this.canvas.addEventListener('pointerup', this._onPointerUp);
  }

  _projectPointerToScene(distance = 8) {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const pt = new THREE.Vector3();
    this.raycaster.ray.at(distance, pt);
    return pt;
  }

  _incrementLove(delta) {
    this.loveCount += delta;
    if (this.callbacks.onLoveCount) {
      this.callbacks.onLoveCount(this.loveCount);
    }
  }

  setRainEnabled(enabled) {
    this.rainEnabled = enabled;
    this.rainSystem.setEnabled(enabled);
  }

  setTheme(mode) {
    const isLight = mode === 'light';
    if (isLight) {
      this.skyMat.uniforms.uTop.value.set('#f6bdd6');
      this.skyMat.uniforms.uMid.value.set('#ffe2ea');
      this.skyMat.uniforms.uHorizon.value.set('#fff5f8');
      this.scene.fog.color.set('#ffeaf2');
      this.scene.fog.density = 0.01;
      this.ambientLight.color.set('#fff7fa');
      this.ambientLight.intensity = this.isMobile ? 1.15 : 0.95;
      if (this.hemiLight) {
        this.hemiLight.color.set('#ffffff');
        this.hemiLight.groundColor.set('#f2c2d6');
        this.hemiLight.intensity = 1.05;
      }
      this.moonLight.color.set('#fff3db');
      this.moonLight.intensity = 1.6;
      this.warmFrontLight.intensity = 1.4;
      if (this.bloomPass) {
        this.bloomPass.threshold = 1.42;
        this.bloomPass.strength = 0.28;
      }
    } else {
      this.skyMat.uniforms.uTop.value.set('#070414');
      this.skyMat.uniforms.uMid.value.set('#190b2e');
      this.skyMat.uniforms.uHorizon.value.set('#2f0e2c');
      this.scene.fog.color.set('#12061c');
      this.scene.fog.density = 0.018;
      this.ambientLight.color.set('#eed8f2');
      this.ambientLight.intensity = this.isMobile ? 0.78 : 0.62;
      if (this.hemiLight) {
        this.hemiLight.color.set('#ffe8f2');
        this.hemiLight.groundColor.set('#42162e');
        this.hemiLight.intensity = 0.85;
      }
      this.moonLight.color.set('#d7e2ff');
      this.moonLight.intensity = 1.45;
      this.warmFrontLight.intensity = 1.25;
      if (this.bloomPass) {
        this.bloomPass.threshold = 1.04;
        this.bloomPass.strength = 0.56;
      }
    }

    this.proposalScene.setTheme(isLight);
    this.rainSystem.setTheme(isLight);
    this.universe.setTheme(isLight);
    this.fireworks.setTheme(isLight);
  }

  openExperience() {
    if (this.opened) return;
    this.opened = true;
    this.controls.enabled = true;
    this.controls.autoRotate = false;
    this.gallery.openGallery();
    this.proposalScene.triggerRingSparkle();
    this.proposalScene.triggerTeddyHug();
    this.petals.spawnHeartBurst(new THREE.Vector3(0, 0.3, 0.8), {
      count: 64,
      speed: 4.5,
      scale: 1.15,
      heartPattern: true,
    });
    this._flyToPreset('forever');
    this._incrementLove(1);
  }

  setMode(mode) {
    this.mode = mode;
    this.focusedPhotoIndex = -1;
    this.gallery.setFocused(-1);
    this.gallery.setMode(mode);
    this.universe.setMode(mode);
    this.petals.setMode(mode);
    this.fireworks.setAutoFire(mode === 'fireworks');
    this.controls.autoRotate = mode === 'sanctuary';

    this._syncModeVisibility();
    this._flyToPreset(mode);
    if (mode === 'forever') {
      this.proposalScene.triggerRingSparkle();
    } else {
      this.heroHeart.triggerSuperPulse(0.75);
    }
    if (this.callbacks.onPhotoFocus) {
      this.callbacks.onPhotoFocus(-1);
    }
  }

  focusPhoto(index) {
    if (index < 0 || index >= this.gallery.items.length) {
      this.clearPhotoFocus();
      return;
    }
    this.focusedPhotoIndex = index;
    this.gallery.setFocused(index);
    this.controls.autoRotate = false;

    const pose = this.gallery.getFocusCameraPose(index);
    if (pose) {
      this.flyTargetPos = pose.camPos;
      this.flyTargetLook = pose.lookAt;
      this.isFlying = true;
      this.petals.spawnHeartBurst(pose.framePos, {
        count: 26,
        speed: 2.3,
        scale: 0.85,
        heartPattern: true,
      });
    }
    this._incrementLove(1);
    if (this.callbacks.onPhotoFocus) {
      this.callbacks.onPhotoFocus(index);
    }
  }

  clearPhotoFocus() {
    this.focusedPhotoIndex = -1;
    this.gallery.setFocused(-1);
    this.controls.autoRotate = this.mode === 'sanctuary';
    this._flyToPreset(this.mode);
    if (this.callbacks.onPhotoFocus) {
      this.callbacks.onPhotoFocus(-1);
    }
  }

  sendLoveSurge(origin = new THREE.Vector3(0, 0.2, 0.8)) {
    if (this.mode === 'forever') {
      this.proposalScene.triggerRingSparkle();
      this.proposalScene.triggerTeddyHug();
    } else {
      this.heroHeart.triggerSuperPulse(1.3);
    }
    this.petals.spawnHeartBurst(origin, {
      count: 55,
      speed: 4.5,
      scale: 1.2,
      heartPattern: true,
    });
    this.fireworks.launchRocket(
      new THREE.Vector3((Math.random() - 0.5) * 6, 3.8, -5)
    );
    this._incrementLove(3);
  }

  resetView() {
    this.clearPhotoFocus();
  }

  _flyToPreset(mode) {
    const preset = CAMERA_PRESETS[mode] || CAMERA_PRESETS.forever;
    const isPortrait = window.innerWidth < window.innerHeight;
    const distScale = isPortrait ? 1.15 : 1.0;
    this.flyTargetPos = preset.pos.clone().multiplyScalar(distScale);
    this.flyTargetLook = preset.target.clone();
    this.isFlying = true;
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    if (this.isPaused) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    const beat =
      this.mode !== 'forever'
        ? this.heroHeart.update(dt, elapsed)
        : heartbeatWaveform((elapsed * (68 / 60)) % 1);
    if (this.mode === 'forever') {
      this.proposalScene.update(dt, elapsed, beat);
    }
    if (this.rainEnabled) {
      this.rainSystem.update(dt);
    }
    this.universe.update(dt, elapsed, beat);
    this.petals.update(dt, elapsed, beat);
    this.fireworks.update(dt);
    this.gallery.update(dt, elapsed, beat);

    if (!this.opened) {
      if (!this.isMobile) {
        const targetX = this.pointer.x * 0.42;
        const targetY = 0.62 + this.pointer.y * 0.22;
        this.camera.position.x += (targetX - this.camera.position.x) * 0.04;
        this.camera.position.y += (targetY - this.camera.position.y) * 0.04;
      }
      this.camera.lookAt(0.05, 0.45, -1.0);
    } else if (this.isFlying && this.flyTargetPos && this.flyTargetLook) {
      const k = 1 - Math.exp(-dt * 4.2);
      this.camera.position.lerp(this.flyTargetPos, k);
      this.controls.target.lerp(this.flyTargetLook, k);
      if (
        this.camera.position.distanceTo(this.flyTargetPos) < 0.04 &&
        this.controls.target.distanceTo(this.flyTargetLook) < 0.04
      ) {
        this.isFlying = false;
      }
    }

    if (this.opened) {
      this.controls.update();
    }

    if (this.composer && !this.isMobile) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
