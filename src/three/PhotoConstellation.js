import * as THREE from 'three';
import { createMiniHeartGeometry, sampleHeart2D } from './heartMath.js';

function sampleEqualArcHeartPoints(count, scale = 5.4) {
  const steps = 400;
  const pts = [];
  const cumLen = [0];
  let prev = sampleHeart2D(0, scale);
  pts.push(prev);

  for (let i = 1; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const p = sampleHeart2D(t, scale);
    const dx = p.x - prev.x;
    const dy = p.y - prev.y;
    cumLen.push(cumLen[i - 1] + Math.hypot(dx, dy));
    pts.push(p);
    prev = p;
  }

  const totalLen = cumLen[steps];
  const out = [];
  for (let k = 0; k < count; k++) {
    // Offset slightly from t=0 cleft so frames sit symmetrically on left/right lobes
    const targetLen = (((k + 0.5) / count) * totalLen) % totalLen;
    let lo = 0;
    let hi = steps;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumLen[mid] < targetLen) lo = mid + 1;
      else hi = mid;
    }
    const p = pts[lo];
    out.push({ x: p.x, y: p.y + 0.75 });
  }
  return out;
}

export class PhotoConstellation {
  constructor(photos, maxAnisotropy = 8, { isMobile = false } = {}) {
    this.isMobile = isMobile;
    this.group = new THREE.Group();
    this.photos = photos;
    this.mode = 'forever';
    this.hoveredIndex = -1;
    this.focusedIndex = -1;
    this.introProgress = 0; // 0 = gathered behind heart, 1 = bloomed out
    this.targetIntroProgress = 0;

    this.items = [];
    this.hitMeshes = [];
    this.heartHeartArc = sampleEqualArcHeartPoints(photos.length, 7.6);
    this._introOrigin = new THREE.Vector3(0, 0, -2.5);

    const loader = new THREE.TextureLoader();
    const charmGeom = createMiniHeartGeometry(0.115);
    const charmMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ff2e63'),
      emissive: new THREE.Color('#ff1744'),
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.35,
    });

    const baseHeight = 2.55;
    const defaultAspect = 0.76;

    photos.forEach((photo, index) => {
      const root = new THREE.Group();
      const card = new THREE.Group();
      root.add(card);

      const initialW = baseHeight * defaultAspect;

      // Rose-gold outer frame
      const frameMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#f4b6c2'),
        emissive: new THREE.Color('#ff3d77'),
        emissiveIntensity: 0.22,
        metalness: this.isMobile ? 0.35 : 0.78,
        roughness: 0.26,
      });
      const frameGeom = new THREE.BoxGeometry(
        initialW + 0.2,
        baseHeight + 0.26,
        0.045
      );
      const frameMesh = new THREE.Mesh(frameGeom, frameMat);
      frameMesh.position.z = -0.025;
      frameMesh.userData.photoIndex = index;
      card.add(frameMesh);
      this.hitMeshes.push(frameMesh);

      // Soft warm ivory backing
      const backMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#fff5f7'),
        roughness: 0.7,
        metalness: 0.05,
      });
      const backGeom = new THREE.PlaneGeometry(
        initialW + 0.11,
        baseHeight + 0.16
      );
      const backMesh = new THREE.Mesh(backGeom, backMat);
      backMesh.position.z = 0.001;
      card.add(backMesh);

      // Photo plane (fog-free & natural brightness so portraits stay crystal clear)
      const photoMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.98, 0.98, 0.98),
        toneMapped: false,
        fog: false,
      });
      const photoGeom = new THREE.PlaneGeometry(initialW, baseHeight);
      const photoMesh = new THREE.Mesh(photoGeom, photoMat);
      photoMesh.position.z = 0.006;
      photoMesh.userData.photoIndex = index;
      card.add(photoMesh);
      this.hitMeshes.push(photoMesh);

      // Mini 3D ruby heart charm on top-right corner
      const charmMesh = new THREE.Mesh(charmGeom, charmMat);
      charmMesh.position.set(initialW * 0.5 + 0.06, baseHeight * 0.5 + 0.08, 0.04);
      card.add(charmMesh);

      // Load photo texture and adjust aspect ratio once dimensions arrive
      loader.load(photo.src, (tex) => {
        const img = tex.image;
        if (img && img.naturalWidth && img.naturalHeight) {
          // Downscale 3D texture on mobile to reduce GPU memory & texture stalls
          if (this.isMobile) {
            const maxDim = 600;
            const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
            if (scale < 0.95) {
              const c = document.createElement('canvas');
              c.width = Math.round(img.naturalWidth * scale);
              c.height = Math.round(img.naturalHeight * scale);
              c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
              const mobileTex = new THREE.CanvasTexture(c);
              mobileTex.colorSpace = THREE.SRGBColorSpace;
              mobileTex.anisotropy = Math.min(2, maxAnisotropy);
              mobileTex.minFilter = THREE.LinearMipmapLinearFilter;
              tex.dispose();
              photoMat.map = mobileTex;
            } else {
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.anisotropy = Math.min(2, maxAnisotropy);
              photoMat.map = tex;
            }
          } else {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = maxAnisotropy;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            photoMat.map = tex;
          }
          photoMat.needsUpdate = true;

          const aspect = THREE.MathUtils.clamp(
            img.naturalWidth / img.naturalHeight,
            0.55,
            1.65
          );
          const w = baseHeight * aspect;
          photoMesh.geometry.dispose();
          photoMesh.geometry = new THREE.PlaneGeometry(w, baseHeight);

          backMesh.geometry.dispose();
          backMesh.geometry = new THREE.PlaneGeometry(w + 0.11, baseHeight + 0.16);

          frameMesh.geometry.dispose();
          frameMesh.geometry = new THREE.BoxGeometry(
            w + 0.2,
            baseHeight + 0.26,
            0.045
          );

          charmMesh.position.set(w * 0.5 + 0.06, baseHeight * 0.5 + 0.08, 0.04);
        }
      });

      this.group.add(root);
      this.items.push({
        index,
        root,
        card,
        frameMat,
        charmMesh,
        targetPos: new THREE.Vector3(),
        targetQuat: new THREE.Quaternion(),
        currentScale: 0.001,
        bobPhase: index * 0.63,
      });
    });

    this._tmpObj = new THREE.Object3D();
    this._lookTarget = new THREE.Vector3();
  }

  openGallery() {
    this.targetIntroProgress = 1;
  }

  setMode(mode) {
    this.mode = mode;
  }

  setHovered(index) {
    this.hoveredIndex = index;
  }

  setFocused(index) {
    this.focusedIndex = index;
  }

  hitTest(raycaster) {
    const hits = raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length > 0) {
      return hits[0].object.userData.photoIndex;
    }
    return -1;
  }

  getFocusCameraPose(index) {
    const item = this.items[index];
    if (!item) return null;

    item.root.updateMatrixWorld(true);
    const worldPos = new THREE.Vector3();
    item.root.getWorldPosition(worldPos);

    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(
      item.root.quaternion
    );
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(
      item.root.quaternion
    );

    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(
      item.root.quaternion
    );

    // On mobile portrait, shift photo above the bottom card; on desktop, shift right of left card
    const isNarrow = window.innerWidth < 768;
    const distance = isNarrow ? 4.35 : 4.55;
    const lateral = isNarrow ? 0 : -0.68;
    const verticalShift = isNarrow ? -0.62 : 0;

    const camPos = worldPos
      .clone()
      .addScaledVector(forward, distance)
      .addScaledVector(right, lateral)
      .addScaledVector(up, verticalShift);

    const lookAt = worldPos
      .clone()
      .addScaledVector(right, lateral * 0.55)
      .addScaledVector(up, verticalShift);
    return { camPos, lookAt, framePos: worldPos };
  }

  update(dt, elapsed, beat) {
    const kIntro = 1 - Math.exp(-dt * 2.2);
    this.introProgress += (this.targetIntroProgress - this.introProgress) * kIntro;

    const count = this.items.length;
    const posLerp = 1 - Math.exp(-dt * 3.8);
    const rotLerp = 1 - Math.exp(-dt * 4.2);

    const isPortrait = window.innerWidth < window.innerHeight;

    for (let i = 0; i < count; i++) {
      const item = this.items[i];
      const frac = i / count;
      const isFocused = this.focusedIndex === i;
      const isHovered = this.hoveredIndex === i;

      // Compute mode-specific target position
      if (this.mode === 'forever') {
        if (isPortrait) {
          // Portrait mobile: compact sky-halo orbiting cleanly above the neon heart
          const angle = frac * Math.PI * 2 + elapsed * 0.14;
          item.targetPos.set(
            Math.cos(angle) * 3.8,
            4.55 + Math.sin(angle * 2) * 0.42,
            Math.sin(angle) * 2.8 - 1.2
          );
          this._tmpObj.position.copy(item.targetPos);
          this._tmpObj.lookAt(0, 2.2, 11.2);
          item.targetQuat.copy(this._tmpObj.quaternion);
        } else {
          // Desktop: wide clear horseshoe gallery framing the balcony
          const t = (i / Math.max(1, count - 1) - 0.5) * Math.PI * 1.44;
          item.targetPos.set(
            Math.sin(t) * 7.65,
            1.45 + Math.cos(t * 0.85) * 3.15,
            -Math.cos(t) * 3.2 + 0.35
          );
          this._tmpObj.position.copy(item.targetPos);
          this._tmpObj.lookAt(0, 1.0, 9.8);
          item.targetQuat.copy(this._tmpObj.quaternion);
        }
      } else if (this.mode === 'sanctuary') {
        const angle = frac * Math.PI * 2 + elapsed * 0.085;
        const radius = 7.75;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const y = Math.sin(angle * 2.0 + elapsed * 0.5) * 1.05;
        item.targetPos.set(x, y, z);

        this._tmpObj.position.copy(item.targetPos);
        this._lookTarget.set(0, y * 0.3, 0);
        this._tmpObj.lookAt(
          item.targetPos.x * 2,
          item.targetPos.y,
          item.targetPos.z * 2
        );
        item.targetQuat.copy(this._tmpObj.quaternion);
      } else if (this.mode === 'galaxy') {
        const hp = this.heartHeartArc[i];
        const zWave = Math.sin(frac * Math.PI * 4 + elapsed * 0.7) * 0.75 - 1.0;
        item.targetPos.set(hp.x, hp.y, zWave);
        this._tmpObj.position.copy(item.targetPos);
        this._tmpObj.lookAt(hp.x * 0.2, hp.y * 0.2 + 0.6, 16);
        item.targetQuat.copy(this._tmpObj.quaternion);
      } else if (this.mode === 'rain') {
        const angle = frac * Math.PI * 2 * 1.5 + elapsed * 0.11;
        const radius = 6.7;
        const y = ((i / (count - 1)) - 0.5) * 7.2;
        item.targetPos.set(
          Math.cos(angle) * radius,
          y + Math.sin(elapsed * 0.8 + i) * 0.2,
          Math.sin(angle) * radius
        );
        this._tmpObj.position.copy(item.targetPos);
        this._tmpObj.lookAt(
          item.targetPos.x * 2,
          item.targetPos.y,
          item.targetPos.z * 2
        );
        item.targetQuat.copy(this._tmpObj.quaternion);
      } else {
        // 'fireworks': Grand Twilight Amphitheater Arc
        const spread = (frac - 0.5 + 0.5 / count) * Math.PI * 1.18;
        const radius = 8.6;
        item.targetPos.set(
          Math.sin(spread) * radius,
          -0.25 + Math.cos(spread * 2) * 0.55,
          -Math.cos(spread) * radius + 3.8
        );
        this._tmpObj.position.copy(item.targetPos);
        this._tmpObj.lookAt(0, 0.5, 10.5);
        item.targetQuat.copy(this._tmpObj.quaternion);
      }

      // Gently pull toward center when intro hasn't opened yet
      if (this.introProgress < 0.995) {
        item.targetPos.lerp(this._introOrigin, 1 - this.introProgress);
      }

      // Freeze subtle drift while viewing a focused photo so reading is effortless
      if (!isFocused) {
        item.root.position.lerp(item.targetPos, posLerp);
        item.root.quaternion.slerp(item.targetQuat, rotLerp);
      }

      // Bobbing & heartbeat micro-lift inside card wrapper
      const bob = Math.sin(elapsed * 1.35 + item.bobPhase) * 0.08;
      item.card.position.y = isFocused ? 0 : bob;
      item.card.position.z = isHovered || isFocused ? 0.28 : 0;

      // Scale based on intro + hover/focus (slightly sleeker on portrait overview)
      const mobileScale = isPortrait && !isFocused ? 0.78 : 1.0;
      const desiredScale =
        this.introProgress *
        mobileScale *
        (isFocused ? 1.18 : isHovered ? 1.12 : 1.0);
      item.currentScale += (desiredScale - item.currentScale) * 0.14;
      item.root.scale.setScalar(Math.max(0.001, item.currentScale));
      item.root.visible = this.introProgress > 0.02;

      // Rose-gold border glow on hover/focus + beat
      const targetGlow = isFocused
        ? 0.95
        : isHovered
          ? 0.72
          : 0.16 + beat * 0.18;
      item.frameMat.emissiveIntensity +=
        (targetGlow - item.frameMat.emissiveIntensity) * 0.15;

      // Mini corner heart charm spin & beat
      item.charmMesh.rotation.y = elapsed * 1.6 + i * 0.5;
      item.charmMesh.scale.setScalar(1 + beat * 0.24 + (isHovered ? 0.2 : 0));
    }
  }
}
