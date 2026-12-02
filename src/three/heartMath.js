import * as THREE from 'three';

/**
 * Classic parametric 2D heart point normalized around roughly [-1, 1] width,
 * keeping origin (0, 0) inside the interior so radial inflation stays star-convex.
 * @param {number} t Angle in [0, 2 * Math.PI]
 * @param {number} scale Uniform multiplier
 * @returns {{ x: number, y: number }}
 */
export function sampleHeart2D(t, scale = 1) {
  const sinT = Math.sin(t);
  const x = (16 * sinT * sinT * sinT) / 16;
  const y =
    (13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t)) /
    16;
  return { x: x * scale, y: y * scale };
}

/**
 * Sample a point inside or on a volumetric 3D heart cloud.
 * @param {number} scale
 * @param {number} shellBias 0 = uniform volume, 1 = tight surface shell
 */
export function sampleHeartVolume3D(scale = 1, shellBias = 0.25) {
  const t = Math.random() * Math.PI * 2;
  const p = sampleHeart2D(t, 1);
  // Bias radius outward for clearer heart silhouette readability
  const u = Math.random();
  const r = shellBias > 0 ? Math.pow(u, 1 / (1 + shellBias * 3)) : Math.cbrt(u);
  const thickness = Math.sqrt(Math.max(0.02, 1 - r * r * 0.78)) * 0.42;
  const zSign = Math.random() < 0.5 ? -1 : 1;
  const z = zSign * Math.pow(Math.random(), 0.7) * thickness;

  return new THREE.Vector3(
    p.x * r * scale,
    (p.y * r + 0.14) * scale,
    z * scale
  );
}

/**
 * Create a smooth, welded volumetric 3D sculpted heart BufferGeometry.
 * Uses radial meridian mapping from front apex -> heart rim -> back apex
 * so vertices and normals stay silky smooth with zero bevel self-intersections.
 */
export function createSculptedHeartGeometry({
  scale = 1,
  segU = 44,
  segT = 112,
  depthRatio = 0.52,
} = {}) {
  const positions = [];
  const uvs = [];
  const indices = [];

  // Front apex vertex (index 0) and back apex vertex (index 1)
  const apexZ = depthRatio * scale;
  const yCenterOffset = 0.14 * scale;

  positions.push(0, yCenterOffset, apexZ);
  uvs.push(0.5, 0.5);

  positions.push(0, yCenterOffset, -apexZ);
  uvs.push(0.5, 0.5);

  // Intermediate rings for u in (0, PI)
  const ringCount = segU - 1;
  for (let iu = 1; iu <= ringCount; iu++) {
    const u = (iu / segU) * Math.PI;
    const r = Math.sin(u);
    const zBase = Math.cos(u) * apexZ;

    for (let it = 0; it < segT; it++) {
      const t = (it / segT) * Math.PI * 2;
      const hp = sampleHeart2D(t, 1);
      // Subtly taper depth toward bottom tip while preserving exact pole symmetry at r = 0
      const tipTaper = 1.0 - 0.18 * r * Math.max(0, -hp.y);
      const x = r * hp.x * scale;
      const y = r * hp.y * scale + yCenterOffset;
      const z = zBase * tipTaper;

      positions.push(x, y, z);
      uvs.push(0.5 + hp.x * r * 0.45, 0.5 + hp.y * r * 0.45);
    }
  }

  const ringStart = (ringIdx) => 2 + ringIdx * segT;

  // Front apex fan (counter-clockwise outward normal)
  const firstRing = ringStart(0);
  for (let it = 0; it < segT; it++) {
    const nextIt = (it + 1) % segT;
    // Note: sampleHeart2D winds clockwise as t increases from 0 -> 2*PI
    // (t=0 top -> t=PI/2 right -> t=PI bottom -> t=3PI/2 left),
    // so (0, firstRing + nextIt, firstRing + it) faces +Z outward!
    indices.push(0, firstRing + nextIt, firstRing + it);
  }

  // Middle quads between rings
  for (let iu = 0; iu < ringCount - 1; iu++) {
    const rowA = ringStart(iu);
    const rowB = ringStart(iu + 1);
    for (let it = 0; it < segT; it++) {
      const nextIt = (it + 1) % segT;
      const a = rowA + it;
      const b = rowA + nextIt;
      const c = rowB + it;
      const d = rowB + nextIt;

      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  // Back apex fan
  const lastRing = ringStart(ringCount - 1);
  for (let it = 0; it < segT; it++) {
    const nextIt = (it + 1) % segT;
    indices.push(1, lastRing + it, lastRing + nextIt);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Create a lightweight extruded mini-heart geometry for instanced petals & bursts.
 */
export function createMiniHeartGeometry(scale = 0.08) {
  return createSculptedHeartGeometry({
    scale,
    segU: 14,
    segT: 32,
    depthRatio: 0.44,
  });
}

/**
 * Create a continuous 3D heart-contour ribbon / line loop geometry for shockwaves & rings.
 */
export function createHeartOutlineGeometry(scale = 1, segments = 140) {
  const points = [];
  for (let i = 0; i < segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    const p = sampleHeart2D(t, scale);
    points.push(new THREE.Vector3(p.x, p.y + 0.14 * scale, 0));
  }
  const curve = new THREE.CatmullRomCurve3(points, true);
  return new THREE.TubeGeometry(curve, segments, 0.018 * scale, 8, true);
}

/**
 * Cardiac lub-dub heartbeat waveform returning [0..1] intensity at phase in [0..1).
 */
export function heartbeatWaveform(phase) {
  // Primary systole pulse around 0.12, secondary dicrotic pulse around 0.30
  const p1 = Math.exp(-Math.pow((phase - 0.12) / 0.055, 2));
  const p2 = 0.62 * Math.exp(-Math.pow((phase - 0.31) / 0.068, 2));
  return Math.min(1, p1 + p2);
}
