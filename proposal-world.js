import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { HeroHeart } from './src/three/HeroHeart.js';
import { HeartPetalsAndBursts } from './src/three/HeartPetalsAndBursts.js';
import { HeartFireworks } from './src/three/HeartFireworks.js';
import { PhotoConstellation } from './src/three/PhotoConstellation.js';

const CAMERA_POSES = [
  [[0, 0.6, 11.8], [0, 1.05, -1.5]],
  [[0, 2.7, 9.8], [0, 1.15, -4.7]],
  [[0, 1.55, 13.8], [0, 1.65, -1.4]],
  [[0, 2.1, 9.0], [0, 1.2, -1.3]],
  [[0, 1.55, 7.4], [0, 1.15, -1.6]],
];

function cylinderBetween(start, end, radius, material, radialSegments = 9) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.68, radius, direction.length(), radialSegments),
    material
  );
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createPetalGeometry(width = 0.19, length = 0.42) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const rows = 10;
  const columns = 8;
  for (let row = 0; row <= rows; row++) {
    const u = row / rows;
    const swell = Math.sin(u * Math.PI * 0.86) * (0.48 + u * 0.48);
    for (let col = 0; col <= columns; col++) {
      const v = (col / columns) * 2 - 1;
      positions.push(
        v * width * swell,
        u * length,
        0.055 * Math.sin(u * Math.PI) + 0.055 * u * u - v * v * width * 0.1
      );
      uvs.push(col / columns, u);
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const a = row * (columns + 1) + col;
      const b = a + columns + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addBloom(group, petalGeometry, materials, scale = 1) {
  const bloom = new THREE.Group();
  const rings = [
    { count: 6, radius: 0.03, length: 0.39, width: 0.19, tilt: -0.16, material: materials.outer },
    { count: 5, radius: 0.025, length: 0.31, width: 0.16, tilt: 0.18, material: materials.middle },
    { count: 4, radius: 0.015, length: 0.22, width: 0.135, tilt: 0.46, material: materials.inner },
  ];
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const angle = (i / ring.count) * Math.PI * 2 + (ring.count % 2 ? 0.28 : 0);
      const petal = new THREE.Mesh(petalGeometry, ring.material);
      petal.position.set(Math.cos(angle) * ring.radius, 0.04, Math.sin(angle) * ring.radius);
      petal.rotation.set(ring.tilt, angle, Math.sin(angle) * 0.1);
      petal.scale.setScalar(scale);
      petal.scale.y *= ring.length / 0.42;
      petal.scale.x *= ring.width / 0.19;
      petal.castShadow = true;
      bloom.add(petal);
    }
  }
  const heart = new THREE.Mesh(
    new THREE.SphereGeometry(0.085 * scale, 14, 10),
    materials.center
  );
  heart.position.y = 0.075;
  bloom.add(heart);
  group.add(bloom);
  return bloom;
}

export class ProposalWorld {
  constructor(canvas, memories, callbacks = {}) {
    this.canvas = canvas;
    this.memories = memories;
    this.callbacks = callbacks;
    this.chapter = 0;
    this.opened = false;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(0, 0);
    this.pointerDown = { x: 0, y: 0 };
    this.heartHovered = false;
    this.heartGlow = 0;
    this.heartMorphed = false;
    this.morphElapsed = 0;
    this.disposed = false;
    this._initRenderer();
    this._initScene();
    this._initLighting();
    this._initEnvironment();
    this._initGarden();
    this._initHero();
    this._initProposal();
    this._initControls();
    this._initEvents();
    this._animate();
  }

  _initRenderer() {
    const mobile = window.innerWidth < 720;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, mobile ? 1.35 : 1.8);
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !mobile,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = !mobile;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#100a19', 0.021);
    this.camera = new THREE.PerspectiveCamera(43, window.innerWidth / window.innerHeight, 0.1, 150);
    this.camera.position.set(0, 0.6, 11.8);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      mobile ? 0.42 : 0.58,
      0.52,
      0.76
    );
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  _initScene() {
    this.scene.background = new THREE.Color('#09070f');
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(80, 48, 32),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTop: { value: new THREE.Color('#080711') },
          uMid: { value: new THREE.Color('#28102c') },
          uHorizon: { value: new THREE.Color('#542343') },
          uTime: { value: 0 },
        },
        vertexShader: `varying vec3 vDirection; void main(){ vDirection=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform float uTime; varying vec3 vDirection; void main(){ float h=clamp(vDirection.y*0.5+0.5,0.0,1.0); vec3 c=mix(uHorizon,uMid,smoothstep(0.05,0.55,h)); c=mix(c,uTop,smoothstep(0.48,0.98,h)); float neb=sin(vDirection.x*7.0+uTime*0.025)*sin(vDirection.z*5.0-uTime*0.018); c+=vec3(0.055,0.012,0.058)*smoothstep(0.1,0.92,neb)*smoothstep(0.35,0.9,h); gl_FragColor=vec4(c,1.0); }`,
      })
    );
    this.scene.add(this.sky);
    this._createStars();
    this._createFireflies();
  }

  _createStars() {
    const mobile = window.innerWidth < 720;
    const count = mobile ? 3000 : 5600;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const radius = 22 + Math.random() * 55;
      const theta = Math.random() * Math.PI * 2;
      const y = (Math.random() * 2 - 1) * 0.95;
      const ring = Math.sqrt(1 - y * y);
      positions[i * 3] = Math.cos(theta) * ring * radius;
      positions[i * 3 + 1] = y * radius;
      positions[i * 3 + 2] = Math.sin(theta) * ring * radius - 10;
      sizes[i] = 0.7 + Math.random() * 2.2;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: this.pixelRatio } },
      vertexShader: `attribute float aSize; attribute float aPhase; uniform float uTime; uniform float uPixelRatio; varying float vAlpha; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(aSize*uPixelRatio*(42.0/max(1.0,-mv.z)),1.0,7.0); vAlpha=0.46+0.48*(0.5+0.5*sin(uTime*0.65+aPhase)); }`,
      fragmentShader: `varying float vAlpha; void main(){ vec2 p=gl_PointCoord-0.5; float d=length(p); float core=1.0-smoothstep(0.0,0.18,d); float glow=1.0-smoothstep(0.06,0.5,d); gl_FragColor=vec4(vec3(1.0,0.76,0.88)*(core+glow*0.48),glow*vAlpha); }`,
    });
    this.stars = new THREE.Points(geometry, material);
    this.scene.add(this.stars);
  }

  _createFireflies() {
    const count = window.innerWidth < 720 ? 48 : 92;
    this.fireflySeeds = [];
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const seed = {
        x: (Math.random() - 0.5) * 13,
        y: 0.5 + Math.random() * 4.5,
        z: -17 + Math.random() * 19,
        phase: Math.random() * Math.PI * 2,
        drift: 0.18 + Math.random() * 0.4,
      };
      this.fireflySeeds.push(seed);
      positions.set([seed.x, seed.y, seed.z], i * 3);
      const color = new THREE.Color(i % 3 ? '#ffc970' : '#ff8eb7');
      colors.set([color.r, color.g, color.b], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.fireflies = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 0.105,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      })
    );
    this.scene.add(this.fireflies);
  }

  _initLighting() {
    this.scene.add(new THREE.HemisphereLight('#f5d7ed', '#20111c', 1.3));
    const moon = new THREE.DirectionalLight('#cfcbff', 2.3);
    moon.position.set(-5, 10, -4);
    moon.castShadow = this.renderer.shadowMap.enabled;
    moon.shadow.mapSize.set(1024, 1024);
    moon.shadow.camera.left = -14;
    moon.shadow.camera.right = 14;
    moon.shadow.camera.top = 12;
    moon.shadow.camera.bottom = -12;
    this.scene.add(moon);

    const roseRim = new THREE.DirectionalLight('#ff789f', 2.0);
    roseRim.position.set(6, 4, 6);
    this.scene.add(roseRim);
    const warm = new THREE.PointLight('#ff9f9c', 9, 22, 1.8);
    warm.position.set(0, 3, 2.2);
    this.scene.add(warm);
    const violetFill = new THREE.PointLight('#8e6eff', 8, 28, 1.7);
    violetFill.position.set(-8, 3, -8);
    this.scene.add(violetFill);
  }

  _initEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.035);
    this.scene.environment = this.environment.texture;
    room.dispose();
    pmrem.dispose();
  }

  _initGarden() {
    this.garden = new THREE.Group();
    this.scene.add(this.garden);
    const soil = new THREE.Mesh(
      new THREE.CircleGeometry(38, 100),
      new THREE.MeshStandardMaterial({ color: '#100e18', roughness: 0.9, metalness: 0.05 })
    );
    soil.rotation.x = -Math.PI / 2;
    soil.position.y = -0.08;
    soil.receiveShadow = true;
    this.garden.add(soil);

    const path = new THREE.Shape();
    path.moveTo(-1.72, 0);
    path.lineTo(1.72, 0);
    path.lineTo(0.2, 20);
    path.lineTo(-0.2, 20);
    path.closePath();
    const pathMesh = new THREE.Mesh(
      new THREE.ShapeGeometry(path, 28),
      new THREE.MeshStandardMaterial({ color: '#463748', roughness: 0.47, metalness: 0.17 })
    );
    pathMesh.rotation.x = -Math.PI / 2;
    pathMesh.position.y = -0.015;
    pathMesh.receiveShadow = true;
    this.garden.add(pathMesh);

    const stones = new THREE.InstancedMesh(
      new THREE.CapsuleGeometry(0.62, 0.52, 3, 8),
      new THREE.MeshStandardMaterial({ color: '#806879', roughness: 0.61, metalness: 0.15 }),
      34
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 34; i++) {
      const z = 0.2 - i * 0.52;
      const taper = Math.max(0.35, 1 - i * 0.018);
      dummy.position.set((Math.random() - 0.5) * 0.8 * taper, 0.025, z);
      dummy.rotation.set(0, Math.random() * 0.18, 0);
      dummy.scale.set(1.25 * taper, 0.055, 0.62 * taper);
      dummy.updateMatrix();
      stones.setMatrixAt(i, dummy.matrix);
    }
    stones.receiveShadow = true;
    this.garden.add(stones);

    this._buildPathLights();
    this._buildBlossomTrees();
    this._buildFlowerBeds();
    this._buildFountain();
    this._buildFallingPetals();
  }

  _buildPathLights() {
    const count = 18;
    const post = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.032, 0.055, 0.8, 9),
      new THREE.MeshStandardMaterial({ color: '#a77a62', metalness: 0.84, roughness: 0.3 }),
      count
    );
    const lamp = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.105, 12, 10),
      new THREE.MeshBasicMaterial({ color: '#ffd2a1', toneMapped: false }),
      count
    );
    this.lanternLights = [];
    const dummy = new THREE.Object3D();
    let index = 0;
    for (let i = 0; i < 9; i++) {
      const z = -1.35 - i * 1.8;
      const spread = 2.4 - i * 0.1;
      for (const side of [-1, 1]) {
        const x = side * spread;
        dummy.position.set(x, 0.44, z);
        dummy.updateMatrix();
        post.setMatrixAt(index, dummy.matrix);
        dummy.position.set(x, 0.88, z);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        lamp.setMatrixAt(index, dummy.matrix);
        if (i % 2 === 0) {
          const glow = new THREE.PointLight('#ffb078', 2.1, 5.5, 2);
          glow.position.set(x, 1.0, z);
          this.garden.add(glow);
          this.lanternLights.push(glow);
        }
        index++;
      }
    }
    this.garden.add(post, lamp);
  }

  _buildBlossomTrees() {
    const bark = new THREE.MeshStandardMaterial({ color: '#4a2f3c', roughness: 0.88 });
    const petalGeo = createPetalGeometry(0.18, 0.36);
    const blossomMat = new THREE.MeshPhysicalMaterial({
      color: '#fff0f3',
      roughness: 0.33,
      clearcoat: 0.62,
      clearcoatRoughness: 0.38,
      side: THREE.DoubleSide,
    });
    const blossomCount = window.innerWidth < 720 ? 680 : 1240;
    this.blossoms = new THREE.InstancedMesh(petalGeo, blossomMat, blossomCount);
    this.blossoms.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    const dummy = new THREE.Object3D();
    const colors = ['#f6a9c3', '#ffd9df', '#f9c4d5', '#fff0e5'].map((c) => new THREE.Color(c));
    const trees = [
      [-4.25, -3.2], [4.25, -4.9], [-4.55, -9.4], [4.6, -11.3],
    ];
    let petalIndex = 0;
    for (const [x, z] of trees) {
      const height = 4 + Math.random() * 0.8;
      const trunkStart = new THREE.Vector3(x, 0, z);
      const trunkEnd = new THREE.Vector3(x + (Math.random() - 0.5) * 0.5, height, z);
      this.garden.add(cylinderBetween(trunkStart, trunkEnd, 0.25, bark, 11));
      const branchEnds = [];
      for (let b = 0; b < 4; b++) {
        const angle = (b / 4) * Math.PI * 2 + Math.random() * 0.3;
        const start = trunkEnd.clone().add(new THREE.Vector3(0, -0.55 - b * 0.17, 0));
        const end = start.clone().add(new THREE.Vector3(Math.cos(angle) * 1.45, 0.7 + Math.random() * 0.35, Math.sin(angle) * 0.8));
        this.garden.add(cylinderBetween(start, end, 0.12, bark, 8));
        branchEnds.push(end);
      }
      const crown = branchEnds.concat([trunkEnd]);
      const localCount = Math.floor(blossomCount / trees.length);
      for (let i = 0; i < localCount && petalIndex < blossomCount; i++) {
        const center = crown[i % crown.length];
        const angle = Math.random() * Math.PI * 2;
        const radius = 0.45 + Math.random() * 1.05;
        const pos = new THREE.Vector3(
          center.x + Math.cos(angle) * radius,
          center.y + (Math.random() - 0.35) * 1.25,
          center.z + Math.sin(angle) * radius * 0.72
        );
        dummy.position.copy(pos);
        dummy.rotation.set((Math.random() - 0.5) * 0.9, angle, (Math.random() - 0.5) * 0.8);
        const s = 0.42 + Math.random() * 0.62;
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        this.blossoms.setMatrixAt(petalIndex, dummy.matrix);
        this.blossoms.setColorAt(petalIndex, colors[Math.floor(Math.random() * colors.length)]);
        petalIndex++;
      }
    }
    this.blossoms.count = petalIndex;
    this.blossoms.instanceColor.needsUpdate = true;
    this.garden.add(this.blossoms);
    this.blossomPetals = petalGeo;
    this.blossomMat = blossomMat;
  }

  _buildFlowerBeds() {
    const petalGeometry = createPetalGeometry(0.14, 0.28);
    const petalMaterial = new THREE.MeshPhysicalMaterial({
      color: '#f45d86', roughness: 0.28, clearcoat: 0.8, side: THREE.DoubleSide,
    });
    const centerMaterial = new THREE.MeshStandardMaterial({ color: '#e9b260', roughness: 0.33, metalness: 0.22 });
    const bloomColors = ['#b8325a', '#d8476d', '#ff8da8', '#f3b3c2'];
    const dummy = new THREE.Object3D();
    const count = 7 * 8 * 8;
    const bed = new THREE.InstancedMesh(petalGeometry, petalMaterial, count);
    let cursor = 0;
    for (let patch = 0; patch < 8; patch++) {
      const side = patch % 2 ? 1 : -1;
      const x = side * (2.25 + Math.random() * 0.7);
      const z = -1.8 - Math.floor(patch / 2) * 3.4 + (Math.random() - 0.5) * 1.0;
      for (let flower = 0; flower < 7; flower++) {
        const fx = x + (Math.random() - 0.5) * 1.0;
        const fy = 0.35 + Math.random() * 0.75;
        const fz = z + (Math.random() - 0.5) * 1.25;
        const petals = 7 + Math.floor(Math.random() * 2);
        for (let p = 0; p < petals; p++) {
          const angle = (p / petals) * Math.PI * 2;
          dummy.position.set(fx + Math.cos(angle) * 0.09, fy, fz + Math.sin(angle) * 0.09);
          dummy.rotation.set(0.3 + Math.random() * 0.35, angle, 0);
          const scale = 0.58 + Math.random() * 0.27;
          dummy.scale.set(scale, scale, scale);
          dummy.updateMatrix();
          bed.setMatrixAt(cursor, dummy.matrix);
          bed.setColorAt(cursor, new THREE.Color(bloomColors[(patch + flower) % bloomColors.length]));
          cursor++;
        }
        const center = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 7), centerMaterial);
        center.position.set(fx, fy + 0.035, fz);
        this.garden.add(center);
      }
    }
    bed.count = cursor;
    bed.instanceColor.needsUpdate = true;
    this.garden.add(bed);
    this.flowerBed = bed;
  }

  _buildFountain() {
    this.fountain = new THREE.Group();
    this.fountain.position.set(0, 0, -17.5);
    const marble = new THREE.MeshStandardMaterial({ color: '#92788a', roughness: 0.35, metalness: 0.28 });
    const water = new THREE.MeshPhysicalMaterial({
      color: '#afc9ec', metalness: 0.2, roughness: 0.12, transmission: 0.24,
      transparent: true, opacity: 0.8, thickness: 0.4, clearcoat: 1,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.55, 0.35, 48), marble);
    base.position.y = 0.2;
    base.castShadow = true;
    this.fountain.add(base);
    const basin = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.11, 10, 56), marble);
    basin.rotation.x = Math.PI / 2;
    basin.position.y = 0.55;
    this.fountain.add(basin);
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.08, 40), water);
    pool.position.y = 0.5;
    this.fountain.add(pool);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.2, 18), marble);
    column.position.y = 0.92;
    this.fountain.add(column);
    const upper = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.085, 10, 40), marble);
    upper.rotation.x = Math.PI / 2;
    upper.position.y = 1.52;
    this.fountain.add(upper);
    const spray = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 11), water);
    spray.scale.y = 1.8;
    spray.position.set(0, 1.78, 0);
    this.fountain.add(spray);
    const fountainLight = new THREE.PointLight('#90b8ff', 5.0, 9, 2);
    fountainLight.position.set(0, 1.2, 0.5);
    this.fountain.add(fountainLight);
    this.garden.add(this.fountain);
    this.fountainSpray = spray;
  }

  _buildFallingPetals() {
    const count = window.innerWidth < 720 ? 100 : 170;
    this.falling = [];
    const geometry = createPetalGeometry(0.115, 0.23);
    const material = new THREE.MeshPhysicalMaterial({
      color: '#ff95b0', roughness: 0.26, clearcoat: 0.72, side: THREE.DoubleSide,
      transparent: true, opacity: 0.91,
    });
    this.petalMesh = new THREE.InstancedMesh(geometry, material, count);
    this.petalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const petal = {
        x: (Math.random() - 0.5) * 15,
        y: Math.random() * 13,
        z: -19 + Math.random() * 27,
        speed: 0.28 + Math.random() * 0.58,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.8,
        scale: 0.38 + Math.random() * 0.62,
      };
      this.falling.push(petal);
      dummy.position.set(petal.x, petal.y, petal.z);
      dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      dummy.scale.setScalar(petal.scale);
      dummy.updateMatrix();
      this.petalMesh.setMatrixAt(i, dummy.matrix);
    }
    this.garden.add(this.petalMesh);
    this.petalDummy = dummy;
  }

  _initHero() {
    this.heroHeart = new HeroHeart();
    this.heroHeart.group.position.set(0, 1.7, -1.65);
    this.heroHeart.group.scale.setScalar(0.91);
    this.scene.add(this.heroHeart.group);

    this.petalsAndBursts = new HeartPetalsAndBursts();
    this.scene.add(this.petalsAndBursts.group);
    this.fireworks = new HeartFireworks();
    this.fireworks.setPixelRatio(this.pixelRatio);
    this.scene.add(this.fireworks.group);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.gallery = new PhotoConstellation(this.memories, maxAniso);
  }

  _initProposal() {
    const metal = new THREE.MeshPhysicalMaterial({ color: '#cda46b', metalness: 0.92, roughness: 0.17 });
    const velvet = new THREE.MeshStandardMaterial({ color: '#641329', roughness: 0.88 });
    const velvetDark = new THREE.MeshStandardMaterial({ color: '#300b19', roughness: 0.93 });
    this.proposalSet = new THREE.Group();
    this.proposalSet.position.set(0, 0, 0.5);
    this.proposalSet.visible = false;
    this.scene.add(this.proposalSet);

    const boxBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.32, 0.78), velvet);
    boxBase.position.y = 0.22;
    boxBase.castShadow = true;
    boxBase.receiveShadow = true;
    this.proposalSet.add(boxBase);
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.62), velvetDark);
    cushion.position.y = 0.4;
    this.proposalSet.add(cushion);

    this.boxLid = new THREE.Group();
    this.boxLid.position.set(0, 0.42, -0.34);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.16, 0.76), velvet);
    lid.position.z = 0.36;
    lid.castShadow = true;
    this.boxLid.add(lid);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.025, 0.58), velvetDark);
    inner.position.set(0, -0.082, 0.36);
    this.boxLid.add(inner);
    this.proposalSet.add(this.boxLid);
    this.boxLid.rotation.x = 0;

    this.ring = new THREE.Group();
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 12, 44), metal);
    this.ring.add(band);
    const diamondMaterial = new THREE.MeshPhysicalMaterial({
      color: '#ffffff', metalness: 0.08, roughness: 0.02, transmission: 0.76,
      thickness: 0.65, ior: 2.15, clearcoat: 1, emissive: '#bcd8ff', emissiveIntensity: 0.42,
    });
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 1), diamondMaterial);
    diamond.position.y = 0.25;
    this.ring.add(diamond);
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2;
      const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.023, 0.14, 7), metal);
      prong.position.set(Math.cos(angle) * 0.12, 0.2, Math.sin(angle) * 0.12);
      this.ring.add(prong);
    }
    this.ring.position.set(0, 0.8, -0.1);
    this.ring.scale.setScalar(0.78);
    this.proposalSet.add(this.ring);

    this.candleGroup = new THREE.Group();
    const candleWax = new THREE.MeshStandardMaterial({ color: '#f4d7bb', roughness: 0.6 });
    const flameMat = new THREE.MeshBasicMaterial({ color: '#ffb46c', toneMapped: false });
    this.flames = [];
    for (const [x, z] of [[-1.5, 0.2], [1.5, 0.2], [-1.25, -0.9], [1.25, -0.9]]) {
      const height = 0.46 + Math.random() * 0.22;
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, height, 16), candleWax);
      candle.position.set(x, height / 2, z);
      this.candleGroup.add(candle);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), flameMat);
      flame.scale.set(0.68, 1.65, 0.68);
      flame.position.set(x, height + 0.055, z);
      this.candleGroup.add(flame);
      this.flames.push(flame);
      const light = new THREE.PointLight('#ffad72', 1.3, 3, 2);
      light.position.copy(flame.position);
      this.candleGroup.add(light);
    }
    this.proposalSet.add(this.candleGroup);

    this.roseGroup = this._createHeroRose(petalGeometryForRose());
    this.roseGroup.position.copy(this.heroHeart.group.position);
    this.roseGroup.position.y -= 0.3;
    this.roseGroup.position.z += 0.2;
    this.roseGroup.visible = false;
    this.roseGroup.scale.setScalar(0.001);
    this.scene.add(this.roseGroup);

    this.bouquet = this._createBouquet();
    this.bouquet.position.set(1.68, 0.05, 0.0);
    this.bouquet.scale.setScalar(0.66);
    this.proposalSet.add(this.bouquet);

    const isMobile = window.innerWidth < 720;
    this.gallery.group.position.set(0, isMobile ? 1.5 : 1.25, -1.7);
    this.gallery.group.scale.setScalar(isMobile ? 0.43 : 0.62);
    this.scene.add(this.gallery.group);
    this.gallery.group.visible = false;
  }

  _createHeroRose(petalGeometry) {
    const rose = new THREE.Group();
    const material = {
      outer: new THREE.MeshPhysicalMaterial({ color: '#b51f45', roughness: 0.28, clearcoat: 0.82, side: THREE.DoubleSide }),
      middle: new THREE.MeshPhysicalMaterial({ color: '#e3486b', roughness: 0.27, clearcoat: 0.86, side: THREE.DoubleSide }),
      inner: new THREE.MeshPhysicalMaterial({ color: '#ff9aaf', roughness: 0.25, clearcoat: 0.9, side: THREE.DoubleSide }),
      center: new THREE.MeshStandardMaterial({ color: '#ffd087', emissive: '#9a401a', emissiveIntensity: 0.45, metalness: 0.18, roughness: 0.35 }),
    };
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.055, 1.15, 9),
      new THREE.MeshStandardMaterial({ color: '#32653d', roughness: 0.72 })
    );
    stem.position.y = -0.78;
    rose.add(stem);
    const bloom = addBloom(rose, petalGeometry, material, 1.23);
    bloom.position.y = 0.2;
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 12, 10),
        new THREE.MeshStandardMaterial({ color: '#42784a', roughness: 0.46, side: THREE.DoubleSide })
      );
      leaf.scale.set(1.8, 0.34, 0.7);
      leaf.position.set(side * 0.22, -0.75, 0);
      leaf.rotation.z = side * -0.32;
      rose.add(leaf);
    }
    return rose;
  }

  _createBouquet() {
    const bouquet = new THREE.Group();
    const petalGeometry = createPetalGeometry(0.19, 0.42);
    const greens = new THREE.MeshStandardMaterial({ color: '#3a6946', roughness: 0.68 });
    const materials = [
      { outer: new THREE.MeshPhysicalMaterial({ color: '#a7193e', roughness: 0.32, clearcoat: 0.7, side: THREE.DoubleSide }), middle: new THREE.MeshPhysicalMaterial({ color: '#d93c62', roughness: 0.3, clearcoat: 0.8, side: THREE.DoubleSide }), inner: new THREE.MeshPhysicalMaterial({ color: '#ff9db0', roughness: 0.28, clearcoat: 0.84, side: THREE.DoubleSide }), center: new THREE.MeshStandardMaterial({ color: '#ffd07f', metalness: 0.2 }) },
      { outer: new THREE.MeshPhysicalMaterial({ color: '#d54669', roughness: 0.29, clearcoat: 0.8, side: THREE.DoubleSide }), middle: new THREE.MeshPhysicalMaterial({ color: '#f188a2', roughness: 0.28, clearcoat: 0.8, side: THREE.DoubleSide }), inner: new THREE.MeshPhysicalMaterial({ color: '#ffe0de', roughness: 0.26, clearcoat: 0.84, side: THREE.DoubleSide }), center: new THREE.MeshStandardMaterial({ color: '#ffd080', metalness: 0.18 }) },
    ];
    const positions = [[-0.42, 0.45, -0.12], [0, 0.66, -0.08], [0.43, 0.44, -0.1], [-0.19, 0.31, 0.18], [0.2, 0.29, 0.22], [0, 0.88, -0.25]];
    for (let i = 0; i < positions.length; i++) {
      const [x, y, z] = positions[i];
      const bloom = new THREE.Group();
      bloom.position.set(x, y, z);
      bloom.rotation.z = (x / 0.7) * -0.17;
      addBloom(bloom, petalGeometry, materials[i % materials.length], 0.73);
      bouquet.add(bloom);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, y + 0.42, 8), greens);
      stem.position.set(x * 0.8, (y + 0.42) * 0.5, z);
      stem.rotation.z = -x * 0.17;
      bouquet.add(stem);
    }
    const wrap = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 0.82, 5, 1, true),
      new THREE.MeshStandardMaterial({ color: '#922e48', roughness: 0.83, side: THREE.DoubleSide })
    );
    wrap.position.set(0, 0.07, 0.06);
    wrap.rotation.x = Math.PI;
    bouquet.add(wrap);
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.035, 8, 28), new THREE.MeshStandardMaterial({ color: '#d3ae78', metalness: 0.7, roughness: 0.28 }));
    ribbon.position.set(0, -0.08, 0.08);
    ribbon.rotation.x = Math.PI / 2;
    bouquet.add(ribbon);
    return bouquet;
  }

  _initControls() {
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enabled = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 5.8;
    this.controls.maxDistance = 18;
    this.controls.minPolarAngle = Math.PI * 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.72;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 0.24;
    this.targetCamera = this.camera.position.clone();
    this.targetLook = new THREE.Vector3(0, 1.05, -1.5);
    this.controls.target.copy(this.targetLook);
  }

  _initEvents() {
    this._onResize = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      this.pixelRatio = Math.min(window.devicePixelRatio || 1, width < 720 ? 1.35 : 1.8);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(this.pixelRatio);
      this.renderer.setSize(width, height);
      this.composer.setPixelRatio(this.pixelRatio);
      this.composer.setSize(width, height);
      this.bloom.setSize(width, height);
      this.fireworks.setPixelRatio(this.pixelRatio);
      this.stars.material.uniforms.uPixelRatio.value = this.pixelRatio;
    };
    this._onPointerMove = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      this._hitTest();
    };
    this._onPointerDown = (event) => {
      this.pointerDown.x = event.clientX;
      this.pointerDown.y = event.clientY;
    };
    this._onPointerUp = (event) => {
      if (Math.hypot(event.clientX - this.pointerDown.x, event.clientY - this.pointerDown.y) > 8 || !this.opened) return;
      this._hitTest();
      if (this.chapter === 2) {
        const photo = this.gallery.hitTest(this.raycaster);
        if (photo >= 0) {
          this.focusMemory(photo);
          this.callbacks.onMemoryOpen?.(photo);
          return;
        }
      }
      if (this.heartHovered && !this.heartMorphed) {
        this.transformHeart();
        return;
      }
      if (this.chapter === 4) {
        const point = new THREE.Vector3((Math.random() - 0.5) * 5, 3.8 + Math.random() * 2, -3);
        this.fireworks.launchRocket(point);
      } else {
        this.petalsAndBursts.spawnHeartBurst(new THREE.Vector3(0, 0.3, -1), { count: 16, speed: 2.3, scale: 0.78, heartPattern: true });
      }
    };
    this._onVisibility = () => {
      if (document.hidden) this.clock.stop();
      else this.clock.start();
    };
    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', this._onVisibility);
    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
  }

  _hitTest() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    let memoryHit = false;
    if (this.chapter === 2 && this.gallery) {
      const photo = this.gallery.hitTest(this.raycaster);
      this.gallery.setHovered(photo);
      memoryHit = photo >= 0;
    }
    const hits = this.heartMorphed
      ? []
      : this.raycaster.intersectObject(this.heroHeart.crystalMesh, false);
    this.heartHovered = hits.length > 0 && this.chapter < 3;
    this.canvas.style.cursor = memoryHit || this.heartHovered ? 'pointer' : this.opened ? 'grab' : 'default';
  }

  cameraPoseTarget(position, lookAt) {
    this.targetCamera.copy(position);
    this.targetLook.copy(lookAt);
  }

  focusMemory(index) {
    if (!this.gallery.items[index]) return;
    this.gallery.setFocused(index);
    this.gallery.setHovered(-1);
    const pose = this.gallery.getFocusCameraPose(index);
    if (pose) this.cameraPoseTarget(pose.camPos, pose.lookAt);
  }

  open() {
    if (this.opened) return;
    this.opened = true;
    this.controls.enabled = true;
    this.heroHeart.triggerSuperPulse(1.35);
    this.petalsAndBursts.spawnHeartBurst(new THREE.Vector3(0, 1.2, -1.5), { count: 58, speed: 3.4, scale: 1.0, heartPattern: true });
    this.setChapter(1);
  }

  setChapter(chapter) {
    this.chapter = chapter;
    const pose = CAMERA_POSES[chapter] || CAMERA_POSES[1];
    const isMobile = window.innerWidth < 720;
    const scale = isMobile
      ? chapter >= 3
        ? 1.28
        : chapter === 2
          ? 1.18
          : chapter === 1
            ? 1.02
            : 1.12
      : 1;
    const lookAt = new THREE.Vector3(...pose[1]);
    if (isMobile && chapter === 1) lookAt.y = 0.62;
    if (isMobile && chapter === 3) lookAt.y += 0.75;
    if (isMobile && chapter === 4) lookAt.y += 0.45;
    this.cameraPoseTarget(
      new THREE.Vector3(pose[0][0] * scale, pose[0][1] * scale, pose[0][2] * scale),
      lookAt
    );
    this.controls.autoRotate = chapter === 1 && !this.reducedMotion;
    this.controls.autoRotateSpeed = 0.18;
    this.gallery.group.visible = chapter === 2;
    this.gallery.targetIntroProgress = chapter === 2 ? 1 : 0;
    this.gallery.setMode(chapter >= 3 ? 'fireworks' : 'galaxy');
    this.proposalSet.visible = chapter >= 3;
    this._proposalTargetOpen = chapter >= 3;
    this._fountainPulse = chapter === 1 ? 1 : 0.75;
  }

  transformHeart() {
    if (this.heartMorphed) return;
    this.heartMorphed = true;
    this.morphElapsed = 0;
    this.heroHeart.triggerSuperPulse(2.1);
    this.petalsAndBursts.spawnHeartBurst(new THREE.Vector3(0, 1.7, -1.4), { count: 130, speed: 4.5, scale: 1.25, heartPattern: true });
    for (let i = 0; i < 4; i++) {
      this.fireworks.launchRocket(new THREE.Vector3((Math.random() - 0.5) * 4.2, 3.0 + Math.random() * 2.0, -3));
    }
    this.callbacks.onHeartTransform?.();
  }

  clearMemoryFocus() {
    if (!this.gallery) return;
    this.gallery.setFocused(-1);
    this.gallery.setHovered(-1);
    if (this.chapter === 2) {
      const pose = CAMERA_POSES[2];
      this.cameraPoseTarget(new THREE.Vector3(...pose[0]), new THREE.Vector3(...pose[1]));
    }
  }

  celebrate() {
    this.heroHeart.triggerSuperPulse(2.2);
    this.petalsAndBursts.spawnHeartBurst(new THREE.Vector3(0, 1.5, -1.1), { count: 220, speed: 5.4, scale: 1.45, heartPattern: true });
    this.fireworks.setAutoFire(true);
    for (let i = 0; i < 9; i++) {
      const x = (Math.random() - 0.5) * 9;
      const y = 3.0 + Math.random() * 3.2;
      window.setTimeout(() => {
        if (!this.disposed) this.fireworks.launchRocket(new THREE.Vector3(x, y, -3.5 - Math.random() * 2));
      }, i * 170);
    }
    this.bloom.strength = 0.8;
  }

  _animate() {
    if (this.disposed) return;
    requestAnimationFrame(() => this._animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;
    this.sky.material.uniforms.uTime.value = elapsed;
    this.stars.material.uniforms.uTime.value = elapsed;
    if (!this.reducedMotion) {
      this._updatePetals(dt, elapsed);
      this._updateFireflies(elapsed);
      this.blossoms.rotation.z = Math.sin(elapsed * 0.22) * 0.012;
      this.fountainSpray.scale.y = 1.75 + Math.sin(elapsed * 2.0) * 0.15;
    }
    this.heroHeart.update(dt, elapsed);
    this.heartGlow += ((this.heartHovered ? 1 : 0) - this.heartGlow) * (1 - Math.exp(-dt * 6));
    this.heroHeart.crystalMaterial.emissiveIntensity += this.heartGlow * 0.95;
    this.heroHeart.coreLight.intensity += this.heartGlow * 4.5;
    this.petalsAndBursts.update(dt, elapsed, 0);
    this.fireworks.update(dt);
    this.gallery.update(dt, elapsed, 0.15);
    this.boxLid.rotation.x += ((this._proposalTargetOpen ? 1.48 : 0) - this.boxLid.rotation.x) * (1 - Math.exp(-dt * 2.2));
    this.ring.position.y = 0.8 + (this._proposalTargetOpen ? 0.045 + Math.sin(elapsed * 1.5) * 0.025 : 0);
    this.flames.forEach((flame, i) => {
      flame.scale.y = 1.55 + Math.sin(elapsed * 8 + i * 1.4) * 0.18;
      flame.rotation.z = Math.sin(elapsed * 5 + i) * 0.12;
    });
    if (this.heartMorphed) {
      this.morphElapsed += dt;
      if (this.morphElapsed < 0.55) {
        this.heroHeart.group.scale.setScalar(0.91 * (1 + Math.sin(this.morphElapsed * 28) * 0.1));
      } else {
        this.heroHeart.group.visible = false;
        this.roseGroup.visible = true;
        const t = THREE.MathUtils.clamp((this.morphElapsed - 0.55) / 1.0, 0, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        this.roseGroup.scale.setScalar(Math.max(0.001, eased * 0.88));
        this.roseGroup.rotation.y = Math.sin(elapsed * 0.3) * 0.12;
      }
    }
    if (this.opened) {
      const k = 1 - Math.exp(-dt * 2.5);
      this.camera.position.lerp(this.targetCamera, k);
      this.controls.target.lerp(this.targetLook, k);
      this.controls.update();
    } else if (!this.reducedMotion) {
      const px = this.pointer.x * 0.11;
      const py = 0.6 + this.pointer.y * 0.08;
      this.camera.position.x += (px - this.camera.position.x) * 0.025;
      this.camera.position.y += (py - this.camera.position.y) * 0.025;
      this.camera.lookAt(0, 1.05, -1.5);
    }
    this.composer.render();
  }

  _updatePetals(dt, elapsed) {
    for (let i = 0; i < this.falling.length; i++) {
      const petal = this.falling[i];
      petal.y -= petal.speed * dt;
      petal.x += Math.sin(elapsed * 0.55 + petal.phase) * 0.15 * dt;
      petal.z += Math.sin(elapsed * 0.23 + petal.phase) * 0.12 * dt;
      if (petal.y < -0.2) {
        petal.y = 10 + Math.random() * 5;
        petal.x = (Math.random() - 0.5) * 15;
        petal.z = -19 + Math.random() * 27;
      }
      this.petalDummy.position.set(petal.x, petal.y, petal.z);
      this.petalDummy.rotation.set(elapsed * 0.18 + petal.phase, petal.phase, elapsed * petal.spin);
      this.petalDummy.scale.setScalar(petal.scale);
      this.petalDummy.updateMatrix();
      this.petalMesh.setMatrixAt(i, this.petalDummy.matrix);
    }
    this.petalMesh.instanceMatrix.needsUpdate = true;
  }

  _updateFireflies(elapsed) {
    const attribute = this.fireflies.geometry.attributes.position;
    for (let i = 0; i < this.fireflySeeds.length; i++) {
      const seed = this.fireflySeeds[i];
      attribute.setXYZ(
        i,
        seed.x + Math.sin(elapsed * seed.drift + seed.phase) * 0.45,
        seed.y + Math.sin(elapsed * 0.8 + seed.phase) * 0.35,
        seed.z + Math.cos(elapsed * 0.32 + seed.phase) * 0.35
      );
    }
    attribute.needsUpdate = true;
  }

  dispose() {
    this.disposed = true;
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.controls.dispose();
    this.composer.dispose?.();
    this.environment?.dispose();
    const geometries = new Set();
    const materials = new Set();
    this.scene.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) {
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          materials.add(material);
          for (const value of Object.values(material)) {
            if (value?.isTexture) value.dispose();
          }
        }
      }
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    this.renderer.dispose();
  }
}

function petalGeometryForRose() {
  return createPetalGeometry(0.19, 0.42);
}
