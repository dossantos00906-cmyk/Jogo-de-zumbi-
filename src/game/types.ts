export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type CameraMode = 'tactical' | 'shoulder';

export type WeaponId = 'pistol' | 'shotgun' | 'rifle' | 'mg';

export type ZombieKind = 'walker' | 'runner' | 'brute' | 'exploder' | 'spitter' | 'alpha';

export type PickupKind = 'medkit' | 'ammo' | 'shield' | 'overcharge' | 'grenade';

export interface WeaponSpec {
  id: WeaponId;
  slot: number;
  name: string;
  shortName: string;
  damage: number;
  fireRate: number; // shots per second
  magSize: number;
  reserveMax: number;
  infiniteReserve: boolean;
  reloadTime: number; // seconds
  pellets: number;
  spread: number; // radians
  range: number;
  bulletSpeed: number;
  knockback: number;
  unlockCost: number;
  unlockWave: number;
  muzzleColor: number;
  tracerColor: number;
  shake: number;
  auto: boolean;
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  pistol: {
    id: 'pistol',
    slot: 1,
    name: 'Pistola 9mm',
    shortName: 'Pistola',
    damage: 34,
    fireRate: 4.8,
    magSize: 15,
    reserveMax: 999,
    infiniteReserve: true,
    reloadTime: 1.05,
    pellets: 1,
    spread: 0.025,
    range: 46,
    bulletSpeed: 76,
    knockback: 2.2,
    unlockCost: 0,
    unlockWave: 1,
    muzzleColor: 0xffd180,
    tracerColor: 0xffe4a8,
    shake: 0.07,
    auto: true,
  },
  shotgun: {
    id: 'shotgun',
    slot: 2,
    name: 'Escopeta',
    shortName: 'Escopeta',
    damage: 24,
    fireRate: 1.35,
    magSize: 6,
    reserveMax: 48,
    infiniteReserve: false,
    reloadTime: 1.55,
    pellets: 6,
    spread: 0.24,
    range: 24,
    bulletSpeed: 64,
    knockback: 7.5,
    unlockCost: 140,
    unlockWave: 2,
    muzzleColor: 0xffaa44,
    tracerColor: 0xffcc70,
    shake: 0.26,
    auto: false,
  },
  rifle: {
    id: 'rifle',
    slot: 3,
    name: 'Rifle Tático',
    shortName: 'Rifle',
    damage: 42,
    fireRate: 9.2,
    magSize: 30,
    reserveMax: 180,
    infiniteReserve: false,
    reloadTime: 1.45,
    pellets: 1,
    spread: 0.042,
    range: 56,
    bulletSpeed: 92,
    knockback: 3.1,
    unlockCost: 280,
    unlockWave: 3,
    muzzleColor: 0xffe099,
    tracerColor: 0xffd37d,
    shake: 0.1,
    auto: true,
  },
  mg: {
    id: 'mg',
    slot: 4,
    name: 'Metralhadora',
    shortName: 'Pesada',
    damage: 54,
    fireRate: 13.5,
    magSize: 75,
    reserveMax: 300,
    infiniteReserve: false,
    reloadTime: 2.05,
    pellets: 1,
    spread: 0.075,
    range: 54,
    bulletSpeed: 88,
    knockback: 3.8,
    unlockCost: 480,
    unlockWave: 5,
    muzzleColor: 0xffb84d,
    tracerColor: 0xffbe55,
    shake: 0.13,
    auto: true,
  },
};

export const WEAPON_ORDER: WeaponId[] = ['pistol', 'shotgun', 'rifle', 'mg'];

export interface ZombieSpec {
  kind: ZombieKind;
  name: string;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  attackRange: number;
  attackCooldown: number;
  score: number;
  scrap: number;
  knockbackResist: number;
  scale: number;
}

export const ZOMBIE_SPECS: Record<ZombieKind, ZombieSpec> = {
  walker: {
    kind: 'walker',
    name: 'Errante',
    hp: 80,
    speed: 3.15,
    damage: 14,
    radius: 0.56,
    attackRange: 1.35,
    attackCooldown: 1.0,
    score: 100,
    scrap: 14,
    knockbackResist: 0.15,
    scale: 1.0,
  },
  runner: {
    kind: 'runner',
    name: 'Corredor',
    hp: 55,
    speed: 5.55,
    damage: 11,
    radius: 0.48,
    attackRange: 1.25,
    attackCooldown: 0.72,
    score: 140,
    scrap: 18,
    knockbackResist: 0.05,
    scale: 0.94,
  },
  brute: {
    kind: 'brute',
    name: 'Brutamontes',
    hp: 310,
    speed: 2.35,
    damage: 28,
    radius: 0.88,
    attackRange: 1.85,
    attackCooldown: 1.35,
    score: 320,
    scrap: 42,
    knockbackResist: 0.72,
    scale: 1.36,
  },
  exploder: {
    kind: 'exploder',
    name: 'Explosivo',
    hp: 75,
    speed: 3.7,
    damage: 34,
    radius: 0.62,
    attackRange: 1.9,
    attackCooldown: 0.5,
    score: 210,
    scrap: 28,
    knockbackResist: 0.25,
    scale: 1.08,
  },
  spitter: {
    kind: 'spitter',
    name: 'Cuspidor',
    hp: 95,
    speed: 2.95,
    damage: 16,
    radius: 0.56,
    attackRange: 15.5,
    attackCooldown: 2.9,
    score: 230,
    scrap: 30,
    knockbackResist: 0.2,
    scale: 1.02,
  },
  alpha: {
    kind: 'alpha',
    name: 'Chefe Alfa',
    hp: 1150,
    speed: 2.55,
    damage: 38,
    radius: 1.18,
    attackRange: 2.6,
    attackCooldown: 1.8,
    score: 1200,
    scrap: 140,
    knockbackResist: 0.88,
    scale: 1.72,
  },
};

export interface UpgradeCosts {
  heal: number;
  damage: number;
  speed: number;
  ammo: number;
  grenade: number;
  turret: number;
}

export interface WeaponHudState {
  id: WeaponId;
  unlocked: boolean;
  mag: number;
  magSize: number;
  reserve: number;
  infinite: boolean;
  unlockCost: number;
}

export interface RadarBlip {
  dx: number; // normalized -1..1 relative to radar radius
  dz: number;
  kind: 'zombie' | 'brute' | 'exploder' | 'spitter' | 'alpha' | 'pickup' | 'turret';
}

export interface HudSnapshot {
  phase: GamePhase;
  cameraMode: CameraMode;
  muted: boolean;
  wave: number;
  waveActive: boolean;
  waveCountdown: number;
  zombiesRemaining: number;
  zombiesTotalInWave: number;
  score: number;
  scrap: number;
  kills: number;
  shotsFired: number;
  shotsHit: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  grenades: number;
  activeTurrets: number;
  maxTurrets: number;
  activeWeapon: WeaponId;
  reloading: boolean;
  reloadProgress: number; // 0..1
  dashReadyRatio: number; // 0..1
  overchargeLeft: number; // seconds
  damageLevel: number;
  speedLevel: number;
  weapons: WeaponHudState[];
  upgradeCosts: UpgradeCosts;
  bannerText: string;
  hitFlash: number; // 0..1
  bestScore: number;
  bestWave: number;
  totalKillsAllTime: number;
  isNewRecord: boolean;
  radar: RadarBlip[];
  playerAngle: number;
  shopOpen: boolean;
  webglError: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
}

export interface SavedStats {
  bestScore: number;
  bestWave: number;
  totalKills: number;
  muted: boolean;
  cameraMode: CameraMode;
}
