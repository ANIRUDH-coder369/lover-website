import * as THREE from 'three';
import {
  createHeartOutlineGeometry,
  createMiniHeartGeometry,
  createSculptedHeartGeometry,
  sampleHeart2D,
} from './heartMath.js';

function createPlushBumpTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + Math.floor(Math.random() * 65);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  return tex;
}

function createMarbleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(256, 256, 20, 256, 256, 320);
  grad.addColorStop(0, '#3a1a28');
  grad.addColorStop(0.55, '#25101c');
  grad.addColorStop(1, '#140812');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle marble veins
  ctx.strokeStyle = 'rgba(255, 195, 215, 0.08)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    let x = Math.random() * 512;
    let y = Math.random() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 140;
      y += (Math.random() - 0.5) * 140;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMoonTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(110, 100, 15, 128, 128, 130);
  grad.addColorStop(0, '#fffdf5');
  grad.addColorStop(0.65, '#f2e8f5');
  grad.addColorStop(1, '#c9bed9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(135, 120, 165, 0.22)';
  const craters = [
    [90, 95, 28],
    [150, 75, 22],
    [165, 145, 34],
    [82, 165, 18],
    [125, 125, 14],
    [195, 105, 16],
  ];
  for (const [cx, cy, r] of craters) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createScriptTexture({
  width = 512,
  height = 512,
  lines = [],
  drawHeart = true,
  font = 'italic 600 66px "Cormorant Garamond", Georgia, serif',
  color = '#fff4f8',
  glowColor = '#ff4d94',
  bgColor = null,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (bgColor) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(195, 125, 140, 0.35)';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, width - 28, height - 28);
  } else {
    ctx.clearRect(0, 0, width, height);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = font;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = bgColor ? 0 : 22;
  ctx.fillStyle = color;

  const startY =
    height * 0.5 - ((lines.length - 1) * 76) / 2 - (drawHeart ? 32 : 0);
  lines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, startY + idx * 76);
  });

  if (drawHeart) {
    const cx = width / 2;
    const cy = startY + lines.length * 76 + 18;
    const s = 1.65;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 16 * s);
    ctx.bezierCurveTo(
      cx - 24 * s,
      cy - 4 * s,
      cx - 18 * s,
      cy - 22 * s,
      cx,
      cy - 9 * s
    );
    ctx.bezierCurveTo(
      cx + 18 * s,
      cy - 22 * s,
      cx + 24 * s,
      cy - 4 * s,
      cx,
      cy + 16 * s
    );
    ctx.lineWidth = 5;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ProposalScene3D {
  constructor({ isMobile = false } = {}) {
    this.isMobile = isMobile;
    this.group = new THREE.Group();
    this.floorY = -1.65;
    this.flames = [];
    this.hangingOrbs = [];
    this.sparkGlints = [];
    this.teddyBounce = 0;
    this.ringCelebrate = 0;

    this.interactive = {
      teddyMeshes: [],
      ringMeshes: [],
      cardMeshes: [],
    };

    this._glowTex = this._createSoftGlowTexture();
    this._buildBalconyAndFloor();
    this._buildMoonAndCastleVista();
    this._buildCherryBlossomBranch();
    this._buildTeddyBear();
    this._buildRingBoxAndDiamond();
    this._buildProposalNeonHeart();
    this._buildLoveCardAndCandles();
    this._buildRosesAndPetals();
  }

  _createSoftGlowTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255, 225, 175, 0.95)');
    g.addColorStop(0.35, 'rgba(255, 165, 95, 0.45)');
    g.addColorStop(1, 'rgba(255, 120, 70, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  _buildBalconyAndFloor() {
    // Reflective wet marble terrace (lightweight StandardMaterial for fast mobile shading)
    const marbleTex = createMarbleTexture();
    this.floorMat = new THREE.MeshStandardMaterial({
      map: marbleTex,
      roughness: 0.2,
      metalness: 0.14,
    });
    const floorMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(8.8, 9.2, 0.35, this.isMobile ? 36 : 64),
      this.floorMat
    );
    floorMesh.position.set(0, this.floorY - 0.175, -0.3);
    this.group.add(floorMesh);

    // Classical Stone Balustrade along back curve/edge
    this.stoneMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#cfc0cf'),
      roughness: 0.65,
      metalness: 0.08,
    });
    const stoneMat = this.stoneMat;

    const railY = this.floorY + 1.05;
    const backZ = -4.2;

    // Top & bottom continuous rails
    const topRail = new THREE.Mesh(
      new THREE.BoxGeometry(15.2, 0.14, 0.38),
      stoneMat
    );
    topRail.position.set(0, railY, backZ);
    this.group.add(topRail);

    const botRail = new THREE.Mesh(
      new THREE.BoxGeometry(15.2, 0.2, 0.42),
      stoneMat
    );
    botRail.position.set(0, this.floorY + 0.1, backZ);
    this.group.add(botRail);

    // Lathe baluster profile
    const balPts = [
      new THREE.Vector2(0.0, 0),
      new THREE.Vector2(0.11, 0),
      new THREE.Vector2(0.11, 0.12),
      new THREE.Vector2(0.065, 0.25),
      new THREE.Vector2(0.115, 0.45),
      new THREE.Vector2(0.06, 0.72),
      new THREE.Vector2(0.105, 0.85),
      new THREE.Vector2(0.0, 0.85),
    ];
    const balGeom = new THREE.LatheGeometry(balPts, 16);
    for (let x = -6.8; x <= 6.8; x += 0.68) {
      if (Math.abs(x) > 5.8 && Math.abs(x) < 6.4) continue;
      const b = new THREE.Mesh(balGeom, stoneMat);
      b.position.set(x, this.floorY + 0.18, backZ);
      this.group.add(b);
    }

    // Left & right pillar posts + warm wrought-iron balcony lanterns
    [-6.2, 6.2].forEach((px) => {
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 1.5, 0.62),
        stoneMat
      );
      pillar.position.set(px, this.floorY + 0.75, backZ);
      this.group.add(pillar);

      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.045, 1.35, 10),
        new THREE.MeshStandardMaterial({ color: '#1d1522', metalness: 0.7 })
      );
      post.position.set(px, this.floorY + 2.15, backZ);
      this.group.add(post);

      const lanternGlow = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.11, 0.28, 8),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(2.2, 1.35, 0.75),
        })
      );
      lanternGlow.position.set(px, this.floorY + 2.95, backZ);
      this.group.add(lanternGlow);

      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(0.2, 0.16, 8),
        new THREE.MeshStandardMaterial({ color: '#1d1522', metalness: 0.7 })
      );
      cap.position.set(px, this.floorY + 3.16, backZ);
      this.group.add(cap);
    });
  }

  _buildMoonAndCastleVista() {
    // Full Moon / Soft Morning Sun upper right
    this.moonMat = new THREE.MeshBasicMaterial({
      map: createMoonTexture(),
      color: new THREE.Color(1.45, 1.38, 1.55),
    });
    const moon = new THREE.Mesh(new THREE.SphereGeometry(1.75, 32, 32), this.moonMat);
    moon.position.set(6.5, 4.9, -20);
    this.group.add(moon);

    // Moon/Sun atmospheric halo
    this.haloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#c8b6ff'),
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(new THREE.CircleGeometry(3.4, 36), this.haloMat);
    halo.position.set(6.5, 4.9, -20.5);
    this.group.add(halo);

    // Moonlit / sunlit sea-lake reflection plane behind terrace
    this.lakeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#13112b'),
      roughness: 0.22,
      metalness: 0.5,
    });
    const lake = new THREE.Mesh(new THREE.PlaneGeometry(60, 26), this.lakeMat);
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(0, -3.1, -17);
    this.group.add(lake);

    // Distant mountain cliff & Fairytale Castle on right horizon
    const castleGroup = new THREE.Group();
    castleGroup.position.set(6.4, -1.35, -16.5);

    this.cliffMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1b122b'),
      roughness: 0.9,
    });
    const cliff = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 3.8, 3.4, 12),
      this.cliffMat
    );
    cliff.position.y = -0.5;
    castleGroup.add(cliff);

    this.towerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#281a3d'),
      roughness: 0.75,
    });
    this.roofMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#3b2259'),
      roughness: 0.6,
    });
    const towerMat = this.towerMat;
    const roofMat = this.roofMat;
    const winMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.0, 1.4, 0.75),
    });

    const towers = [
      { x: 0, z: 0, r: 0.55, h: 3.1, roof: 1.35 },
      { x: -0.95, z: 0.2, r: 0.36, h: 2.3, roof: 1.0 },
      { x: 0.95, z: 0.15, r: 0.38, h: 2.45, roof: 1.05 },
      { x: -0.45, z: 0.45, r: 0.28, h: 1.8, roof: 0.8 },
      { x: 0.48, z: 0.45, r: 0.28, h: 1.9, roof: 0.85 },
    ];
    towers.forEach((t) => {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(t.r, t.r * 1.08, t.h, 12),
        towerMat
      );
      body.position.set(t.x, 1.1 + t.h * 0.5, t.z);
      castleGroup.add(body);

      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(t.r * 1.25, t.roof, 12),
        roofMat
      );
      spire.position.set(t.x, 1.1 + t.h + t.roof * 0.5, t.z);
      castleGroup.add(spire);

      // Tiny warm castle window
      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(0.11, 0.18),
        winMat
      );
      win.position.set(t.x, 1.1 + t.h * 0.68, t.z + t.r + 0.02);
      castleGroup.add(win);
    });

    // Shimmering waterfall ribbons down the cliff
    const wfMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#a8c7ff'),
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    [-0.55, 0.25, 0.95].forEach((wx, idx) => {
      const wf = new THREE.Mesh(
        new THREE.PlaneGeometry(0.28 + idx * 0.05, 2.5),
        wfMat
      );
      wf.position.set(wx, -0.55, 2.35);
      castleGroup.add(wf);
    });

    this.group.add(castleGroup);
  }

  _buildCherryBlossomBranch() {
    const branchGroup = new THREE.Group();
    this.group.add(branchGroup);

    // Sweeping gnarled tree limb from top-left
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-8.2, 4.9, -1.8),
      new THREE.Vector3(-5.2, 4.1, -1.4),
      new THREE.Vector3(-2.6, 3.9, -1.6),
      new THREE.Vector3(-0.3, 4.3, -2.0),
    ]);
    const barkMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#3a2024'),
      roughness: 0.9,
    });
    const mainBranch = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 36, 0.14, 10, false),
      barkMat
    );
    branchGroup.add(mainBranch);

    // Instanced cherry blossom clusters around branch
    const blossomGeom = new THREE.DodecahedronGeometry(0.13, 0);
    const blossomMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffb7d5'),
      emissive: new THREE.Color('#ff5c9c'),
      emissiveIntensity: 0.35,
      roughness: 0.65,
    });
    const blossomCount = this.isMobile ? 95 : 210;
    const blossoms = new THREE.InstancedMesh(
      blossomGeom,
      blossomMat,
      blossomCount
    );
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const pinks = ['#ffc2dc', '#ff94c2', '#ffd9ea', '#ff77b7'];

    for (let i = 0; i < blossomCount; i++) {
      const t = 0.08 + Math.random() * 0.92;
      const pt = curve.getPoint(t);
      dummy.position.set(
        pt.x + (Math.random() - 0.5) * 1.5,
        pt.y + (Math.random() - 0.35) * 0.95,
        pt.z + (Math.random() - 0.5) * 1.2
      );
      dummy.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      dummy.scale.setScalar(0.55 + Math.random() * 1.15);
      dummy.updateMatrix();
      blossoms.setMatrixAt(i, dummy.matrix);
      col.set(pinks[i % pinks.length]);
      blossoms.setColorAt(i, col);
    }
    blossoms.instanceColor.needsUpdate = true;
    branchGroup.add(blossoms);

    // 3 Hanging Fairy-Light Glass Orbs suspended from the branch
    const orbSpecs = [
      { anchor: new THREE.Vector3(-4.8, 4.05, -1.2), len: 1.05, r: 0.25 },
      { anchor: new THREE.Vector3(-3.0, 3.85, -1.3), len: 1.3, r: 0.21 },
      { anchor: new THREE.Vector3(-1.55, 4.05, -1.6), len: 0.95, r: 0.19 },
    ];

    const cordMat = new THREE.MeshBasicMaterial({ color: '#ffd9b3' });
    const glassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fff1e0'),
      roughness: 0.18,
      metalness: 0.12,
      transparent: true,
      opacity: 0.36,
    });
    const coreGlowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 1.45, 0.78),
    });

    orbSpecs.forEach((spec, idx) => {
      const pivot = new THREE.Group();
      pivot.position.copy(spec.anchor);

      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, spec.len, 6),
        cordMat
      );
      cord.position.y = -spec.len * 0.5;
      pivot.add(cord);

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(spec.r, 14, 14),
        glassMat
      );
      bulb.position.y = -spec.len;
      pivot.add(bulb);

      const filament = new THREE.Mesh(
        new THREE.SphereGeometry(spec.r * 0.42, 10, 10),
        coreGlowMat
      );
      filament.position.y = -spec.len;
      pivot.add(filament);

      const orbGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this._glowTex,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      orbGlow.position.y = -spec.len;
      orbGlow.scale.setScalar(spec.r * 5.2);
      pivot.add(orbGlow);

      branchGroup.add(pivot);
      this.hangingOrbs.push({ pivot, phase: idx * 1.4 });
    });
  }

  _buildTeddyBear() {
    this.teddyGroup = new THREE.Group();
    this.teddyGroup.position.set(-2.3, this.floorY + 0.56, 0.55);
    this.teddyGroup.rotation.y = 0.28;
    this.group.add(this.teddyGroup);

    const furMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#edd6c0'),
      bumpMap: this.isMobile ? null : createPlushBumpTexture(),
      bumpScale: 0.025,
      roughness: 0.88,
      metalness: 0.0,
    });
    const muzzleMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f7e7d7'),
      roughness: 0.84,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1d0f0d'),
      roughness: 0.12,
      metalness: 0.2,
    });
    const pinkPadMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e899a6'),
      roughness: 0.8,
    });
    const pawHeartMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#6b2a2b'),
      roughness: 0.75,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#a8082a'),
      roughness: 0.35,
      metalness: 0.15,
    });

    const addPart = (geom, mat, pos, rot, scale) => {
      const m = new THREE.Mesh(geom, mat);
      if (pos) m.position.set(pos[0], pos[1], pos[2]);
      if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
      if (scale) m.scale.set(scale[0], scale[1], scale[2]);
      this.teddyGroup.add(m);
      this.interactive.teddyMeshes.push(m);
      return m;
    };

    // Chubby torso
    addPart(
      new THREE.SphereGeometry(0.68, 28, 24),
      furMat,
      [0, 0.05, 0],
      null,
      [1.04, 1.12, 0.94]
    );

    // Round head slightly tilted lovingly
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.02, 0.06);
    headPivot.rotation.set(0.05, 0.04, -0.06);
    this.teddyGroup.add(headPivot);

    const addHeadPart = (geom, mat, pos, rot, scale) => {
      const m = new THREE.Mesh(geom, mat);
      if (pos) m.position.set(pos[0], pos[1], pos[2]);
      if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
      if (scale) m.scale.set(scale[0], scale[1], scale[2]);
      headPivot.add(m);
      this.interactive.teddyMeshes.push(m);
      return m;
    };

    addHeadPart(
      new THREE.SphereGeometry(0.56, 28, 24),
      furMat,
      [0, 0, 0],
      null,
      [1.06, 0.98, 0.96]
    );

    // Ears
    [-0.44, 0.44].forEach((ex) => {
      addHeadPart(
        new THREE.SphereGeometry(0.21, 18, 18),
        furMat,
        [ex, 0.43, -0.04],
        null,
        [1, 1, 0.65]
      );
      addHeadPart(
        new THREE.SphereGeometry(0.12, 14, 14),
        pinkPadMat,
        [ex, 0.43, 0.05],
        null,
        [1, 1, 0.5]
      );
    });

    // Snout, nose & glossy eyes
    addHeadPart(
      new THREE.SphereGeometry(0.24, 20, 18),
      muzzleMat,
      [0, -0.1, 0.43],
      null,
      [1.15, 0.88, 0.85]
    );
    addHeadPart(
      new THREE.SphereGeometry(0.075, 16, 14),
      darkMat,
      [0, -0.02, 0.62],
      null,
      [1.25, 0.85, 0.9]
    );

    const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    [-0.2, 0.2].forEach((ex) => {
      addHeadPart(
        new THREE.SphereGeometry(0.068, 16, 16),
        darkMat,
        [ex, 0.1, 0.49]
      );
      addHeadPart(
        new THREE.SphereGeometry(0.02, 10, 10),
        glintMat,
        [ex + 0.02, 0.125, 0.55]
      );
    });

    // Red bow tie
    addPart(new THREE.SphereGeometry(0.07, 14, 14), ribbonMat, [0, 0.54, 0.48]);
    addPart(
      new THREE.ConeGeometry(0.11, 0.22, 12),
      ribbonMat,
      [-0.14, 0.54, 0.46],
      [0, 0, -Math.PI / 2]
    );
    addPart(
      new THREE.ConeGeometry(0.11, 0.22, 12),
      ribbonMat,
      [0.14, 0.54, 0.46],
      [0, 0, Math.PI / 2]
    );

    // Seated legs with heart paw pads
    const pawHeartGeom = createSculptedHeartGeometry({
      scale: 0.16,
      segU: 16,
      segT: 36,
      depthRatio: 0.22,
    });
    [-0.48, 0.48].forEach((lx) => {
      const sign = Math.sign(lx);
      addPart(
        new THREE.CapsuleGeometry(0.22, 0.38, 12, 18),
        furMat,
        [lx, -0.34, 0.42],
        [Math.PI / 2.2, sign * -0.2, 0]
      );
      // Sole pad + heart print
      addPart(
        new THREE.SphereGeometry(0.22, 18, 16),
        muzzleMat,
        [lx * 1.12, -0.35, 0.72],
        null,
        [0.95, 1.15, 0.45]
      );
      addPart(
        pawHeartGeom,
        pawHeartMat,
        [lx * 1.12, -0.36, 0.81],
        [0, sign * 0.15, 0]
      );
    });

    // Fluffy arms hugging the "I Love You" Heart Pillow
    [-0.56, 0.56].forEach((ax) => {
      const sign = Math.sign(ax);
      addPart(
        new THREE.CapsuleGeometry(0.17, 0.36, 12, 16),
        furMat,
        [ax, 0.14, 0.38],
        [0.85, 0, sign * 0.58]
      );
    });

    // Plush Glowing Red Heart Cushion ("I Love You ♥")
    const plushHeartGeom = createSculptedHeartGeometry({
      scale: 0.52,
      segU: this.isMobile ? 18 : 28,
      segT: this.isMobile ? 42 : 64,
      depthRatio: 0.46,
    });
    const plushHeartMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c80b37'),
      emissive: new THREE.Color('#ff1744'),
      emissiveIntensity: 0.55,
      roughness: 0.55,
    });
    this.teddyHeart = addPart(plushHeartGeom, plushHeartMat, [0, 0.04, 0.58]);

    // Crisp "I Love You ♥" glowing calligraphy decal on the pillow
    const iLoveTex = createScriptTexture({
      width: 512,
      height: 384,
      lines: ['I Love You'],
      drawHeart: true,
      font: 'italic 600 76px "Cormorant Garamond", Georgia, serif',
      color: '#fff5f8',
      glowColor: '#ff709d',
    });
    this.iLoveBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.54),
      new THREE.MeshBasicMaterial({
        map: iLoveTex,
        transparent: true,
        depthWrite: false,
      })
    );
    this.iLoveBadge.position.set(0, 0.08, 0.88);
    this.teddyGroup.add(this.iLoveBadge);
    this.interactive.teddyMeshes.push(this.iLoveBadge);
  }

  _buildRingBoxAndDiamond() {
    this.ringStage = new THREE.Group();
    this.ringStage.position.set(0.0, this.floorY, 0.92);
    this.group.add(this.ringStage);

    const goldMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffd089'),
      emissive: new THREE.Color('#7a4d1a'),
      emissiveIntensity: this.isMobile ? 0.28 : 0.05,
      metalness: this.isMobile ? 0.42 : 0.88,
      roughness: 0.22,
    });
    const velvetMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#6b061d'),
      roughness: 0.85,
      metalness: 0.04,
    });
    const innerVelvetMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#8f0b2b'),
      roughness: 0.88,
    });

    const addRingPart = (geom, mat, pos, rot, parent = this.ringStage) => {
      const m = new THREE.Mesh(geom, mat);
      if (pos) m.position.set(pos[0], pos[1], pos[2]);
      if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
      parent.add(m);
      this.interactive.ringMeshes.push(m);
      return m;
    };

    // Gold circular pedestal base
    addRingPart(
      new THREE.CylinderGeometry(1.18, 1.24, 0.14, 48),
      goldMat,
      [0, 0.07, 0]
    );
    addRingPart(
      new THREE.TorusGeometry(1.18, 0.022, 12, 64),
      goldMat,
      [0, 0.14, 0],
      [Math.PI / 2, 0, 0]
    );

    // Velvet box lower body
    addRingPart(
      new THREE.BoxGeometry(1.18, 0.44, 1.06),
      velvetMat,
      [0, 0.36, 0]
    );
    // Velvet inner ring pillow
    addRingPart(
      new THREE.BoxGeometry(1.02, 0.14, 0.9),
      innerVelvetMat,
      [0, 0.56, 0]
    );
    // Gold trim + tiny front 3D heart clasp
    addRingPart(
      new THREE.BoxGeometry(1.2, 0.03, 1.08),
      goldMat,
      [0, 0.57, 0]
    );
    const claspGeom = createMiniHeartGeometry(0.085);
    addRingPart(claspGeom, goldMat, [0, 0.38, 0.55]);

    // Hinged open box lid
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.59, -0.52);
    lidPivot.rotation.x = -1.78;
    this.ringStage.add(lidPivot);
    addRingPart(
      new THREE.BoxGeometry(1.18, 0.24, 1.06),
      velvetMat,
      [0, 0.12, 0.52],
      null,
      lidPivot
    );
    addRingPart(
      new THREE.BoxGeometry(1.04, 0.06, 0.92),
      innerVelvetMat,
      [0, 0.01, 0.52],
      null,
      lidPivot
    );

    // Diamond Ring Assembly
    this.diamondRingGroup = new THREE.Group();
    this.diamondRingGroup.position.set(0, 0.85, 0.02);
    this.ringStage.add(this.diamondRingGroup);

    const band = addRingPart(
      new THREE.TorusGeometry(0.24, 0.032, 16, 48),
      goldMat,
      [0, 0, 0],
      null,
      this.diamondRingGroup
    );
    band.rotation.y = 0.08;

    // 4 delicate prongs + sparkling cut diamond
    const prongPositions = [
      [-0.06, 0.28, 0.05],
      [0.06, 0.28, 0.05],
      [-0.06, 0.28, -0.05],
      [0.06, 0.28, -0.05],
    ];
    prongPositions.forEach((p) => {
      addRingPart(
        new THREE.CylinderGeometry(0.012, 0.016, 0.14, 8),
        goldMat,
        p,
        null,
        this.diamondRingGroup
      );
    });

    const diamondMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#eef7ff'),
      emissive: new THREE.Color('#bfe0ff'),
      emissiveIntensity: 0.8,
      roughness: 0.05,
      metalness: 0.35,
      flatShading: true,
    });
    this.diamondGem = addRingPart(
      new THREE.OctahedronGeometry(0.14, 1),
      diamondMat,
      [0, 0.36, 0],
      null,
      this.diamondRingGroup
    );
    this.diamondGem.scale.set(1.15, 0.92, 1.15);

    // Bright star-glint sprite above the diamond
    const glintTex = createScriptTexture({
      width: 128,
      height: 128,
      lines: ['✦'],
      drawHeart: false,
      font: '700 84px sans-serif',
      color: '#ffffff',
      glowColor: '#b8e1ff',
    });
    this.diamondGlint = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glintTex,
        color: new THREE.Color(2.4, 2.4, 2.8),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.diamondGlint.position.set(0, 0.44, 0.08);
    this.diamondGlint.scale.setScalar(0.55);
    this.diamondRingGroup.add(this.diamondGlint);

    // Warm spotlight illuminating the ring & velvet box
    this.ringLight = new THREE.PointLight('#ffdca8', 2.8, 5, 1.5);
    this.ringLight.position.set(0, 1.65, 0.85);
    this.ringStage.add(this.ringLight);
  }

  _buildProposalNeonHeart() {
    this.proposalHeartGroup = new THREE.Group();
    this.proposalHeartGroup.position.set(0.65, 2.25, -2.2);
    this.group.add(this.proposalHeartGroup);

    // Twin HDR glowing heart contours
    this.outerContourMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 0.55, 1.15),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerContour = new THREE.Mesh(
      createHeartOutlineGeometry(2.2, 150),
      this.outerContourMat
    );
    this.proposalHeartGroup.add(outerContour);

    this.innerContourMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.5, 1.7, 2.1),
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerContour = new THREE.Mesh(
      createHeartOutlineGeometry(2.06, 150),
      this.innerContourMat
    );
    this.proposalHeartGroup.add(innerContour);

    // Sparkler shimmer particles tracing the neon heart
    const sparkCount = this.isMobile ? 95 : 220;
    const sparkPos = new Float32Array(sparkCount * 3);
    for (let i = 0; i < sparkCount; i++) {
      const t = (i / sparkCount) * Math.PI * 2;
      const hp = sampleHeart2D(t, 2.2);
      sparkPos[i * 3] = hp.x + (Math.random() - 0.5) * 0.25;
      sparkPos[i * 3 + 1] = hp.y + 0.3 + (Math.random() - 0.5) * 0.25;
      sparkPos[i * 3 + 2] = (Math.random() - 0.5) * 0.22;
      this.sparkGlints.push({
        baseT: t,
        radialOffset: (Math.random() - 0.5) * 0.28,
        speed: 0.14 + Math.random() * 0.18,
      });
    }
    this.sparkGeom = new THREE.BufferGeometry();
    this.sparkGeom.setAttribute(
      'position',
      new THREE.BufferAttribute(sparkPos, 3)
    );
    this.sparkPtsMat = new THREE.PointsMaterial({
      color: new THREE.Color(2.4, 1.35, 1.85),
      size: 0.085,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sparkPts = new THREE.Points(this.sparkGeom, this.sparkPtsMat);
    this.proposalHeartGroup.add(sparkPts);

    // Calligraphic "Will You Be Mine Forever? ♥" (dark & light textures for crisp contrast)
    this.proposalDarkTex = createScriptTexture({
      width: 1024,
      height: 768,
      lines: ['Will You Be', 'Mine Forever?'],
      drawHeart: true,
      font: 'italic 600 96px "Cormorant Garamond", Georgia, serif',
      color: '#fff6fa',
      glowColor: '#ff529d',
    });
    this.proposalLightTex = createScriptTexture({
      width: 1024,
      height: 768,
      lines: ['Will You Be', 'Mine Forever?'],
      drawHeart: true,
      font: 'italic 700 96px "Cormorant Garamond", Georgia, serif',
      color: '#9e0b3a',
      glowColor: '#ffffff',
    });
    this.proposalTextMat = new THREE.MeshBasicMaterial({
      map: this.proposalDarkTex,
      transparent: true,
      depthWrite: false,
    });
    const textPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.45, 2.58),
      this.proposalTextMat
    );
    textPlane.position.set(0, 0.25, 0.08);
    this.proposalHeartGroup.add(textPlane);
  }

  _buildLoveCardAndCandles() {
    // Folded "From my heart... To you... ♥" card on right foreground
    const cardGroup = new THREE.Group();
    cardGroup.position.set(2.1, this.floorY, 1.25);
    cardGroup.rotation.y = -0.36;
    this.group.add(cardGroup);

    const cardTex = createScriptTexture({
      width: 512,
      height: 360,
      lines: ['From my heart...', 'To you...'],
      drawHeart: true,
      font: 'italic 600 54px "Cormorant Garamond", Georgia, serif',
      color: '#2c0b16',
      glowColor: '#2c0b16',
      bgColor: '#f7e4df',
    });
    const cardFront = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 0.82),
      new THREE.MeshStandardMaterial({
        map: cardTex,
        roughness: 0.6,
        side: THREE.DoubleSide,
      })
    );
    cardFront.position.set(0, 0.39, 0.14);
    cardFront.rotation.x = -0.34;
    cardGroup.add(cardFront);
    this.interactive.cardMeshes.push(cardFront);

    const cardBack = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 0.82),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ecd2cc'),
        roughness: 0.7,
        side: THREE.DoubleSide,
      })
    );
    cardBack.position.set(0, 0.39, -0.14);
    cardBack.rotation.x = 0.34;
    cardGroup.add(cardBack);
    this.interactive.cardMeshes.push(cardBack);

    // 5 Hurricane Glass Candles
    const candlePositions = [
      [-3.55, 0.95],
      [-1.08, 1.35],
      [1.22, 1.45],
      [2.95, 0.95],
      [-2.95, -0.95],
    ];
    const glassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fff5eb'),
      transparent: true,
      opacity: 0.28,
      roughness: 0.14,
    });
    const waxMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fff1e6'),
      emissive: new THREE.Color('#ffaa5e'),
      emissiveIntensity: 0.28,
      roughness: 0.75,
    });
    const flameMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.6, 1.6, 0.6),
    });

    candlePositions.forEach(([cx, cz], idx) => {
      const cGroup = new THREE.Group();
      cGroup.position.set(cx, this.floorY, cz);

      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.17, 0.44, 14, 1, true),
        glassMat
      );
      glass.position.y = 0.22;
      cGroup.add(glass);

      const wax = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.13, 0.26, 12),
        waxMat
      );
      wax.position.y = 0.13;
      cGroup.add(wax);

      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.036, 0.11, 8),
        flameMat
      );
      flame.position.y = 0.31;
      cGroup.add(flame);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this._glowTex,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.position.y = 0.34;
      halo.scale.setScalar(0.85);
      cGroup.add(halo);

      if (!this.isMobile && idx === 1) {
        const light = new THREE.PointLight('#ff9e44', 1.6, 4.8, 1.8);
        light.position.y = 0.38;
        cGroup.add(light);
        this.flames.push({ flame, halo, light, phase: idx * 1.9 });
      } else {
        this.flames.push({ flame, halo, light: null, phase: idx * 1.9 });
      }
      this.group.add(cGroup);
    });
  }

  _buildRosesAndPetals() {
    const roseMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#b80c32'),
      emissive: new THREE.Color('#3b020f'),
      roughness: 0.55,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1a4a24'),
      roughness: 0.7,
    });

    // Rose clusters near foreground corners & beside ring box
    const bouquetCoords = [
      [-3.5, 1.8, 1.0],
      [-2.8, 2.1, 0.9],
      [1.35, -0.45, 0.9],
      [3.9, 1.5, 1.1],
      [-4.6, -2.5, 1.2],
      [4.5, -2.6, 1.2],
    ];

    bouquetCoords.forEach(([bx, bz, scale]) => {
      const bGroup = new THREE.Group();
      bGroup.position.set(bx, this.floorY + 0.08, bz);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const r = i === 0 ? 0 : 0.22 * scale;
        const rose = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.14 * scale, 1),
          roseMat
        );
        rose.position.set(
          Math.cos(a) * r,
          (i === 0 ? 0.16 : 0.07) * scale,
          Math.sin(a) * r
        );
        bGroup.add(rose);

        const leaf = new THREE.Mesh(
          new THREE.SphereGeometry(0.12 * scale, 8, 6),
          leafMat
        );
        leaf.scale.set(1.4, 0.25, 0.7);
        leaf.position.set(Math.cos(a) * (r + 0.14), 0.02, Math.sin(a) * (r + 0.14));
        leaf.rotation.y = -a;
        bGroup.add(leaf);
      }
      this.group.add(bGroup);
    });

    // Scattered rose petals across the wet marble balcony
    const petalGeom = new THREE.CircleGeometry(0.08, 8);
    petalGeom.rotateX(-Math.PI / 2);
    const petalMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c9123a'),
      roughness: 0.45,
      side: THREE.DoubleSide,
    });
    const petalCount = 65;
    const floorPetals = new THREE.InstancedMesh(petalGeom, petalMat, petalCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < petalCount; i++) {
      dummy.position.set(
        (Math.random() - 0.5) * 9.5,
        this.floorY + 0.012,
        (Math.random() - 0.5) * 6.5 + 0.3
      );
      dummy.rotation.y = Math.random() * Math.PI * 2;
      dummy.scale.set(0.7 + Math.random() * 0.9, 1, 0.5 + Math.random() * 0.6);
      dummy.updateMatrix();
      floorPetals.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(floorPetals);
  }

  setTheme(isLight) {
    if (isLight) {
      this.floorMat.color.set('#ffe4ee');
      this.stoneMat.color.set('#fff2f6');
      this.moonMat.color.setRGB(1.3, 1.18, 0.96);
      this.haloMat.color.set('#ffd9b3');
      this.haloMat.opacity = 0.36;
      this.lakeMat.color.set('#d4b2d8');
      this.cliffMat.color.set('#7a5980');
      this.towerMat.color.set('#966d9e');
      this.roofMat.color.set('#ba6b96');

      this.outerContourMat.color.set('#d90b42');
      this.outerContourMat.blending = THREE.NormalBlending;
      this.innerContourMat.color.set('#ff4d88');
      this.innerContourMat.blending = THREE.NormalBlending;
      this.sparkPtsMat.color.set('#e0115f');
      this.sparkPtsMat.blending = THREE.NormalBlending;
      this.proposalTextMat.map = this.proposalLightTex;
    } else {
      this.floorMat.color.set('#ffffff');
      this.stoneMat.color.set('#cfc0cf');
      this.moonMat.color.setRGB(1.45, 1.38, 1.55);
      this.haloMat.color.set('#c8b6ff');
      this.haloMat.opacity = 0.16;
      this.lakeMat.color.set('#13112b');
      this.cliffMat.color.set('#1b122b');
      this.towerMat.color.set('#281a3d');
      this.roofMat.color.set('#3b2259');

      this.outerContourMat.color.setRGB(2.2, 0.55, 1.15);
      this.outerContourMat.blending = THREE.AdditiveBlending;
      this.innerContourMat.color.setRGB(2.5, 1.7, 2.1);
      this.innerContourMat.blending = THREE.AdditiveBlending;
      this.sparkPtsMat.color.setRGB(2.4, 1.35, 1.85);
      this.sparkPtsMat.blending = THREE.AdditiveBlending;
      this.proposalTextMat.map = this.proposalDarkTex;
    }
    this.outerContourMat.needsUpdate = true;
    this.innerContourMat.needsUpdate = true;
    this.sparkPtsMat.needsUpdate = true;
    this.proposalTextMat.needsUpdate = true;
  }

  triggerTeddyHug() {
    this.teddyBounce = 1.0;
  }

  triggerRingSparkle() {
    this.ringCelebrate = 1.0;
  }

  hitTest(raycaster) {
    const ringHits = raycaster.intersectObjects(this.interactive.ringMeshes, false);
    if (ringHits.length > 0) return { type: 'ring', point: ringHits[0].point };

    const cardHits = raycaster.intersectObjects(this.interactive.cardMeshes, false);
    if (cardHits.length > 0) return { type: 'card', point: cardHits[0].point };

    const teddyHits = raycaster.intersectObjects(this.interactive.teddyMeshes, false);
    if (teddyHits.length > 0) return { type: 'teddy', point: teddyHits[0].point };

    return null;
  }

  update(dt, elapsed, beat) {
    // Hanging cherry-blossom lanterns gentle breeze sway
    this.hangingOrbs.forEach((o) => {
      o.pivot.rotation.z = Math.sin(elapsed * 1.15 + o.phase) * 0.055;
      o.pivot.rotation.x = Math.cos(elapsed * 0.9 + o.phase) * 0.035;
    });

    // Flickering candle flames
    this.flames.forEach((f) => {
      const flicker =
        1 +
        Math.sin(elapsed * 11 + f.phase) * 0.14 +
        Math.cos(elapsed * 17 + f.phase) * 0.08;
      f.flame.scale.set(1, flicker, 1);
      if (f.light) f.light.intensity = 1.45 + flicker * 0.35;
    });

    // Teddy Bear gentle breathing + hug bounce + "I Love You" heart pulse
    this.teddyBounce = Math.max(0, this.teddyBounce - dt * 1.8);
    const bounceOffset = Math.abs(Math.sin(this.teddyBounce * Math.PI * 2)) * 0.16 * this.teddyBounce;
    this.teddyGroup.position.y = this.floorY + 0.56 + bounceOffset;
    this.teddyGroup.rotation.z = Math.sin(elapsed * 1.4) * 0.025;
    const heartScale = 1 + beat * 0.09 + this.teddyBounce * 0.08;
    this.teddyHeart.scale.setScalar(heartScale);
    this.iLoveBadge.scale.setScalar(heartScale);

    // Diamond ring graceful shimmer & celebration spin
    this.ringCelebrate = Math.max(0, this.ringCelebrate - dt * 0.9);
    this.diamondRingGroup.position.y =
      0.85 + Math.sin(elapsed * 1.6) * 0.025 + this.ringCelebrate * 0.14;
    this.diamondRingGroup.rotation.y =
      Math.sin(elapsed * 0.6) * 0.25 + this.ringCelebrate * Math.PI * 2;
    this.diamondGlint.scale.setScalar(0.45 + beat * 0.25 + this.ringCelebrate * 0.5);
    this.diamondGlint.material.rotation = elapsed * 0.7;

    // Proposal Neon Heart gentle float & sparkler glitter
    this.proposalHeartGroup.position.y = 2.25 + Math.sin(elapsed * 1.1) * 0.08;
    this.proposalHeartGroup.scale.setScalar(1 + beat * 0.028);

    const sparkArr = this.sparkGeom.attributes.position.array;
    for (let i = 0; i < this.sparkGlints.length; i++) {
      const s = this.sparkGlints[i];
      const t = s.baseT + elapsed * s.speed;
      const hp = sampleHeart2D(t, 2.2 + s.radialOffset * 0.25);
      sparkArr[i * 3] = hp.x;
      sparkArr[i * 3 + 1] = hp.y + 0.31;
    }
    this.sparkGeom.attributes.position.needsUpdate = true;
  }
}
