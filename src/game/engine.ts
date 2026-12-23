import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  buildPerimeterForest,
  createAbandonedCar,
  createBurningBarrel,
  createJerseyBarrier,
  createPickupMesh,
  createPlayerRig,
  createStreetLamp,
  createSupplyCrate,
  createTurretRig,
  createZombieRig,
  type BurningBarrelProp,
  type ObstacleCollider,
  type PlayerRig,
  type TurretRig,
  type ZombieRig,
} from './models';
import { loadSavedStats, saveStats } from './storage';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  WEAPON_ORDER,
  WEAPONS,
  ZOMBIE_SPECS,
  type CameraMode,
  type GamePhase,
  type HudSnapshot,
  type PickupKind,
  type RadarBlip,
  type UpgradeCosts,
  type WeaponId,
  type ZombieKind,
} from './types';

// Reusable module-scoped math helpers to avoid per-frame GC allocations
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _whiteFlash = new THREE.Color(0xffffff);
const _hitRed = new THREE.Color(0xff5544);

const ARENA_RADIUS = 36;
const MAX_TURRETS = 3;
const RADAR_RANGE = 30;
const PLAYER_RADIUS = 0.56;

interface ZombieEntity {
  id: number;
  kind: ZombieKind;
  rig: ZombieRig;
  x: number;
  z: number;
  vx: number;
  vz: number;
  angle: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  attackRange: number;
  attackCooldown: number;
  attackTimer: number;
  lungeTimer: number;
  fuseTriggered: boolean;
  walkPhase: number;
  hitFlashTimer: number;
  growlTimer: number;
  alive: boolean;
}

interface DyingZombieEntity {
  rig: ZombieRig;
  age: number;
  maxAge: number;
  fallDir: number;
}

interface AcidGlobEntity {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

interface AcidPoolEntity {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  radius: number;
  life: number;
  maxLife: number;
  dmgTimer: number;
}

interface DecalEntity {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  baseOpacity: number;
}

interface ShellCasingEntity {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  life: number;
  bounced: boolean;
}

interface SmokePuffEntity {
  sprite: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface BulletEntity {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  damage: number;
  knockback: number;
  fromTurret: boolean;
}

interface GrenadeEntity {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
}

interface PickupEntity {
  kind: PickupKind;
  mesh: THREE.Group;
  x: number;
  z: number;
  life: number;
  bobSeed: number;
}

interface ParticleEntity {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  scale0: number;
  grow: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface TurretEntity {
  rig: TurretRig;
  x: number;
  z: number;
  angle: number;
  fireCooldown: number;
  life: number;
  maxLife: number;
  muzzleFlashTimer: number;
}

export class ZombieGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;
  private sound: SoundEngine;
  private isSoftwareGl = false;

  private playerRig!: PlayerRig;
  private aimReticle!: THREE.Group;
  private laserLine!: THREE.Line;
  private laserGeo!: THREE.BufferGeometry;
  private playerLight!: THREE.PointLight;
  private muzzleLight!: THREE.PointLight;

  private obstacles: ObstacleCollider[] = [];
  private burningBarrels: BurningBarrelProp[] = [];
  private dynamicGroup = new THREE.Group();

  // Shared particle/bullet geometries
  private bulletGeo = new THREE.BoxGeometry(0.09, 0.09, 0.72);
  private particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private shellGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.13, 6);
  private shellMat = new THREE.MeshStandardMaterial({
    color: 0xd4a442,
    roughness: 0.25,
    metalness: 0.9,
  });
  private acidGlobGeo = new THREE.SphereGeometry(0.24, 8, 8);
  private acidGlobMat = new THREE.MeshBasicMaterial({ color: 0xa3e635 });
  private decalGeo = new THREE.PlaneGeometry(1, 1);
  private grenadeGeo = new THREE.SphereGeometry(0.22, 10, 8);
  private grenadeMat = new THREE.MeshStandardMaterial({
    color: 0x3b4938,
    emissive: 0xef4444,
    emissiveIntensity: 0.9,
    roughness: 0.4,
    metalness: 0.55,
  });

  // Ambient drifting embers
  private emberPoints!: THREE.Points;
  private emberPositions!: Float32Array;
  private emberSpeeds!: Float32Array;
  private smokeSpawnTimer = 0;

  // Entities
  private zombies: ZombieEntity[] = [];
  private dyingZombies: DyingZombieEntity[] = [];
  private acidGlobs: AcidGlobEntity[] = [];
  private acidPools: AcidPoolEntity[] = [];
  private decals: DecalEntity[] = [];
  private shells: ShellCasingEntity[] = [];
  private smokePuffs: SmokePuffEntity[] = [];
  private bullets: BulletEntity[] = [];
  private grenades: GrenadeEntity[] = [];
  private pickups: PickupEntity[] = [];
  private particles: ParticleEntity[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private turrets: TurretEntity[] = [];
  private nextZombieId = 1;
  private bossSpawnedThisWave = false;

  // Game state
  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'tactical';
  private shopOpen = false;
  private webglError = false;

  private playerX = 0;
  private playerZ = 3.5;
  private playerAngle = Math.PI;
  private playerWalkPhase = 0;
  private hp = 100;
  private maxHp = 100;
  private shield = 25;
  private maxShield = 100;
  private grenadesCount = 3;

  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDirX = 0;
  private dashDirZ = 0;
  private invulnTimer = 0;
  private hitFlash = 0;
  private overchargeLeft = 0;

  private activeWeapon: WeaponId = 'pistol';
  private unlockedWeapons: Record<WeaponId, boolean> = {
    pistol: true,
    shotgun: false,
    rifle: false,
    mg: false,
  };
  private magAmmo: Record<WeaponId, number> = {
    pistol: WEAPONS.pistol.magSize,
    shotgun: WEAPONS.shotgun.magSize,
    rifle: WEAPONS.rifle.magSize,
    mg: WEAPONS.mg.magSize,
  };
  private reserveAmmo: Record<WeaponId, number> = {
    pistol: WEAPONS.pistol.reserveMax,
    shotgun: 24,
    rifle: 90,
    mg: 150,
  };
  private fireCooldown = 0;
  private muzzleFlashTimer = 0;
  private reloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1;
  private semiTriggerConsumed = false;

  private damageLevel = 0;
  private speedLevel = 0;
  private score = 0;
  private scrap = 80;
  private kills = 0;
  private shotsFired = 0;
  private shotsHit = 0;

  private wave = 1;
  private waveActive = false;
  private waveCountdown = 0;
  private zombiesToSpawn = 0;
  private zombiesTotalInWave = 0;
  private spawnTimer = 0;
  private bannerText = '';
  private bannerTimer = 0;

  private bestScore = 0;
  private bestWave = 0;
  private totalKillsAllTime = 0;
  private isNewRecord = false;

  // Input state
  private keys = new Set<string>();
  private mouseClientX = 0;
  private mouseClientY = 0;
  private mouseInside = false;
  private mouseDown = false;
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchAimX = 0;
  private touchAimZ = 0;
  private touchFiring = false;
  private aimWorldX = 0;
  private aimWorldZ = 0;

  // Loop & timing
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private hudThrottle = 0;
  private shakeIntensity = 0;
  private camCurrentPos = new THREE.Vector3(0, 18, 22);
  private camCurrentLook = new THREE.Vector3(0, 1, 0);

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    const saved = loadSavedStats();
    this.bestScore = saved.bestScore;
    this.bestWave = saved.bestWave;
    this.totalKillsAllTime = saved.totalKills;
    this.cameraMode = saved.cameraMode;
    this.sound = new SoundEngine(saved.muted);

    this.initRendererAndScene();
    this.bindEvents();
    this.pushHud(true);

    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = this.detectSoftwareGl();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglError = true;
      return;
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyColor = 0x1d2530;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(skyColor, 0.0155);

    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 220);
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camCurrentLook);

    // Mandatory studio environment map for realistic PBR metals and reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.textures = createProceduralTextures(
      this.isSoftwareGl ? 1 : Math.min(4, this.renderer.capabilities.getMaxAnisotropy()),
    );

    this.buildLighting();
    this.buildArena();
    this.scene.add(this.dynamicGroup);

    this.playerRig = createPlayerRig(this.textures);
    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.root.rotation.y = this.playerAngle;
    this.scene.add(this.playerRig.root);

    this.muzzleLight = new THREE.PointLight(0xffb84d, 0, 9, 2);
    this.muzzleLight.position.set(0, 1.4, 0);
    this.scene.add(this.muzzleLight);

    this.playerLight = new THREE.PointLight(0xffe1b0, 9, 14, 2);
    this.playerLight.position.set(this.playerX, 2.4, this.playerZ);
    this.scene.add(this.playerLight);

    // World-space tactical aim reticle
    this.aimReticle = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.52, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    outerRing.rotation.x = -Math.PI / 2;
    const innerDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.09, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7, side: THREE.DoubleSide, depthWrite: false }),
    );
    innerDot.rotation.x = -Math.PI / 2;
    this.aimReticle.add(outerRing, innerDot);
    this.aimReticle.position.y = 0.06;
    this.aimReticle.visible = false;
    this.scene.add(this.aimReticle);

    // Laser sight line
    this.laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1.15, 0),
      new THREE.Vector3(0, 1.15, 5),
    ]);
    const laserMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.24,
    });
    this.laserLine = new THREE.Line(this.laserGeo, laserMat);
    this.laserLine.visible = false;
    this.scene.add(this.laserLine);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Spawn ambient preview zombies for the live title backdrop
    this.spawnTitlePreviewZombies();
  }

  private buildLighting(): void {
    // Cool dusk sky / warm ground hemisphere fill
    const hemi = new THREE.HemisphereLight(0x7c97bc, 0x3b3126, 1.05);
    this.scene.add(hemi);

    // Warm sunset/moon-amber directional key light
    const key = new THREE.DirectionalLight(0xffdfb0, 1.9);
    key.position.set(28, 42, 22);
    if (!this.isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 10;
      key.shadow.camera.far = 120;
      const d = 42;
      key.shadow.camera.left = -d;
      key.shadow.camera.right = d;
      key.shadow.camera.top = d;
      key.shadow.camera.bottom = -d;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.025;
    }
    this.scene.add(key);

    // Subtle cool rim light from opposite angle to separate zombie silhouettes
    const rim = new THREE.DirectionalLight(0x6c8fbd, 0.72);
    rim.position.set(-30, 18, -28);
    this.scene.add(rim);
  }

  private buildArena(): void {
    // Extended outdoor terrain far beyond playable radius
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({
        map: this.textures.terrainSoil,
        roughness: 0.96,
        metalness: 0.02,
      }),
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.03;
    outerGround.receiveShadow = true;
    this.scene.add(outerGround);

    // Central quarantine crossroads pad with PBR wet-puddle roughness map
    const crossroads = new THREE.Mesh(
      new THREE.PlaneGeometry(78, 78),
      new THREE.MeshStandardMaterial({
        map: this.textures.groundAsphalt,
        roughnessMap: this.textures.groundAsphaltRoughness,
        roughness: 1.0,
        metalness: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    crossroads.rotation.x = -Math.PI / 2;
    crossroads.position.y = 0;
    crossroads.receiveShadow = true;
    this.scene.add(crossroads);

    // Subtle painted quarantine boundary ring on ground
    const boundRing = new THREE.Mesh(
      new THREE.RingGeometry(ARENA_RADIUS - 0.18, ARENA_RADIUS + 0.18, 64),
      new THREE.MeshBasicMaterial({
        color: 0xd9921c,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    boundRing.rotation.x = -Math.PI / 2;
    boundRing.position.y = 0.02;
    this.scene.add(boundRing);

    // Tactical cars for cover
    const carConfigs: Array<{ x: number; z: number; rot: number; color: number }> = [
      { x: -13.5, z: -7.5, rot: 0.35, color: 0x5c2d2d },
      { x: 14.5, z: 8.5, rot: -2.65, color: 0x3b4f66 },
      { x: -11.5, z: 16.5, rot: 1.48, color: 0x4f5646 },
      { x: 12.0, z: -17.5, rot: 0.18, color: 0x7b786f },
    ];
    for (const c of carConfigs) {
      const car = createAbandonedCar(c.color, this.textures);
      car.position.set(c.x, 0, c.z);
      car.rotation.y = c.rot;
      this.scene.add(car);
      this.obstacles.push({
        x: c.x,
        z: c.z,
        halfW: 1.15,
        halfD: 2.3,
        rotY: c.rot,
        radius: 2.4,
        kind: 'box',
        height: 1.8,
      });
    }

    // Concrete Jersey Barriers forming tactical cover lanes
    const barrierConfigs: Array<{ x: number; z: number; rot: number }> = [
      { x: -6.5, z: -12.5, rot: 0.08 },
      { x: 7.5, z: 12.5, rot: -0.1 },
      { x: 11.5, z: -2.5, rot: Math.PI / 2 + 0.08 },
      { x: -16.5, z: 4.5, rot: Math.PI / 2 - 0.1 },
      { x: 0, z: -28.5, rot: 0.02 },
      { x: 0, z: 28.5, rot: 0 },
      { x: -28.5, z: 0, rot: Math.PI / 2 },
      { x: 28.5, z: 0, rot: Math.PI / 2 },
    ];
    for (const b of barrierConfigs) {
      const bar = createJerseyBarrier(this.textures);
      bar.position.set(b.x, 0, b.z);
      bar.rotation.y = b.rot;
      this.scene.add(bar);
      this.obstacles.push({
        x: b.x,
        z: b.z,
        halfW: 1.75,
        halfD: 0.48,
        rotY: b.rot,
        radius: 1.75,
        kind: 'box',
        height: 1.2,
      });
    }

    // Supply crates
    const crateConfigs: Array<{ x: number; z: number; rot: number }> = [
      { x: -8.5, z: 8.5, rot: 0.25 },
      { x: -7.1, z: 9.2, rot: -0.15 },
      { x: 9.2, z: -10.0, rot: 0.5 },
      { x: -20.5, z: -16.5, rot: 0.1 },
      { x: 20.5, z: 16.5, rot: 0.4 },
    ];
    for (const cr of crateConfigs) {
      const crate = createSupplyCrate(this.textures);
      crate.position.set(cr.x, 0, cr.z);
      crate.rotation.y = cr.rot;
      this.scene.add(crate);
      this.obstacles.push({
        x: cr.x,
        z: cr.z,
        halfW: 0.85,
        halfD: 0.85,
        rotY: cr.rot,
        radius: 1.15,
        kind: 'box',
        height: 1.35,
      });
    }

    // 4 Crossroads Streetlamps
    const lampConfigs = [
      { x: -12.5, z: -12.5, rot: Math.PI * 0.25 },
      { x: 12.5, z: -12.5, rot: Math.PI * 0.75 },
      { x: 12.5, z: 12.5, rot: -Math.PI * 0.75 },
      { x: -12.5, z: 12.5, rot: -Math.PI * 0.25 },
    ];
    for (const l of lampConfigs) {
      const lamp = createStreetLamp();
      lamp.position.set(l.x, 0, l.z);
      lamp.rotation.y = l.rot;
      this.scene.add(lamp);
      this.obstacles.push({ x: l.x, z: l.z, radius: 0.42, kind: 'circle', height: 6.4 });
    }

    // 3 Burning barrels for dramatic warm/cool focal contrast
    const barrelCoords = [
      { x: -5.2, z: -4.2 },
      { x: 6.4, z: 5.0 },
      { x: 1.5, z: -18.5 },
    ];
    barrelCoords.forEach((b, idx) => {
      const barrel = createBurningBarrel(this.textures, idx * 3.1 + 1.2);
      barrel.group.position.set(b.x, 0, b.z);
      this.scene.add(barrel.group);
      this.burningBarrels.push(barrel);
      this.obstacles.push({ x: b.x, z: b.z, radius: 0.56, kind: 'circle', height: 1.2 });
    });

    // Natural perimeter forest ring using InstancedMesh
    buildPerimeterForest(this.scene, ARENA_RADIUS);

    // Drifting twilight embers / ash motes across the arena
    const emberCount = 110;
    this.emberPositions = new Float32Array(emberCount * 3);
    this.emberSpeeds = new Float32Array(emberCount);
    for (let i = 0; i < emberCount; i++) {
      this.emberPositions[i * 3] = (Math.random() - 0.5) * 62;
      this.emberPositions[i * 3 + 1] = 0.5 + Math.random() * 11;
      this.emberPositions[i * 3 + 2] = (Math.random() - 0.5) * 62;
      this.emberSpeeds[i] = 0.35 + Math.random() * 0.75;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(this.emberPositions, 3));
    const emberMat = new THREE.PointsMaterial({
      color: 0xffb35c,
      size: 0.22,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.emberPoints = new THREE.Points(emberGeo, emberMat);
    this.scene.add(this.emberPoints);
  }

  private spawnTitlePreviewZombies(): void {
    this.clearDynamicEntities();
    const spots: Array<{ x: number; z: number; kind: ZombieKind }> = [
      { x: -9.5, z: -3.5, kind: 'walker' },
      { x: 8.5, z: -7.5, kind: 'runner' },
      { x: 0.5, z: -11.5, kind: 'brute' },
      { x: -4.5, z: 11.5, kind: 'walker' },
      { x: 10.5, z: 2.5, kind: 'exploder' },
      { x: -12.5, z: 6.5, kind: 'spitter' },
    ];
    for (const s of spots) {
      this.spawnZombieAt(s.kind, s.x, s.z, 1);
    }
  }

  private clearDynamicEntities(): void {
    for (const z of this.zombies) this.dynamicGroup.remove(z.rig.root);
    for (const dz of this.dyingZombies) this.dynamicGroup.remove(dz.rig.root);
    for (const ag of this.acidGlobs) this.dynamicGroup.remove(ag.mesh);
    for (const ap of this.acidPools) {
      this.dynamicGroup.remove(ap.mesh);
      (ap.mesh.material as THREE.Material).dispose();
    }
    for (const dc of this.decals) {
      this.dynamicGroup.remove(dc.mesh);
      (dc.mesh.material as THREE.Material).dispose();
    }
    for (const sh of this.shells) this.dynamicGroup.remove(sh.mesh);
    for (const sm of this.smokePuffs) {
      this.dynamicGroup.remove(sm.sprite);
      sm.sprite.material.dispose();
    }
    for (const b of this.bullets) this.dynamicGroup.remove(b.mesh);
    for (const g of this.grenades) this.dynamicGroup.remove(g.mesh);
    for (const p of this.pickups) this.dynamicGroup.remove(p.mesh);
    for (const pt of this.particles) this.dynamicGroup.remove(pt.mesh);
    for (const sw of this.shockwaves) this.dynamicGroup.remove(sw.mesh);
    for (const t of this.turrets) this.dynamicGroup.remove(t.rig.root);
    this.zombies = [];
    this.dyingZombies = [];
    this.acidGlobs = [];
    this.acidPools = [];
    this.decals = [];
    this.shells = [];
    this.smokePuffs = [];
    this.bullets = [];
    this.grenades = [];
    this.pickups = [];
    this.particles = [];
    this.shockwaves = [];
    this.turrets = [];
  }

  public startNewGame(): void {
    this.sound.unlock();
    this.clearDynamicEntities();
    this.phase = 'playing';
    this.shopOpen = false;
    this.isNewRecord = false;

    this.playerX = 0;
    this.playerZ = 3.5;
    this.playerAngle = Math.PI;
    this.hp = 100;
    this.maxHp = 100;
    this.shield = 25;
    this.maxShield = 100;
    this.grenadesCount = 3;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.invulnTimer = 0.6;
    this.hitFlash = 0;
    this.overchargeLeft = 0;

    this.activeWeapon = 'pistol';
    this.unlockedWeapons = { pistol: true, shotgun: false, rifle: false, mg: false };
    this.magAmmo = {
      pistol: WEAPONS.pistol.magSize,
      shotgun: WEAPONS.shotgun.magSize,
      rifle: WEAPONS.rifle.magSize,
      mg: WEAPONS.mg.magSize,
    };
    this.reserveAmmo = {
      pistol: WEAPONS.pistol.reserveMax,
      shotgun: 24,
      rifle: 90,
      mg: 150,
    };
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;

    this.damageLevel = 0;
    this.speedLevel = 0;
    this.score = 0;
    this.scrap = 80;
    this.kills = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;

    this.wave = 0;
    this.syncWeaponMeshes();
    this.sound.setAmbienceActive(true);
    this.startWave(1);
    this.pushHud(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.mouseDown = false;
      this.touchFiring = false;
      this.sound.setAmbienceActive(false);
      this.pushHud(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTime = performance.now();
      this.sound.setAmbienceActive(true);
      this.pushHud(true);
    }
  }

  public toggleShop(): void {
    if (this.phase !== 'playing') return;
    this.shopOpen = !this.shopOpen;
    this.mouseDown = false;
    this.pushHud(true);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.persistPrefs();
    this.pushHud(true);
  }

  public toggleCameraMode(): void {
    this.setCameraMode(this.cameraMode === 'tactical' ? 'shoulder' : 'tactical');
  }

  public toggleMute(): void {
    this.sound.unlock();
    this.sound.setMuted(!this.sound.isMuted());
    this.persistPrefs();
    this.pushHud(true);
  }

  public selectWeapon(id: WeaponId): void {
    if (this.phase !== 'playing') return;
    if (!this.unlockedWeapons[id]) {
      this.tryUnlockWeapon(id);
      return;
    }
    if (this.activeWeapon === id) return;
    this.activeWeapon = id;
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0.08;
    this.syncWeaponMeshes();
    this.sound.playReload();
    this.pushHud(true);
  }

  public triggerReload(): void {
    if (this.phase !== 'playing' || this.reloading) return;
    const spec = WEAPONS[this.activeWeapon];
    if (this.magAmmo[this.activeWeapon] >= spec.magSize) return;
    if (!spec.infiniteReserve && this.reserveAmmo[this.activeWeapon] <= 0) {
      this.sound.playEmptyClick();
      return;
    }
    this.reloading = true;
    this.reloadDuration = spec.reloadTime;
    this.reloadTimer = spec.reloadTime;
    this.sound.playReload();
    this.pushHud(true);
  }

  public triggerDash(): void {
    if (this.phase !== 'playing' || this.shopOpen) return;
    if (this.dashCooldown > 0 || this.dashTimer > 0) return;

    let dx = this.touchMoveX;
    let dz = this.touchMoveZ;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;

    if (dx === 0 && dz === 0) {
      dx = Math.sin(this.playerAngle);
      dz = Math.cos(this.playerAngle);
    } else {
      const len = Math.hypot(dx, dz);
      dx /= len;
      dz /= len;
    }
    this.dashDirX = dx;
    this.dashDirZ = dz;
    this.dashTimer = 0.2;
    this.dashCooldown = 1.35;
    this.invulnTimer = Math.max(this.invulnTimer, 0.26);
    this.sound.playDash();
    this.spawnBurst(this.playerX, 0.2, this.playerZ, 0xcbd5e1, 8, 4.5, 0.4);
  }

  public throwGrenade(): void {
    if (this.phase !== 'playing' || this.shopOpen) return;
    if (this.grenadesCount <= 0) {
      this.sound.playEmptyClick();
      return;
    }
    this.grenadesCount--;
    this.sound.playDash();

    const dx = Math.sin(this.playerAngle);
    const dz = Math.cos(this.playerAngle);
    const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    mesh.position.set(this.playerX + dx * 0.6, 1.3, this.playerZ + dz * 0.6);
    this.dynamicGroup.add(mesh);

    const speed = 15.5;
    this.grenades.push({
      mesh,
      x: mesh.position.x,
      y: mesh.position.y,
      z: mesh.position.z,
      vx: dx * speed,
      vy: 6.4,
      vz: dz * speed,
      fuse: 1.15,
    });
    this.pushHud(true);
  }

  public deployTurret(): void {
    if (this.phase !== 'playing') return;
    const cost = this.getUpgradeCosts().turret;
    if (this.turrets.length >= MAX_TURRETS || this.scrap < cost) {
      this.sound.playEmptyClick();
      return;
    }
    this.scrap -= cost;
    this.sound.playPurchase();

    const rig = createTurretRig(this.textures);
    const tx = this.playerX + Math.sin(this.playerAngle) * 1.8;
    const tz = this.playerZ + Math.cos(this.playerAngle) * 1.8;
    const pos = this.clampToArenaAndObstacles(tx, tz, 0.65);
    rig.root.position.set(pos.x, 0, pos.z);
    this.dynamicGroup.add(rig.root);

    this.turrets.push({
      rig,
      x: pos.x,
      z: pos.z,
      angle: this.playerAngle,
      fireCooldown: 0.25,
      life: 28,
      maxLife: 28,
      muzzleFlashTimer: 0,
    });
    this.showBanner('Torreta implantada', 1.6);
    this.pushHud(true);
  }

  public skipWaveCountdown(): void {
    if (this.phase === 'playing' && !this.waveActive && this.waveCountdown > 0.2) {
      this.waveCountdown = 0.05;
    }
  }

  public buyUpgrade(kind: 'heal' | 'damage' | 'speed' | 'ammo' | 'grenade' | 'turret'): void {
    if (this.phase !== 'playing') return;
    const costs = this.getUpgradeCosts();
    if (kind === 'turret') {
      this.deployTurret();
      return;
    }
    const cost = costs[kind];
    if (this.scrap < cost) {
      this.sound.playEmptyClick();
      return;
    }
    if (kind === 'heal') {
      if (this.hp >= this.maxHp && this.shield >= this.maxShield) return;
      this.hp = Math.min(this.maxHp, this.hp + 45);
      this.shield = Math.min(this.maxShield, this.shield + 25);
    } else if (kind === 'damage') {
      this.damageLevel++;
    } else if (kind === 'speed') {
      if (this.speedLevel >= 5) return;
      this.speedLevel++;
    } else if (kind === 'ammo') {
      for (const id of WEAPON_ORDER) {
        if (!WEAPONS[id].infiniteReserve) {
          this.reserveAmmo[id] = Math.min(WEAPONS[id].reserveMax, this.reserveAmmo[id] + WEAPONS[id].magSize * 2);
        }
      }
    } else if (kind === 'grenade') {
      this.grenadesCount += 2;
    }
    this.scrap -= cost;
    this.sound.playPurchase();
    this.pushHud(true);
  }

  public tryUnlockWeapon(id: WeaponId): void {
    if (this.unlockedWeapons[id]) {
      this.selectWeapon(id);
      return;
    }
    const cost = WEAPONS[id].unlockCost;
    if (this.scrap < cost) {
      this.sound.playEmptyClick();
      return;
    }
    this.scrap -= cost;
    this.unlockedWeapons[id] = true;
    this.reserveAmmo[id] = Math.max(this.reserveAmmo[id], WEAPONS[id].magSize * 3);
    this.activeWeapon = id;
    this.reloading = false;
    this.syncWeaponMeshes();
    this.sound.playPurchase();
    this.showBanner(`${WEAPONS[id].name} liberada!`, 1.9);
    this.pushHud(true);
  }

  public setTouchMove(x: number, z: number): void {
    this.touchMoveX = x;
    this.touchMoveZ = z;
  }

  public setTouchAimFire(x: number, z: number, firing: boolean): void {
    this.touchAimX = x;
    this.touchAimZ = z;
    this.touchFiring = firing;
  }

  private getUpgradeCosts(): UpgradeCosts {
    return {
      heal: 55,
      damage: 90 + this.damageLevel * 65,
      speed: 80 + this.speedLevel * 60,
      ammo: 45,
      grenade: 60,
      turret: 120,
    };
  }

  private syncWeaponMeshes(): void {
    for (const id of WEAPON_ORDER) {
      this.playerRig.weaponMeshes[id].visible = id === this.activeWeapon;
    }
    const mz =
      this.activeWeapon === 'pistol'
        ? 0.45
        : this.activeWeapon === 'shotgun'
          ? 0.85
          : this.activeWeapon === 'rifle'
            ? 0.92
            : 1.1;
    this.playerRig.muzzlePoint.position.set(0, 0.06, mz);
  }

  private startWave(num: number): void {
    this.wave = num;
    this.waveActive = true;
    this.waveCountdown = 0;
    this.bossSpawnedThisWave = false;
    const total = 7 + num * 4 + Math.floor(num * num * 0.45);
    this.zombiesToSpawn = total;
    this.zombiesTotalInWave = total;
    this.spawnTimer = 0.45;

    // Auto-unlock weapons on milestone waves
    for (const id of WEAPON_ORDER) {
      if (!this.unlockedWeapons[id] && num >= WEAPONS[id].unlockWave) {
        this.unlockedWeapons[id] = true;
        this.reserveAmmo[id] = Math.max(this.reserveAmmo[id], WEAPONS[id].magSize * 2);
      }
    }

    this.sound.playWaveStart();
    if (num % 5 === 0) {
      this.spawnBossAlpha();
      this.showBanner(`Onda ${num} · Chefe Alfa!`, 2.8);
    } else {
      this.showBanner(`Onda ${num}`, 2.1);
    }
  }

  private spawnBossAlpha(): void {
    this.bossSpawnedThisWave = true;
    const angle = Math.random() * Math.PI * 2;
    const dist = ARENA_RADIUS - 3.0;
    this.spawnZombieAt('alpha', Math.cos(angle) * dist, Math.sin(angle) * dist, this.wave);
    this.sound.playBossRoar();
    this.shakeIntensity = Math.min(1.0, this.shakeIntensity + 0.55);
  }

  private showBanner(text: string, duration = 2.0): void {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  private chooseZombieKindForWave(): ZombieKind {
    const r = Math.random();
    if (this.wave === 1) return r < 0.85 ? 'walker' : 'runner';
    if (this.wave === 2) {
      if (r < 0.54) return 'walker';
      if (r < 0.78) return 'runner';
      if (r < 0.9) return 'exploder';
      return 'spitter';
    }
    if (r < 0.4) return 'walker';
    if (r < 0.62) return 'runner';
    if (r < 0.76) return 'exploder';
    if (r < 0.89) return 'spitter';
    return 'brute';
  }

  private spawnZombieAt(kind: ZombieKind, x: number, z: number, waveScale: number): void {
    const spec = ZOMBIE_SPECS[kind];
    const rig = createZombieRig(kind, this.textures);
    rig.root.position.set(x, 0, z);
    const angle = Math.atan2(this.playerX - x, this.playerZ - z);
    rig.root.rotation.y = angle;
    this.dynamicGroup.add(rig.root);

    const hpMult = kind === 'alpha' ? 1 + (waveScale - 5) * 0.12 : 1 + (waveScale - 1) * 0.14;
    const speedMult = Math.min(1.38, 1 + (waveScale - 1) * 0.035);
    const maxHp = Math.round(spec.hp * Math.max(1, hpMult));

    this.zombies.push({
      id: this.nextZombieId++,
      kind,
      rig,
      x,
      z,
      vx: 0,
      vz: 0,
      angle,
      hp: maxHp,
      maxHp,
      speed: spec.speed * speedMult,
      damage: spec.damage,
      radius: spec.radius,
      attackRange: spec.attackRange,
      attackCooldown: spec.attackCooldown,
      attackTimer: kind === 'spitter' ? 1.4 : 0.35,
      lungeTimer: 0,
      fuseTriggered: false,
      walkPhase: Math.random() * Math.PI * 2,
      hitFlashTimer: 0,
      growlTimer: 1.5 + Math.random() * 4.5,
      alive: true,
    });
  }

  private spawnWaveZombie(): void {
    const kind = this.chooseZombieKindForWave();
    const angle = Math.random() * Math.PI * 2;
    const dist = ARENA_RADIUS - 1.5;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    this.spawnZombieAt(kind, x, z, this.wave);
  }

  private spawnPickup(x: number, z: number, forced?: PickupKind): void {
    const r = Math.random();
    const kind: PickupKind =
      forced ??
      (r < 0.28
        ? 'medkit'
        : r < 0.56
          ? 'ammo'
          : r < 0.74
            ? 'shield'
            : r < 0.88
              ? 'grenade'
              : 'overcharge');
    const mesh = createPickupMesh(kind);
    mesh.position.set(x, 0, z);
    this.dynamicGroup.add(mesh);
    this.pickups.push({
      kind,
      mesh,
      x,
      z,
      life: 18,
      bobSeed: Math.random() * Math.PI * 2,
    });
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed: number,
    maxLife = 0.5,
  ): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 160) break;
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      const scale0 = 0.55 + Math.random() * 0.9;
      mesh.scale.setScalar(scale0);
      mesh.position.set(x, y, z);
      this.dynamicGroup.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 1.5 + Math.random() * speed * 0.75,
        vz: Math.sin(a) * spd,
        life: maxLife * (0.65 + Math.random() * 0.55),
        maxLife,
        gravity: 14,
        scale0,
        grow: -0.6,
      });
    }
  }

  private spawnShockwave(x: number, z: number, colorHex: number, maxRadius: number): void {
    const geo = new THREE.RingGeometry(0.65, 1.0, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.14, z);
    this.dynamicGroup.add(mesh);
    this.shockwaves.push({ mesh, life: 0.42, maxLife: 0.42, maxRadius });
  }

  private spawnDecal(x: number, z: number, size: number, texture: THREE.CanvasTexture, opacity = 0.78, life = 16): void {
    if (this.decals.length >= 28) {
      const oldest = this.decals.shift()!;
      this.dynamicGroup.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(this.decalGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.random() * Math.PI * 2;
    mesh.scale.setScalar(size);
    mesh.position.set(x, 0.03, z);
    this.dynamicGroup.add(mesh);
    this.decals.push({ mesh, life, maxLife: life, baseOpacity: opacity });
  }

  private spawnAcidPool(x: number, z: number, radius = 2.6, life = 6.5): void {
    if (this.acidPools.length >= 8) {
      const oldest = this.acidPools.shift()!;
      this.dynamicGroup.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      map: this.textures.acidPoolTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(this.decalGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.setScalar(radius * 2);
    mesh.position.set(x, 0.04, z);
    this.dynamicGroup.add(mesh);
    this.acidPools.push({ mesh, x, z, radius, life, maxLife: life, dmgTimer: 0.15 });
    this.sound.playAcidSplash();
  }

  private ejectShellCasing(): void {
    if (this.shells.length >= 24) {
      const old = this.shells.shift()!;
      this.dynamicGroup.remove(old.mesh);
    }
    const rightX = Math.cos(this.playerAngle);
    const rightZ = -Math.sin(this.playerAngle);
    const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
    mesh.position.set(this.playerX + rightX * 0.42, 1.24, this.playerZ + rightZ * 0.42);
    this.dynamicGroup.add(mesh);
    this.shells.push({
      mesh,
      vx: rightX * (2.6 + Math.random() * 1.4) + (Math.random() - 0.5),
      vy: 2.8 + Math.random() * 1.6,
      vz: rightZ * (2.6 + Math.random() * 1.4) + (Math.random() - 0.5),
      rx: (Math.random() - 0.5) * 18,
      rz: (Math.random() - 0.5) * 18,
      life: 2.6,
      bounced: false,
    });
  }

  private triggerExplosion(x: number, z: number, radius: number, damage: number, isToxic = false): void {
    this.sound.playExplosion();
    this.shakeIntensity = Math.min(1.0, this.shakeIntensity + (isToxic ? 0.55 : 0.8));
    this.spawnShockwave(x, z, isToxic ? 0xa3e635 : 0xff8c2b, radius);
    this.spawnDecal(
      x,
      z,
      radius * 1.05,
      isToxic ? this.textures.acidPoolTex : this.textures.scorchDecal,
      isToxic ? 0.72 : 0.85,
      isToxic ? 12 : 20,
    );
    this.spawnBurst(x, 0.6, z, isToxic ? 0x9ae635 : 0xffaa33, 20, 9.5, 0.65);
    this.spawnBurst(x, 0.9, z, isToxic ? 0x4d7c0f : 0xef4444, 14, 7.5, 0.55);

    for (const zmb of this.zombies) {
      if (!zmb.alive) continue;
      const dx = zmb.x - x;
      const dz = zmb.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist <= radius + zmb.radius) {
        const falloff = 1 - Math.min(0.65, dist / (radius + zmb.radius));
        const nx = dist > 0.01 ? dx / dist : 1;
        const nz = dist > 0.01 ? dz / dist : 0;
        this.damageZombie(zmb, damage * falloff, nx * 10, nz * 10, true);
      }
    }

    // Hurt player if caught in toxic exploder blast
    if (isToxic) {
      const pd = Math.hypot(this.playerX - x, this.playerZ - z);
      if (pd <= radius) {
        const mult = 1 - (pd / radius) * 0.5;
        this.damagePlayer(Math.round(28 * mult));
      }
    }
  }

  private damageZombie(zmb: ZombieEntity, amount: number, kx: number, kz: number, fromBlast = false): void {
    if (!zmb.alive) return;
    zmb.hp -= amount;
    zmb.hitFlashTimer = 0.11;
    const resist = 1 - ZOMBIE_SPECS[zmb.kind].knockbackResist;
    zmb.vx += kx * resist;
    zmb.vz += kz * resist;

    if (!fromBlast) {
      this.shotsHit++;
      this.sound.playZombieHit();
    }

    if (zmb.hp <= 0) {
      zmb.alive = false;
      const spec = ZOMBIE_SPECS[zmb.kind];
      this.kills++;
      this.score += spec.score;
      this.scrap += spec.scrap;
      this.sound.playZombieDeath();
      this.spawnBurst(
        zmb.x,
        1.0,
        zmb.z,
        zmb.kind === 'exploder' || zmb.kind === 'spitter' ? 0xa3e635 : 0x991b1b,
        zmb.kind === 'alpha' ? 26 : 12,
        zmb.kind === 'alpha' ? 7.8 : 5.2,
        0.55,
      );
      this.spawnDecal(
        zmb.x,
        zmb.z,
        zmb.kind === 'alpha' ? 3.2 : 1.7,
        zmb.kind === 'spitter' ? this.textures.acidPoolTex : this.textures.splatterDecal,
        0.65,
        14,
      );

      if (zmb.kind === 'exploder') {
        this.triggerExplosion(zmb.x, zmb.z, 5.2, 165, true);
        this.dynamicGroup.remove(zmb.rig.root);
      } else {
        if (zmb.kind === 'alpha') {
          this.shakeIntensity = Math.min(1.0, this.shakeIntensity + 0.75);
          this.spawnShockwave(zmb.x, zmb.z, 0xff5a1f, 7.2);
          this.spawnPickup(zmb.x - 0.8, zmb.z, 'medkit');
          this.spawnPickup(zmb.x + 0.8, zmb.z, 'overcharge');
          this.showBanner('Chefe Alfa derrotado!', 2.6);
        } else if (Math.random() < (zmb.kind === 'brute' ? 0.65 : 0.16)) {
          this.spawnPickup(zmb.x, zmb.z);
        }
        // Start fall-back death animation instead of popping out instantly
        zmb.rig.hpBarBg.visible = false;
        this.dyingZombies.push({
          rig: zmb.rig,
          age: 0,
          maxAge: 0.72,
          fallDir: Math.random() > 0.4 ? -1 : 1,
        });
      }
    } else if (zmb.kind !== 'alpha') {
      zmb.rig.hpBarBg.visible = true;
      const ratio = Math.max(0.01, zmb.hp / zmb.maxHp);
      zmb.rig.hpBarFill.scale.x = ratio;
      const barInnerW = zmb.kind === 'brute' ? 1.09 : 0.76;
      zmb.rig.hpBarFill.position.x = -(1 - ratio) * barInnerW * 0.5;
    }
  }

  private damagePlayer(amount: number): void {
    if (this.invulnTimer > 0 || this.phase !== 'playing') return;
    this.invulnTimer = 0.35;
    this.hitFlash = 0.85;
    this.shakeIntensity = Math.min(1.0, this.shakeIntensity + 0.45);
    this.sound.playPlayerHurt();

    let remaining = amount;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, remaining);
      this.shield -= absorbed;
      remaining -= absorbed;
    }
    this.hp = Math.max(0, this.hp - remaining);

    if (this.hp <= 0) {
      this.finishGame();
    }
  }

  private finishGame(): void {
    this.phase = 'gameover';
    this.shopOpen = false;
    this.mouseDown = false;
    this.touchFiring = false;
    this.totalKillsAllTime += this.kills;
    this.sound.setAmbienceActive(false);
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewRecord = true;
    }
    if (this.wave > this.bestWave) {
      this.bestWave = this.wave;
    }
    this.persistPrefs();
    this.pushHud(true);
  }

  private persistPrefs(): void {
    saveStats({
      bestScore: this.bestScore,
      bestWave: this.bestWave,
      totalKills: this.totalKillsAllTime,
      muted: this.sound.isMuted(),
      cameraMode: this.cameraMode,
    });
  }

  private clampToArenaAndObstacles(x: number, z: number, radius: number): { x: number; z: number } {
    let rx = x;
    let rz = z;
    // Arena circular boundary
    const maxR = ARENA_RADIUS - radius;
    const dist = Math.hypot(rx, rz);
    if (dist > maxR && dist > 0.0001) {
      rx = (rx / dist) * maxR;
      rz = (rz / dist) * maxR;
    }

    // Resolve against props
    for (const obs of this.obstacles) {
      if (obs.kind === 'circle') {
        const dx = rx - obs.x;
        const dz = rz - obs.z;
        const d = Math.hypot(dx, dz);
        const minD = obs.radius + radius;
        if (d < minD && d > 0.0001) {
          rx = obs.x + (dx / d) * minD;
          rz = obs.z + (dz / d) * minD;
        }
      } else {
        const rot = obs.rotY ?? 0;
        const cos = Math.cos(-rot);
        const sin = Math.sin(-rot);
        const dx = rx - obs.x;
        const dz = rz - obs.z;
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        const hw = obs.halfW ?? 1;
        const hd = obs.halfD ?? 1;
        const cx = Math.max(-hw, Math.min(hw, lx));
        const cz = Math.max(-hd, Math.min(hd, lz));
        const ex = lx - cx;
        const ez = lz - cz;
        const dSq = ex * ex + ez * ez;
        if (dSq < radius * radius) {
          const d = Math.sqrt(dSq);
          let pushX = 0;
          let pushZ = 0;
          if (d > 0.0001) {
            pushX = (ex / d) * (radius - d);
            pushZ = (ez / d) * (radius - d);
          } else {
            const ox = hw - Math.abs(lx);
            const oz = hd - Math.abs(lz);
            if (ox < oz) pushX = lx >= 0 ? ox + radius : -(ox + radius);
            else pushZ = lz >= 0 ? oz + radius : -(oz + radius);
          }
          const wCos = Math.cos(rot);
          const wSin = Math.sin(rot);
          rx += pushX * wCos - pushZ * wSin;
          rz += pushX * wSin + pushZ * wCos;
        }
      }
    }
    return { x: rx, z: rz };
  }

  private fireActiveWeapon(): void {
    const spec = WEAPONS[this.activeWeapon];
    if (this.reloading || this.fireCooldown > 0) return;

    if (this.magAmmo[this.activeWeapon] <= 0) {
      this.triggerReload();
      return;
    }

    this.magAmmo[this.activeWeapon]--;
    const rateMult = this.overchargeLeft > 0 ? 1.4 : 1.0;
    this.fireCooldown = 1 / (spec.fireRate * rateMult);
    this.muzzleFlashTimer = 0.055;
    this.shakeIntensity = Math.min(1.0, this.shakeIntensity + spec.shake);
    this.sound.playShoot(this.activeWeapon);

    // Compute world muzzle position
    this.playerRig.root.updateMatrixWorld(true);
    this.playerRig.muzzlePoint.getWorldPosition(_vec3A);

    this.muzzleLight.color.setHex(spec.muzzleColor);
    this.muzzleLight.position.copy(_vec3A);
    this.muzzleLight.intensity = 18;
    (this.playerRig.muzzleFlash.material as THREE.MeshBasicMaterial).color.setHex(spec.muzzleColor);
    this.playerRig.muzzleFlash.visible = true;
    this.playerRig.muzzleFlash.scale.setScalar(0.8 + Math.random() * 0.65);

    const dmgMult = (1 + this.damageLevel * 0.22) * (this.overchargeLeft > 0 ? 2.0 : 1.0);
    const bulletMat = new THREE.MeshBasicMaterial({ color: spec.tracerColor });

    for (let i = 0; i < spec.pellets; i++) {
      this.shotsFired++;
      const angle = this.playerAngle + (Math.random() - 0.5) * spec.spread;
      const vx = Math.sin(angle) * spec.bulletSpeed;
      const vz = Math.cos(angle) * spec.bulletSpeed;

      const mesh = new THREE.Mesh(this.bulletGeo, bulletMat);
      mesh.position.set(_vec3A.x, 1.18, _vec3A.z);
      mesh.rotation.y = angle;
      this.dynamicGroup.add(mesh);

      this.bullets.push({
        mesh,
        x: _vec3A.x,
        y: 1.18,
        z: _vec3A.z,
        vx,
        vz,
        life: spec.range / spec.bulletSpeed,
        damage: spec.damage * dmgMult,
        knockback: spec.knockback,
        fromTurret: false,
      });
    }

    this.ejectShellCasing();

    if (this.magAmmo[this.activeWeapon] <= 0) {
      this.triggerReload();
    }
  }

  private updateAim(): void {
    if (this.touchFiring || Math.hypot(this.touchAimX, this.touchAimZ) > 0.15) {
      this.playerAngle = Math.atan2(this.touchAimX, this.touchAimZ);
      this.aimWorldX = this.playerX + Math.sin(this.playerAngle) * 7;
      this.aimWorldZ = this.playerZ + Math.cos(this.playerAngle) * 7;
      return;
    }

    if (!this.mouseInside) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((this.mouseClientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((this.mouseClientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.camera);
    if (_raycaster.ray.intersectPlane(_groundPlane, _vec3B)) {
      this.aimWorldX = _vec3B.x;
      this.aimWorldZ = _vec3B.z;
      const dx = this.aimWorldX - this.playerX;
      const dz = this.aimWorldZ - this.playerZ;
      if (dx * dx + dz * dz > 0.1) {
        this.playerAngle = Math.atan2(dx, dz);
      }
    }
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;

    // Flicker burning barrels & spawn rising dark smoke plumes
    this.smokeSpawnTimer -= dt;
    const emitSmoke = this.smokeSpawnTimer <= 0 && this.smokePuffs.length < 28;
    if (emitSmoke) this.smokeSpawnTimer = 0.28;

    for (const b of this.burningBarrels) {
      const f = Math.sin(this.elapsed * 11 + b.seed) * 0.16 + Math.sin(this.elapsed * 23 + b.seed) * 0.08;
      b.flameA.scale.set(1.25 + f * 0.6, 1.55 + f * 1.1, 1);
      b.flameB.scale.set(0.85 - f * 0.35, 1.1 + f * 0.85, 1);
      b.light.intensity = 15 + f * 9;

      if (emitSmoke) {
        const smMat = new THREE.SpriteMaterial({
          map: this.textures.smokeSprite,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(smMat);
        sp.position.set(
          b.group.position.x + (Math.random() - 0.5) * 0.3,
          2.1,
          b.group.position.z + (Math.random() - 0.5) * 0.3,
        );
        sp.scale.setScalar(0.9);
        this.dynamicGroup.add(sp);
        this.smokePuffs.push({
          sprite: sp,
          vx: 0.45 + (Math.random() - 0.5) * 0.35,
          vy: 1.7 + Math.random() * 0.8,
          vz: -0.35 + (Math.random() - 0.5) * 0.3,
          life: 2.3,
          maxLife: 2.3,
          baseScale: 0.9,
        });
      }
    }

    // Update smoke puffs (except while paused)
    if (this.phase !== 'paused') {
      for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
        const sm = this.smokePuffs[i];
        sm.life -= dt;
        if (sm.life <= 0) {
          this.dynamicGroup.remove(sm.sprite);
          sm.sprite.material.dispose();
          this.smokePuffs.splice(i, 1);
          continue;
        }
        sm.sprite.position.x += sm.vx * dt;
        sm.sprite.position.y += sm.vy * dt;
        sm.sprite.position.z += sm.vz * dt;
        const p = 1 - sm.life / sm.maxLife;
        sm.sprite.scale.setScalar(sm.baseScale + p * 2.2);
        sm.sprite.material.opacity = (1 - p) * 0.42;
      }

      // Drift twilight embers upward gently
      if (this.emberPoints) {
        const attr = this.emberPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < this.emberSpeeds.length; i++) {
          let ex = this.emberPositions[i * 3] + dt * 0.55;
          let ey = this.emberPositions[i * 3 + 1] + dt * this.emberSpeeds[i];
          const ez = this.emberPositions[i * 3 + 2] + Math.sin(this.elapsed * 0.7 + i) * dt * 0.3;
          if (ey > 11.5) ey = 0.5;
          if (ex > 32) ex = -32;
          this.emberPositions[i * 3] = ex;
          this.emberPositions[i * 3 + 1] = ey;
          this.emberPositions[i * 3 + 2] = ez;
        }
        attr.needsUpdate = true;
      }
    }

    if (this.phase === 'title') {
      // Orbit camera around live dusk quarantine arena
      const orbitA = this.elapsed * 0.18;
      this.camera.position.set(Math.sin(orbitA) * 23, 12.5, Math.cos(orbitA) * 23);
      this.camera.lookAt(0, 1.6, 0);
      this.aimReticle.visible = false;
      this.laserLine.visible = false;
      for (const zmb of this.zombies) {
        zmb.walkPhase += dt * 3.5;
        zmb.rig.leftArm.rotation.x = -0.18 + Math.sin(zmb.walkPhase) * 0.12;
        zmb.rig.rightArm.rotation.x = -0.18 - Math.sin(zmb.walkPhase) * 0.12;
        zmb.rig.headPivot.rotation.y = Math.sin(zmb.walkPhase * 0.4) * 0.16;
        zmb.rig.bodyGroup.rotation.z = Math.sin(zmb.walkPhase * 0.5) * 0.06;
      }
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      return;
    }

    // Active play update
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) this.bannerText = '';
    }
    this.hitFlash = Math.max(0, this.hitFlash - dt * 2.2);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.overchargeLeft = Math.max(0, this.overchargeLeft - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.8);

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.playerRig.muzzleFlash.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    // Reloading
    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        const spec = WEAPONS[this.activeWeapon];
        const needed = spec.magSize - this.magAmmo[this.activeWeapon];
        if (spec.infiniteReserve) {
          this.magAmmo[this.activeWeapon] = spec.magSize;
        } else {
          const take = Math.min(needed, this.reserveAmmo[this.activeWeapon]);
          this.magAmmo[this.activeWeapon] += take;
          this.reserveAmmo[this.activeWeapon] -= take;
        }
      }
    }

    // Movement
    let moveX = this.touchMoveX;
    let moveZ = this.touchMoveZ;
    if (!this.shopOpen) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    }

    const baseSpeed = 8.4 + this.speedLevel * 0.72;
    let moving = false;
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      const dashSpeed = 23.5;
      this.playerX += this.dashDirX * dashSpeed * dt;
      this.playerZ += this.dashDirZ * dashSpeed * dt;
      moving = true;
    } else if (moveX !== 0 || moveZ !== 0) {
      const len = Math.hypot(moveX, moveZ);
      moveX /= len;
      moveZ /= len;
      this.playerX += moveX * baseSpeed * dt;
      this.playerZ += moveZ * baseSpeed * dt;
      moving = true;
    }

    const resolvedPlayer = this.clampToArenaAndObstacles(this.playerX, this.playerZ, PLAYER_RADIUS);
    this.playerX = resolvedPlayer.x;
    this.playerZ = resolvedPlayer.z;

    this.updateAim();

    // Update player rig & animation
    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.root.rotation.y = this.playerAngle;
    this.playerLight.position.set(this.playerX, 2.4, this.playerZ);
    this.playerRig.shieldRing.visible = this.shield > 0;

    if (moving) {
      this.playerWalkPhase += dt * (this.dashTimer > 0 ? 18 : 11);
      const swing = Math.sin(this.playerWalkPhase) * 0.52;
      this.playerRig.leftLeg.rotation.x = swing;
      this.playerRig.rightLeg.rotation.x = -swing;
      this.playerRig.bodyPivot.position.y = Math.abs(Math.cos(this.playerWalkPhase)) * 0.08;
      if (this.dashTimer <= 0 && Math.abs(Math.cos(this.playerWalkPhase)) > 0.92) {
        this.sound.playFootstep();
      }
    } else {
      this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, 0, 10, dt);
      this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, 0, 10, dt);
      this.playerRig.bodyPivot.position.y = THREE.MathUtils.damp(this.playerRig.bodyPivot.position.y, 0, 10, dt);
    }

    // Aim reticle & laser line
    this.aimReticle.visible = !this.shopOpen;
    this.aimReticle.position.set(this.aimWorldX, 0.06, this.aimWorldZ);
    this.laserLine.visible = !this.shopOpen;
    const posAttr = this.laserGeo.getAttribute('position') as THREE.BufferAttribute;
    posAttr.setXYZ(0, this.playerX + Math.sin(this.playerAngle) * 0.65, 1.18, this.playerZ + Math.cos(this.playerAngle) * 0.65);
    posAttr.setXYZ(1, this.aimWorldX, 0.55, this.aimWorldZ);
    posAttr.needsUpdate = true;

    // Firing input
    const wantFire = !this.shopOpen && (this.mouseDown || this.keys.has('Space') || this.touchFiring);
    if (wantFire) {
      const spec = WEAPONS[this.activeWeapon];
      if (spec.auto || !this.semiTriggerConsumed) {
        this.fireActiveWeapon();
        this.semiTriggerConsumed = true;
      }
    } else {
      this.semiTriggerConsumed = false;
    }

    // Wave spawner
    if (this.waveActive) {
      if (this.zombiesToSpawn > 0) {
        this.spawnTimer -= dt;
        const maxAlive = Math.min(34, 12 + this.wave * 3);
        if (this.spawnTimer <= 0 && this.zombies.length < maxAlive) {
          this.spawnWaveZombie();
          this.zombiesToSpawn--;
          this.spawnTimer = Math.max(0.28, 1.15 - this.wave * 0.07);
        }
      } else if (this.zombies.length === 0) {
        this.waveActive = false;
        this.waveCountdown = 5.5;
        this.scrap += 45 + this.wave * 15;
        this.score += this.wave * 250;
        this.showBanner(`Onda ${this.wave} concluída!`, 2.4);
      }
    } else {
      this.waveCountdown -= dt;
      if (this.waveCountdown <= 0) {
        this.startWave(this.wave + 1);
      }
    }

    // Update bullets
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.life -= dt;
      b.mesh.position.set(b.x, b.y, b.z);

      let hit = false;
      // Hit obstacles
      for (const obs of this.obstacles) {
        if (obs.height < 1.15) continue;
        if (Math.hypot(b.x - obs.x, b.z - obs.z) < obs.radius * 0.82) {
          hit = true;
          this.spawnBurst(b.x, b.y, b.z, 0xd6d3d1, 3, 2.8, 0.22);
          break;
        }
      }

      // Hit zombies
      if (!hit) {
        for (const zmb of this.zombies) {
          if (!zmb.alive) continue;
          const dist = Math.hypot(b.x - zmb.x, b.z - zmb.z);
          if (dist <= zmb.radius + 0.28) {
            const len = Math.hypot(b.vx, b.vz) || 1;
            this.damageZombie(zmb, b.damage, (b.vx / len) * b.knockback, (b.vz / len) * b.knockback, b.fromTurret);
            this.spawnBurst(b.x, b.y, b.z, zmb.kind === 'exploder' ? 0xa3e635 : 0xc22727, 4, 3.6, 0.25);
            hit = true;
            break;
          }
        }
      }

      if (hit || b.life <= 0) {
        this.dynamicGroup.remove(b.mesh);
        this.bullets.splice(i, 1);
      }
    }

    // Update grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.x += g.vx * dt;
      g.z += g.vz * dt;
      g.vy -= 18 * dt;
      g.y += g.vy * dt;
      if (g.y < 0.22) {
        g.y = 0.22;
        g.vy = Math.abs(g.vy) * 0.35;
        g.vx *= 0.62;
        g.vz *= 0.62;
      }
      g.mesh.position.set(g.x, g.y, g.z);
      g.mesh.rotation.x += dt * 9;
      g.mesh.rotation.z += dt * 7;
      if (g.fuse <= 0) {
        this.dynamicGroup.remove(g.mesh);
        this.grenades.splice(i, 1);
        this.triggerExplosion(g.x, g.z, 6.2, 260, false);
      }
    }

    // Update auto-turrets
    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const t = this.turrets[i];
      t.life -= dt;
      if (t.muzzleFlashTimer > 0) {
        t.muzzleFlashTimer -= dt;
        if (t.muzzleFlashTimer <= 0) t.rig.muzzleFlash.visible = false;
      }
      if (t.life <= 0) {
        this.spawnBurst(t.x, 0.7, t.z, 0x94a3b8, 10, 4, 0.4);
        this.dynamicGroup.remove(t.rig.root);
        this.turrets.splice(i, 1);
        continue;
      }

      // Find nearest zombie within 18m
      let best: ZombieEntity | null = null;
      let bestD = 18;
      for (const zmb of this.zombies) {
        if (!zmb.alive) continue;
        const d = Math.hypot(zmb.x - t.x, zmb.z - t.z);
        if (d < bestD) {
          bestD = d;
          best = zmb;
        }
      }
      if (best) {
        const targetA = Math.atan2(best.x - t.x, best.z - t.z);
        const diff = Math.atan2(Math.sin(targetA - t.angle), Math.cos(targetA - t.angle));
        t.angle += diff * Math.min(1, dt * 10);
        t.rig.head.rotation.y = t.angle;
        t.fireCooldown -= dt;
        if (t.fireCooldown <= 0 && Math.abs(diff) < 0.35) {
          t.fireCooldown = 0.24;
          t.muzzleFlashTimer = 0.045;
          t.rig.muzzleFlash.visible = true;
          this.sound.playTurretShot();
          t.rig.root.updateMatrixWorld(true);
          t.rig.muzzle.getWorldPosition(_vec3C);
          const mesh = new THREE.Mesh(
            this.bulletGeo,
            new THREE.MeshBasicMaterial({ color: 0x7dd3fc }),
          );
          mesh.position.copy(_vec3C);
          mesh.rotation.y = t.angle;
          this.dynamicGroup.add(mesh);
          this.bullets.push({
            mesh,
            x: _vec3C.x,
            y: _vec3C.y,
            z: _vec3C.z,
            vx: Math.sin(t.angle) * 78,
            vz: Math.cos(t.angle) * 78,
            life: 0.35,
            damage: 24 + this.damageLevel * 5,
            knockback: 1.8,
            fromTurret: true,
          });
        }
      }
    }

    // Update zombies AI, separation, collisions, and animations
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const zmb = this.zombies[i];
      if (!zmb.alive) {
        this.zombies.splice(i, 1);
        continue;
      }

      const dxP = this.playerX - zmb.x;
      const dzP = this.playerZ - zmb.z;
      const distP = Math.hypot(dxP, dzP) || 0.001;
      const dirX = dxP / distP;
      const dirZ = dzP / distP;

      zmb.angle = Math.atan2(dirX, dirZ);

      // Periodic ambient growls when close
      zmb.growlTimer -= dt;
      if (zmb.growlTimer <= 0 && distP < 18) {
        this.sound.playZombieGrowl(zmb.kind);
        zmb.growlTimer = 2.8 + Math.random() * 5.2;
      }

      // Move toward player + decay knockback velocity
      zmb.vx = THREE.MathUtils.damp(zmb.vx, 0, 8, dt);
      zmb.vz = THREE.MathUtils.damp(zmb.vz, 0, 8, dt);

      if (zmb.kind === 'spitter') {
        // Maintain tactical ranged distance
        if (distP > 11.5) {
          zmb.x += (dirX * zmb.speed + zmb.vx) * dt;
          zmb.z += (dirZ * zmb.speed + zmb.vz) * dt;
        } else if (distP < 6.5) {
          zmb.x += (-dirX * zmb.speed * 0.6 + zmb.vx) * dt;
          zmb.z += (-dirZ * zmb.speed * 0.6 + zmb.vz) * dt;
        } else {
          zmb.x += zmb.vx * dt;
          zmb.z += zmb.vz * dt;
        }
      } else if (distP > zmb.attackRange * 0.72) {
        zmb.x += (dirX * zmb.speed + zmb.vx) * dt;
        zmb.z += (dirZ * zmb.speed + zmb.vz) * dt;
      } else {
        zmb.x += zmb.vx * dt;
        zmb.z += zmb.vz * dt;
      }

      // Soft separation between nearby zombies
      for (let j = i - 1; j >= 0; j--) {
        const other = this.zombies[j];
        if (!other.alive) continue;
        const sx = zmb.x - other.x;
        const sz = zmb.z - other.z;
        const d = Math.hypot(sx, sz);
        const minD = zmb.radius + other.radius + 0.1;
        if (d < minD && d > 0.001) {
          const push = (minD - d) * 0.45;
          const nx = sx / d;
          const nz = sz / d;
          zmb.x += nx * push;
          zmb.z += nz * push;
          other.x -= nx * push;
          other.z -= nz * push;
        }
      }

      const resolvedZ = this.clampToArenaAndObstacles(zmb.x, zmb.z, zmb.radius);
      zmb.x = resolvedZ.x;
      zmb.z = resolvedZ.z;

      // Exploder pulsing warning & fuse beep when close
      if (zmb.kind === 'exploder' && zmb.rig.glowMesh) {
        const pulse = 1 + Math.sin(this.elapsed * (distP < 5.5 ? 20 : 8)) * 0.16;
        zmb.rig.glowMesh.scale.setScalar(pulse);
        if (distP < 5.0 && !zmb.fuseTriggered) {
          zmb.fuseTriggered = true;
          this.sound.playExploderFuse();
        }
      } else if (zmb.kind === 'alpha' && zmb.rig.glowMesh) {
        zmb.rig.glowMesh.rotation.y += dt * 2.5;
      }

      // Attack player
      zmb.attackTimer = Math.max(0, zmb.attackTimer - dt);
      zmb.lungeTimer = Math.max(0, zmb.lungeTimer - dt);

      if (zmb.kind === 'spitter') {
        if (distP <= zmb.attackRange && zmb.attackTimer <= 0) {
          zmb.attackTimer = zmb.attackCooldown;
          zmb.lungeTimer = 0.28;
          this.sound.playSpitterWindup();
          // Launch arcing acid glob toward player's current spot
          const flightTime = Math.max(0.45, Math.min(1.05, distP / 14));
          const mesh = new THREE.Mesh(this.acidGlobGeo, this.acidGlobMat);
          mesh.position.set(zmb.x, 1.35, zmb.z);
          this.dynamicGroup.add(mesh);
          this.acidGlobs.push({
            mesh,
            x: zmb.x,
            y: 1.35,
            z: zmb.z,
            vx: dxP / flightTime,
            vz: dzP / flightTime,
            vy: (0.12 - 1.35 + 0.5 * 14 * flightTime * flightTime) / flightTime,
          });
        }
      } else if (distP <= zmb.attackRange + PLAYER_RADIUS * 0.5 && zmb.attackTimer <= 0) {
        if (zmb.kind === 'exploder') {
          this.damageZombie(zmb, 9999, 0, 0, true);
          continue;
        }
        zmb.attackTimer = zmb.attackCooldown;
        zmb.lungeTimer = 0.28;
        this.damagePlayer(zmb.damage);
        if (zmb.kind === 'alpha') {
          this.sound.playBossRoar();
          this.shakeIntensity = Math.min(1.0, this.shakeIntensity + 0.5);
          this.spawnShockwave(zmb.x, zmb.z, 0xff5a1f, 4.4);
        }
      }

      // Animate zombie with articulated head & attack lunge
      zmb.walkPhase += dt * (zmb.speed * 2.4);
      const legSwing = Math.sin(zmb.walkPhase) * 0.5;
      const lungeLean = zmb.lungeTimer > 0 ? Math.sin((zmb.lungeTimer / 0.28) * Math.PI) * 0.42 : 0;
      zmb.rig.leftLeg.rotation.x = legSwing;
      zmb.rig.rightLeg.rotation.x = -legSwing;
      zmb.rig.leftArm.rotation.x = -0.22 + Math.sin(zmb.walkPhase * 0.9) * 0.16 - lungeLean * 1.4;
      zmb.rig.rightArm.rotation.x = -0.22 - Math.sin(zmb.walkPhase * 0.9) * 0.16 - lungeLean * 1.4;
      zmb.rig.headPivot.rotation.y = Math.sin(zmb.walkPhase * 0.5) * 0.18;
      zmb.rig.headPivot.rotation.x = Math.sin(zmb.walkPhase * 0.7) * 0.08 + lungeLean * 0.4;
      zmb.rig.bodyGroup.rotation.x = lungeLean * 0.55;
      zmb.rig.bodyGroup.rotation.z = Math.sin(zmb.walkPhase * 0.5) * 0.07;
      zmb.rig.root.position.set(zmb.x, 0, zmb.z);
      zmb.rig.root.rotation.y = zmb.angle;

      // Billboard HP bar toward camera
      if (zmb.rig.hpBarBg.visible) {
        zmb.rig.hpBarBg.lookAt(this.camera.position);
      }

      // Hit flash tint
      if (zmb.hitFlashTimer > 0) {
        zmb.hitFlashTimer -= dt;
        const flashColor = zmb.hitFlashTimer > 0.05 ? _whiteFlash : _hitRed;
        for (const m of zmb.rig.bodyMaterials) m.color.copy(flashColor);
      } else {
        for (let m = 0; m < zmb.rig.bodyMaterials.length; m++) {
          zmb.rig.bodyMaterials[m].color.copy(zmb.rig.baseColors[m]);
        }
      }
    }

    // Update fall-back death animations
    for (let i = this.dyingZombies.length - 1; i >= 0; i--) {
      const dz = this.dyingZombies[i];
      dz.age += dt;
      if (dz.age >= dz.maxAge) {
        this.dynamicGroup.remove(dz.rig.root);
        this.dyingZombies.splice(i, 1);
        continue;
      }
      const p = dz.age / dz.maxAge;
      const tilt = Math.min(1, p * 2.1);
      dz.rig.bodyGroup.rotation.x = dz.fallDir * tilt * (Math.PI * 0.48);
      if (p > 0.5) {
        dz.rig.root.position.y = -((p - 0.5) / 0.5) * 0.9;
      }
    }

    // Update spitter acid globs
    for (let i = this.acidGlobs.length - 1; i >= 0; i--) {
      const ag = this.acidGlobs[i];
      ag.x += ag.vx * dt;
      ag.z += ag.vz * dt;
      ag.vy -= 14 * dt;
      ag.y += ag.vy * dt;
      ag.mesh.position.set(ag.x, ag.y, ag.z);
      if (ag.y <= 0.14) {
        this.dynamicGroup.remove(ag.mesh);
        this.acidGlobs.splice(i, 1);
        this.spawnAcidPool(ag.x, ag.z, 2.5, 6.2);
        this.spawnBurst(ag.x, 0.2, ag.z, 0xa3e635, 8, 4.2, 0.4);
      }
    }

    // Update bubbling acid pools
    for (let i = this.acidPools.length - 1; i >= 0; i--) {
      const ap = this.acidPools[i];
      ap.life -= dt;
      if (ap.life <= 0) {
        this.dynamicGroup.remove(ap.mesh);
        (ap.mesh.material as THREE.Material).dispose();
        this.acidPools.splice(i, 1);
        continue;
      }
      const fade = Math.min(1, ap.life / 1.2);
      (ap.mesh.material as THREE.MeshBasicMaterial).opacity = fade * 0.85;
      ap.dmgTimer -= dt;
      if (Math.hypot(this.playerX - ap.x, this.playerZ - ap.z) <= ap.radius && ap.dmgTimer <= 0) {
        ap.dmgTimer = 0.55;
        this.damagePlayer(9);
      }
    }

    // Update fading ground decals
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const dc = this.decals[i];
      dc.life -= dt;
      if (dc.life <= 0) {
        this.dynamicGroup.remove(dc.mesh);
        (dc.mesh.material as THREE.Material).dispose();
        this.decals.splice(i, 1);
        continue;
      }
      if (dc.life < 3.0) {
        (dc.mesh.material as THREE.MeshBasicMaterial).opacity = (dc.life / 3.0) * dc.baseOpacity;
      }
    }

    // Update ejected brass shell casings
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.life -= dt;
      if (sh.life <= 0) {
        this.dynamicGroup.remove(sh.mesh);
        this.shells.splice(i, 1);
        continue;
      }
      if (sh.mesh.position.y > 0.04 || sh.vy > 0) {
        sh.vy -= 16 * dt;
        sh.mesh.position.x += sh.vx * dt;
        sh.mesh.position.y += sh.vy * dt;
        sh.mesh.position.z += sh.vz * dt;
        sh.mesh.rotation.x += sh.rx * dt;
        sh.mesh.rotation.z += sh.rz * dt;
        if (sh.mesh.position.y <= 0.04) {
          sh.mesh.position.y = 0.04;
          if (!sh.bounced) {
            sh.bounced = true;
            sh.vy = Math.abs(sh.vy) * 0.34;
            sh.vx *= 0.45;
            sh.vz *= 0.45;
            if (Math.random() < 0.45) this.sound.playShellClink();
          } else {
            sh.vy = 0;
            sh.vx = 0;
            sh.vz = 0;
            sh.rx = 0;
            sh.rz = 0;
          }
        }
      }
    }

    // Update pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      const spin = p.mesh.getObjectByName('itemSpin');
      if (spin) {
        spin.rotation.y += dt * 2.3;
        spin.position.y = 0.62 + Math.sin(this.elapsed * 3.5 + p.bobSeed) * 0.1;
      }

      const dx = this.playerX - p.x;
      const dz = this.playerZ - p.z;
      const dist = Math.hypot(dx, dz);
      // Magnetic pull
      if (dist < 4.5 && dist > 0.05) {
        const pull = 7.5 * dt;
        p.x += (dx / dist) * pull;
        p.z += (dz / dist) * pull;
        p.mesh.position.set(p.x, 0, p.z);
      }

      if (dist < 1.25) {
        this.sound.playPickup();
        if (p.kind === 'medkit') this.hp = Math.min(this.maxHp, this.hp + 32);
        else if (p.kind === 'shield') this.shield = Math.min(this.maxShield, this.shield + 35);
        else if (p.kind === 'overcharge') this.overchargeLeft = 8.5;
        else if (p.kind === 'grenade') this.grenadesCount++;
        else if (p.kind === 'ammo') {
          for (const id of WEAPON_ORDER) {
            if (!WEAPONS[id].infiniteReserve) {
              this.reserveAmmo[id] = Math.min(
                WEAPONS[id].reserveMax,
                this.reserveAmmo[id] + WEAPONS[id].magSize * 2,
              );
            }
          }
        }
        this.dynamicGroup.remove(p.mesh);
        this.pickups.splice(i, 1);
      } else if (p.life <= 0) {
        this.dynamicGroup.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.dynamicGroup.remove(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= pt.gravity * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y = Math.max(0.05, pt.mesh.position.y + pt.vy * dt);
      pt.mesh.position.z += pt.vz * dt;
      const t = pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(Math.max(0.05, pt.scale0 * t));
    }

    // Update shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.dynamicGroup.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      const scale = 0.5 + p * sw.maxRadius;
      sw.mesh.scale.setScalar(scale);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
    }

    // Smooth camera follow with damping + subtle screen shake
    const targetPos = _vec3A;
    const targetLook = _vec3B;
    if (this.cameraMode === 'tactical') {
      targetPos.set(this.playerX, 19.5, this.playerZ + 17.5);
      targetLook.set(this.playerX, 0.8, this.playerZ - 1.2);
    } else {
      const backX = -Math.sin(this.playerAngle) * 7.8;
      const backZ = -Math.cos(this.playerAngle) * 7.8;
      targetPos.set(this.playerX + backX, 6.2, this.playerZ + backZ);
      targetLook.set(
        this.playerX + Math.sin(this.playerAngle) * 4.5,
        1.5,
        this.playerZ + Math.cos(this.playerAngle) * 4.5,
      );
    }

    this.camCurrentPos.x = THREE.MathUtils.damp(this.camCurrentPos.x, targetPos.x, 7, dt);
    this.camCurrentPos.y = THREE.MathUtils.damp(this.camCurrentPos.y, targetPos.y, 7, dt);
    this.camCurrentPos.z = THREE.MathUtils.damp(this.camCurrentPos.z, targetPos.z, 7, dt);
    this.camCurrentLook.x = THREE.MathUtils.damp(this.camCurrentLook.x, targetLook.x, 9, dt);
    this.camCurrentLook.y = THREE.MathUtils.damp(this.camCurrentLook.y, targetLook.y, 9, dt);
    this.camCurrentLook.z = THREE.MathUtils.damp(this.camCurrentLook.z, targetLook.z, 9, dt);

    const sx = (Math.random() - 0.5) * this.shakeIntensity * 0.9;
    const sy = (Math.random() - 0.5) * this.shakeIntensity * 0.7;
    this.camera.position.set(this.camCurrentPos.x + sx, this.camCurrentPos.y + sy, this.camCurrentPos.z);
    this.camera.lookAt(this.camCurrentLook);
  }

  private pushHud(force = false): void {
    if (!force && this.hudThrottle > 0) return;
    this.hudThrottle = 0.075; // ~13Hz crisp UI updates

    const radar: RadarBlip[] = [];
    let bossName = '';
    let bossHp = 0;
    let bossMaxHp = 0;
    for (const zmb of this.zombies) {
      if (!zmb.alive) continue;
      if (zmb.kind === 'alpha') {
        bossName = ZOMBIE_SPECS.alpha.name;
        bossHp = Math.max(0, Math.ceil(zmb.hp));
        bossMaxHp = zmb.maxHp;
      }
      const dx = (zmb.x - this.playerX) / RADAR_RANGE;
      const dz = (zmb.z - this.playerZ) / RADAR_RANGE;
      if (dx * dx + dz * dz <= 1) {
        radar.push({
          dx,
          dz,
          kind:
            zmb.kind === 'alpha'
              ? 'alpha'
              : zmb.kind === 'brute'
                ? 'brute'
                : zmb.kind === 'spitter'
                  ? 'spitter'
                  : zmb.kind === 'exploder'
                    ? 'exploder'
                    : 'zombie',
        });
      }
    }
    for (const p of this.pickups) {
      const dx = (p.x - this.playerX) / RADAR_RANGE;
      const dz = (p.z - this.playerZ) / RADAR_RANGE;
      if (dx * dx + dz * dz <= 1) {
        radar.push({ dx, dz, kind: 'pickup' });
      }
    }
    for (const t of this.turrets) {
      const dx = (t.x - this.playerX) / RADAR_RANGE;
      const dz = (t.z - this.playerZ) / RADAR_RANGE;
      if (dx * dx + dz * dz <= 1) {
        radar.push({ dx, dz, kind: 'turret' });
      }
    }

    this.onHudUpdate({
      phase: this.phase,
      cameraMode: this.cameraMode,
      muted: this.sound.isMuted(),
      wave: this.wave,
      waveActive: this.waveActive,
      waveCountdown: Math.max(0, this.waveCountdown),
      zombiesRemaining: this.zombiesToSpawn + this.zombies.length,
      zombiesTotalInWave: this.zombiesTotalInWave,
      score: this.score,
      scrap: this.scrap,
      kills: this.kills,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      shield: Math.ceil(this.shield),
      maxShield: this.maxShield,
      grenades: this.grenadesCount,
      activeTurrets: this.turrets.length,
      maxTurrets: MAX_TURRETS,
      activeWeapon: this.activeWeapon,
      reloading: this.reloading,
      reloadProgress: this.reloading ? 1 - Math.max(0, this.reloadTimer / this.reloadDuration) : 1,
      dashReadyRatio: this.dashCooldown <= 0 ? 1 : 1 - this.dashCooldown / 1.35,
      overchargeLeft: this.overchargeLeft,
      damageLevel: this.damageLevel,
      speedLevel: this.speedLevel,
      weapons: WEAPON_ORDER.map((id) => ({
        id,
        unlocked: this.unlockedWeapons[id],
        mag: this.magAmmo[id],
        magSize: WEAPONS[id].magSize,
        reserve: this.reserveAmmo[id],
        infinite: WEAPONS[id].infiniteReserve,
        unlockCost: WEAPONS[id].unlockCost,
      })),
      upgradeCosts: this.getUpgradeCosts(),
      bannerText: this.bannerText,
      hitFlash: this.hitFlash,
      bestScore: Math.max(this.bestScore, this.score),
      bestWave: Math.max(this.bestWave, this.wave),
      totalKillsAllTime: this.totalKillsAllTime + (this.phase === 'gameover' ? 0 : this.kills),
      isNewRecord: this.isNewRecord,
      radar,
      playerAngle: this.playerAngle,
      shopOpen: this.shopOpen,
      webglError: this.webglError,
      bossName,
      bossHp,
      bossMaxHp,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed || this.webglError) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);

    this.hudThrottle -= dt;
    this.pushHud(false);

    this.scheduleNextFrame();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);
    if (e.repeat) return;

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.shopOpen) {
        this.shopOpen = false;
        this.pushHud(true);
      } else {
        this.togglePause();
      }
    } else if (e.code === 'KeyR') {
      this.triggerReload();
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      this.triggerDash();
    } else if (e.code === 'KeyG') {
      this.throwGrenade();
    } else if (e.code === 'KeyT') {
      this.deployTurret();
    } else if (e.code === 'KeyB') {
      this.toggleShop();
    } else if (e.code === 'KeyC') {
      this.toggleCameraMode();
    } else if (e.code === 'KeyM') {
      this.toggleMute();
    } else if (e.code === 'Digit1') {
      this.selectWeapon('pistol');
    } else if (e.code === 'Digit2') {
      this.selectWeapon('shotgun');
    } else if (e.code === 'Digit3') {
      this.selectWeapon('rifle');
    } else if (e.code === 'Digit4') {
      this.selectWeapon('mg');
    } else if (e.code === 'Enter' && this.phase === 'title') {
      this.startNewGame();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.mouseClientX = e.clientX;
    this.mouseClientY = e.clientY;
    this.mouseInside = true;
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.target !== this.renderer.domElement) return;
    this.sound.unlock();
    this.mouseClientX = e.clientX;
    this.mouseClientY = e.clientY;
    this.mouseInside = true;
    if (e.button === 2) {
      this.throwGrenade();
      return;
    }
    if (e.button === 0 && this.phase === 'playing') {
      this.mouseDown = true;
    }
  };

  private onPointerUp = (): void => {
    this.mouseDown = false;
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.phase === 'playing') e.preventDefault();
  };

  private onResize = (): void => {
    if (this.disposed || this.webglError) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.webglError = true;
    this.pushHud(true);
  };

  private onContextRestored = (): void => {
    this.webglError = false;
    this.lastTime = performance.now();
    this.pushHud(true);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('resize', this.onResize);
    if (this.renderer?.domElement) {
      this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
      this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
    }
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('resize', this.onResize);
    if (this.renderer?.domElement) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
      if (this.renderer.domElement.parentNode === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }

    this.sound.dispose();
    if (this.textures) {
      for (const tex of this.textures.disposables) tex.dispose();
    }
    this.bulletGeo.dispose();
    this.particleGeo.dispose();
    this.shellGeo.dispose();
    this.shellMat.dispose();
    this.acidGlobGeo.dispose();
    this.acidGlobMat.dispose();
    this.decalGeo.dispose();
    this.grenadeGeo.dispose();
    this.grenadeMat.dispose();
    this.laserGeo?.dispose();
    if (this.emberPoints) {
      this.emberPoints.geometry.dispose();
      (this.emberPoints.material as THREE.Material).dispose();
    }
    this.renderer?.dispose();
  }
}
