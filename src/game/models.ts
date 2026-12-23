import * as THREE from 'three';
import type { PickupKind, WeaponId, ZombieKind } from './types';
import type { ProceduralTextureSet } from './textures';

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponPivot: THREE.Group;
  weaponMeshes: Record<WeaponId, THREE.Group>;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  shieldRing: THREE.Mesh;
  contactShadow: THREE.Mesh;
}

export interface ZombieRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  bodyMaterials: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
  eyeMaterial: THREE.MeshStandardMaterial;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  glowMesh?: THREE.Mesh;
}

export interface TurretRig {
  root: THREE.Group;
  head: THREE.Group;
  barrel: THREE.Mesh;
  muzzle: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
}

export interface BurningBarrelProp {
  group: THREE.Group;
  flameA: THREE.Sprite;
  flameB: THREE.Sprite;
  light: THREE.PointLight;
  seed: number;
}

export interface ObstacleCollider {
  x: number;
  z: number;
  radius: number;
  halfW?: number;
  halfD?: number;
  rotY?: number;
  kind: 'box' | 'circle';
  height: number;
}

function createContactShadow(texture: THREE.CanvasTexture, size: number, opacity = 0.48): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  return mesh;
}

function buildWeaponMesh(id: WeaponId): THREE.Group {
  const g = new THREE.Group();
  const gunMetal = new THREE.MeshStandardMaterial({
    color: 0x262b31,
    roughness: 0.34,
    metalness: 0.82,
  });
  const darkPolymer = new THREE.MeshStandardMaterial({
    color: 0x1c1e21,
    roughness: 0.82,
    metalness: 0.08,
  });
  const steelAccent = new THREE.MeshStandardMaterial({
    color: 0x7a838c,
    roughness: 0.28,
    metalness: 0.9,
  });
  const woodStock = new THREE.MeshStandardMaterial({
    color: 0x6b472b,
    roughness: 0.78,
    metalness: 0.05,
  });

  if (id === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.36), gunMetal);
    slide.position.set(0, 0.05, 0.18);
    slide.castShadow = true;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.18, 0.11), darkPolymer);
    grip.position.set(0, -0.05, 0.06);
    grip.rotation.x = 0.25;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.12, 8), steelAccent);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.055, 0.39);
    g.add(slide, grip, barrel);
  } else if (id === 'shotgun') {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.34), woodStock);
    stock.position.set(0, 0.01, -0.1);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.28), gunMetal);
    receiver.position.set(0, 0.04, 0.14);
    receiver.castShadow = true;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.56, 10), steelAccent);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.075, 0.5);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.42, 8), gunMetal);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.015, 0.44);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.095, 0.22), darkPolymer);
    pump.position.set(0, 0.01, 0.46);
    g.add(stock, receiver, barrel, tube, pump);
  } else if (id === 'rifle') {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.28), darkPolymer);
    stock.position.set(0, 0.02, -0.12);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.42), gunMetal);
    body.position.set(0, 0.05, 0.18);
    body.castShadow = true;
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.11, 0.32), darkPolymer);
    handguard.position.set(0, 0.045, 0.48);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 8), steelAccent);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.055, 0.72);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.1), darkPolymer);
    mag.position.set(0, -0.08, 0.26);
    mag.rotation.x = 0.22;
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.18), steelAccent);
    optic.position.set(0, 0.15, 0.18);
    g.add(stock, body, handguard, barrel, mag, optic);
  } else {
    // Heavy MG
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.56), gunMetal);
    body.position.set(0, 0.04, 0.18);
    body.castShadow = true;
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 12), darkPolymer);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(-0.08, -0.08, 0.2);
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.52, 10), steelAccent);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.05, 0.65);
    const barrelTip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.22, 8), gunMetal);
    barrelTip.rotation.x = Math.PI / 2;
    barrelTip.position.set(0, 0.05, 0.96);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.08), darkPolymer);
    handle.position.set(0, 0.17, 0.26);
    g.add(body, drum, shroud, barrelTip, handle);
  }

  return g;
}

export function createPlayerRig(textures: ProceduralTextureSet): PlayerRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x385847,
    roughness: 0.78,
    metalness: 0.06,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0x262b30,
    roughness: 0.65,
    metalness: 0.25,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x2e333a,
    roughness: 0.85,
    metalness: 0.04,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x1a1715,
    roughness: 0.62,
    metalness: 0.12,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd6a580,
    roughness: 0.72,
    metalness: 0.02,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xc97b1e,
    roughness: 0.66,
    metalness: 0.08,
  });
  const packMat = new THREE.MeshStandardMaterial({
    color: 0x5c503a,
    roughness: 0.88,
    metalness: 0.04,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a0,
    emissive: 0xffb84d,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.5,
  });

  // Legs (pivoted at hip)
  const makeLeg = (x: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.74, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 0.24), pantsMat);
    thigh.position.set(0, -0.28, 0);
    thigh.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.22, 0.32), bootMat);
    boot.position.set(0, -0.63, 0.04);
    boot.castShadow = true;
    leg.add(thigh, boot);
    return leg;
  };
  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  bodyPivot.add(leftLeg, rightLeg);

  // Torso + tactical vest
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.32), jacketMat);
  torso.position.set(0, 1.05, 0);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.44, 0.36), vestMat);
  vest.position.set(0, 1.09, 0.01);
  vest.castShadow = true;
  bodyPivot.add(vest);

  // Backpack + med pouch
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.22), packMat);
  backpack.position.set(0, 1.12, -0.26);
  backpack.castShadow = true;
  const medStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.14, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.5 }),
  );
  medStrip.position.set(0, 1.08, -0.38);
  bodyPivot.add(backpack, medStrip);

  // Shoulders & arms aiming forward (+Z)
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.48), jacketMat);
  leftArm.position.set(-0.34, 1.21, 0.22);
  leftArm.rotation.y = 0.42;
  leftArm.castShadow = true;
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.46), jacketMat);
  rightArm.position.set(0.32, 1.2, 0.2);
  rightArm.castShadow = true;
  bodyPivot.add(leftArm, rightArm);

  // Head + tactical cap + headlamp accent
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
  head.position.set(0, 1.56, 0.02);
  head.castShadow = true;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.15, 0.42), capMat);
  cap.position.set(0, 1.72, 0.01);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.045, 0.2), capMat);
  brim.position.set(0, 1.66, 0.22);
  const headlamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.06), visorMat);
  headlamp.position.set(0, 1.73, 0.23);

  // Subtle volumetric-style headlamp light beam cone pointing forward (+Z)
  const beamGeo = new THREE.ConeGeometry(2.3, 9.5, 16, 1, true);
  beamGeo.translate(0, -4.75, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffdf9e,
    transparent: true,
    opacity: 0.075,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.position.set(0, 1.66, 0.26);
  beamMesh.rotation.x = 0.2;
  bodyPivot.add(head, cap, brim, headlamp, beamMesh);

  // Weapon pivot
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.24, 1.18, 0.36);
  bodyPivot.add(weaponPivot);

  const weaponMeshes: Record<WeaponId, THREE.Group> = {
    pistol: buildWeaponMesh('pistol'),
    shotgun: buildWeaponMesh('shotgun'),
    rifle: buildWeaponMesh('rifle'),
    mg: buildWeaponMesh('mg'),
  };
  for (const id of Object.keys(weaponMeshes) as WeaponId[]) {
    weaponMeshes[id].visible = id === 'pistol';
    weaponPivot.add(weaponMeshes[id]);
  }

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.06, 0.78);
  weaponPivot.add(muzzlePoint);

  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 8, 6),
    new THREE.MeshBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  muzzleFlash.visible = false;
  muzzlePoint.add(muzzleFlash);

  // Subtle shield energy ring around player feet (visible only when shield > 0)
  const shieldRing = new THREE.Mesh(
    new THREE.RingGeometry(0.72, 0.82, 28),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  shieldRing.rotation.x = -Math.PI / 2;
  shieldRing.position.y = 0.05;
  shieldRing.visible = false;
  root.add(shieldRing);

  const contactShadow = createContactShadow(textures.contactShadow, 1.55, 0.52);
  root.add(contactShadow);

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    weaponPivot,
    weaponMeshes,
    muzzlePoint,
    muzzleFlash,
    shieldRing,
    contactShadow,
  };
}

export function createZombieRig(kind: ZombieKind, textures: ProceduralTextureSet): ZombieRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const walkerSkins = [0x6f8465, 0x77826c, 0x5f745c, 0x7c8671];
  const walkerShirts = [0x4b5563, 0x524b44, 0x3b4d54, 0x624f4a, 0x454f3f];
  const walkerPants = [0x2b3036, 0x322d29, 0x262c34];
  const pick = (arr: number[]) => arr[Math.floor(Math.random() * arr.length)];

  const palettes: Record<
    ZombieKind,
    { skin: number; shirt: number; pants: number; eye: number; accent?: number; scale: number }
  > = {
    walker: {
      skin: pick(walkerSkins),
      shirt: pick(walkerShirts),
      pants: pick(walkerPants),
      eye: 0xfacc15,
      scale: 0.96 + Math.random() * 0.1,
    },
    runner: { skin: 0x7c6f65, shirt: 0x8a2c2c, pants: 0x232326, eye: 0xff5a36, scale: 0.93 },
    brute: { skin: 0x566854, shirt: 0x333c48, pants: 0x1d2530, eye: 0xff3b30, accent: 0xd9911b, scale: 1.38 },
    exploder: { skin: 0x6a7f4c, shirt: 0x384a28, pants: 0x242a21, eye: 0xc4ff3b, accent: 0xf59e0b, scale: 1.1 },
    spitter: { skin: 0x5b7f6e, shirt: 0x1f4b4a, pants: 0x1b2626, eye: 0x2dd4bf, accent: 0x84cc16, scale: 1.02 },
    alpha: { skin: 0x434d44, shirt: 0x231f24, pants: 0x171418, eye: 0xff2a2a, accent: 0xd97706, scale: 1.72 },
  };

  const p = palettes[kind];
  bodyGroup.scale.setScalar(p.scale);

  const skinMat = new THREE.MeshStandardMaterial({ color: p.skin, roughness: 0.82, metalness: 0.04 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: p.shirt, roughness: 0.9, metalness: 0.02 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: p.pants, roughness: 0.88, metalness: 0.02 });
  const eyeMaterial = new THREE.MeshStandardMaterial({
    color: p.eye,
    emissive: p.eye,
    emissiveIntensity: kind === 'alpha' ? 3.0 : 2.2,
    roughness: 0.2,
  });

  const bodyMaterials: THREE.MeshStandardMaterial[] = [skinMat, shirtMat, pantsMat];
  const baseColors: THREE.Color[] = bodyMaterials.map((m) => m.color.clone());

  // Legs
  const makeLeg = (x: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.72, 0);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.72, 0.22), pantsMat);
    mesh.position.set(0, -0.36, 0);
    mesh.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.28), pantsMat);
    foot.position.set(0, -0.66, 0.04);
    leg.add(mesh, foot);
    return leg;
  };
  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  bodyGroup.add(leftLeg, rightLeg);

  // Torso
  const torsoWidth =
    kind === 'alpha' ? 0.8 : kind === 'brute' ? 0.72 : kind === 'exploder' ? 0.68 : 0.54;
  const torsoDepth =
    kind === 'alpha' ? 0.5 : kind === 'brute' ? 0.44 : kind === 'exploder' ? 0.48 : 0.3;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoWidth, 0.66, torsoDepth), shirtMat);
  torso.position.set(0, 1.05, 0);
  torso.castShadow = true;
  if (kind === 'runner' || kind === 'spitter') torso.rotation.x = 0.22;
  bodyGroup.add(torso);

  let glowMesh: THREE.Mesh | undefined;
  if (kind === 'brute') {
    const armorMat = new THREE.MeshStandardMaterial({
      color: p.accent!,
      roughness: 0.44,
      metalness: 0.42,
    });
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.34, 0.5), armorMat);
    chestPlate.position.set(0, 1.15, 0.02);
    chestPlate.castShadow = true;
    const pauldronsL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.36), armorMat);
    pauldronsL.position.set(-0.46, 1.32, 0.02);
    const pauldronsR = pauldronsL.clone();
    pauldronsR.position.x = 0.46;
    const helmet = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.22, 0.44),
      new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.35, metalness: 0.75 }),
    );
    helmet.position.set(0, 0.36, 0.02);
    bodyGroup.add(chestPlate, pauldronsL, pauldronsR);
    torso.userData.bruteHelmet = helmet;
  } else if (kind === 'exploder') {
    const pustuleMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xef8200,
      emissiveIntensity: 1.9,
      roughness: 0.28,
      metalness: 0.1,
    });
    const sac = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), pustuleMat);
    sac.position.set(0, 1.08, 0.22);
    const sacBack = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), pustuleMat);
    sacBack.position.set(0.22, 1.24, -0.18);
    glowMesh = sac;
    bodyGroup.add(sac, sacBack);
  } else if (kind === 'spitter') {
    const acidMat = new THREE.MeshStandardMaterial({
      color: 0x84cc16,
      emissive: 0x22c55e,
      emissiveIntensity: 1.8,
      roughness: 0.22,
      metalness: 0.15,
    });
    const sacLeft = new THREE.Mesh(new THREE.SphereGeometry(0.18, 9, 7), acidMat);
    sacLeft.position.set(-0.24, 1.28, -0.18);
    const sacRight = new THREE.Mesh(new THREE.SphereGeometry(0.16, 9, 7), acidMat);
    sacRight.position.set(0.22, 1.2, -0.2);
    const throat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.2), acidMat);
    throat.position.set(0, 1.36, 0.16);
    glowMesh = throat;
    bodyGroup.add(sacLeft, sacRight, throat);
  } else if (kind === 'alpha') {
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x1c1e24,
      roughness: 0.3,
      metalness: 0.82,
    });
    const ventMat = new THREE.MeshStandardMaterial({
      color: 0xff5a1f,
      emissive: 0xff2a00,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const breastplate = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.44, 0.56), plateMat);
    breastplate.position.set(0, 1.16, 0.02);
    breastplate.castShadow = true;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), ventMat);
    core.position.set(0, 1.16, 0.32);
    glowMesh = core;

    for (const sx of [-0.52, 0.52]) {
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.42), plateMat);
      shoulder.position.set(sx, 1.38, 0);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 6), plateMat);
      spike.position.set(sx * 1.08, 1.66, 0);
      spike.rotation.z = sx < 0 ? 0.32 : -0.32;
      bodyGroup.add(shoulder, spike);
    }
    bodyGroup.add(breastplate, core);
  }

  // Articulated Head Pivot + glowing eyes
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.38, kind === 'runner' || kind === 'spitter' ? 0.1 : 0.04);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
  head.position.set(0, 0.19, 0);
  head.castShadow = true;
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.22), skinMat);
  jaw.position.set(0, 0.04, 0.1);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.06, 0.04), eyeMaterial);
  eyeL.position.set(-0.09, 0.21, 0.19);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.09;
  headPivot.add(head, jaw, eyeL, eyeR);

  if (kind === 'brute' && torso.userData.bruteHelmet) {
    headPivot.add(torso.userData.bruteHelmet as THREE.Mesh);
  } else if (kind === 'alpha') {
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.42, metalness: 0.5 });
    for (const hx of [-0.18, 0.18]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 6), hornMat);
      horn.position.set(hx, 0.44, 0.06);
      horn.rotation.x = 0.38;
      horn.rotation.z = hx < 0 ? 0.35 : -0.35;
      headPivot.add(horn);
    }
  }
  bodyGroup.add(headPivot);

  // Arms reaching forward with angled forearm silhouette
  const makeArm = (x: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.26, 0.04);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.34), shirtMat);
    upper.position.set(0, 0, 0.15);
    upper.castShadow = true;
    const fore = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.32), skinMat);
    fore.position.set(0, -0.02, 0.44);
    fore.rotation.x = -0.14;
    fore.castShadow = true;
    arm.add(upper, fore);
    return arm;
  };
  const armOffset = torsoWidth * 0.5 + 0.1;
  const leftArm = makeArm(-armOffset);
  const rightArm = makeArm(armOffset);
  bodyGroup.add(leftArm, rightArm);

  // Contact shadow
  const shadow = createContactShadow(textures.contactShadow, 1.35 * p.scale, 0.48);
  root.add(shadow);

  // Floating mini health bar (hidden while full HP, Alpha uses top boss bar)
  const barY = 2.04 * p.scale + 0.18;
  const barW = kind === 'alpha' ? 1.85 : kind === 'brute' ? 1.15 : 0.82;
  const hpBarBg = new THREE.Mesh(
    new THREE.PlaneGeometry(barW, 0.11),
    new THREE.MeshBasicMaterial({ color: 0x0b0e12, transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
  );
  hpBarBg.position.set(0, barY, 0);
  hpBarBg.visible = false;

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(barW - 0.06, 0.06),
    new THREE.MeshBasicMaterial({
      color:
        kind === 'alpha'
          ? 0xff5a1f
          : kind === 'brute'
            ? 0xf59e0b
            : kind === 'spitter'
              ? 0x2dd4bf
              : kind === 'exploder'
                ? 0xa3e635
                : 0xef4444,
      side: THREE.DoubleSide,
    }),
  );
  hpBarFill.position.set(0, 0, 0.01);
  hpBarBg.add(hpBarFill);
  root.add(hpBarBg);

  return {
    root,
    bodyGroup,
    headPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    bodyMaterials,
    baseColors,
    eyeMaterial,
    hpBarBg,
    hpBarFill,
    glowMesh,
  };
}

export function createTurretRig(textures: ProceduralTextureSet): TurretRig {
  const root = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.48, metalness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xd98a1c, roughness: 0.42, metalness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1d2228, roughness: 0.6, metalness: 0.5 });

  // Tripod legs
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.62, 0.11), darkMat);
    leg.position.set(Math.sin(a) * 0.34, 0.28, Math.cos(a) * 0.34);
    leg.rotation.set(Math.cos(a) * 0.42, 0, -Math.sin(a) * 0.42);
    leg.castShadow = true;
    root.add(leg);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.28, 10), baseMat);
  hub.position.y = 0.54;
  hub.castShadow = true;
  root.add(hub);

  const head = new THREE.Group();
  head.position.y = 0.86;
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.52), accentMat);
  housing.castShadow = true;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.68, 10), baseMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, 0.46);
  barrel.castShadow = true;
  const sensor = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.08, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.9 }),
  );
  sensor.position.set(0, 0.16, 0.18);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, 0.84);
  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 6, 6),
    new THREE.MeshBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  muzzleFlash.visible = false;
  muzzle.add(muzzleFlash);

  head.add(housing, barrel, sensor, muzzle);
  root.add(head);
  root.add(createContactShadow(textures.contactShadow, 1.35, 0.45));

  return { root, head, barrel, muzzle, muzzleFlash };
}

export function createPickupMesh(kind: PickupKind): THREE.Group {
  const g = new THREE.Group();
  const baseColor =
    kind === 'medkit'
      ? 0x22c55e
      : kind === 'ammo'
        ? 0xf59e0b
        : kind === 'shield'
          ? 0x38bdf8
          : kind === 'overcharge'
            ? 0xf97316
            : 0xef4444;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.6, 20),
    new THREE.MeshBasicMaterial({
      color: baseColor,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);

  const item = new THREE.Group();
  item.position.y = 0.62;
  item.name = 'itemSpin';

  if (kind === 'medkit') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.42, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42, metalness: 0.1 }),
    );
    const crossMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xaa1111,
      emissiveIntensity: 0.5,
      roughness: 0.4,
    });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.27), crossMat);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.28, 0.27), crossMat);
    item.add(box, c1, c2);
  } else if (kind === 'ammo') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.36, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x4b5c34, roughness: 0.72, metalness: 0.25 }),
    );
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.08, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x995800, emissiveIntensity: 0.45, roughness: 0.3 }),
    );
    item.add(box, strap);
  } else if (kind === 'shield') {
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.24, 0.14, 6),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.7,
        roughness: 0.25,
        metalness: 0.75,
      }),
    );
    plate.rotation.x = Math.PI / 2;
    item.add(plate);
  } else if (kind === 'overcharge') {
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffb347,
        emissive: 0xf97316,
        emissiveIntensity: 1.4,
        roughness: 0.2,
        metalness: 0.6,
      }),
    );
    item.add(core);
  } else {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x3f4a3c, roughness: 0.55, metalness: 0.5 }),
    );
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.035, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xaa2222, emissiveIntensity: 0.6 }),
    );
    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 0.14, 8),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 }),
    );
    pin.position.y = 0.26;
    item.add(body, band, pin);
  }

  g.add(item);
  return g;
}

export function createAbandonedCar(colorHex: number, textures: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();

  const paintMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.42,
    metalness: 0.58,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1b2430,
    roughness: 0.14,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x181a1c, roughness: 0.92, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.28, metalness: 0.88 });
  const bumperMat = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.65, metalness: 0.45 });

  // Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.82, 4.45), paintMat);
  chassis.position.y = 0.72;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  g.add(chassis);

  // Cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 2.35), paintMat);
  cabin.position.set(0, 1.44, -0.18);
  cabin.castShadow = true;
  g.add(cabin);

  // Windows band
  const windows = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.46, 2.05), glassMat);
  windows.position.set(0, 1.44, -0.18);
  g.add(windows);

  // Front/rear bumpers
  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.24, 0.24), bumperMat);
  bumperF.position.set(0, 0.46, 2.26);
  const bumperR = bumperF.clone();
  bumperR.position.z = -2.26;
  g.add(bumperF, bumperR);

  // Headlights & taillights
  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xd9a03b,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });
  const tlMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });
  for (const sx of [-0.72, 0.72]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.08), hlMat);
    hl.position.set(sx, 0.82, 2.23);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.08), tlMat);
    tl.position.set(sx, 0.86, -2.23);
    g.add(hl, tl);
  }

  // 4 wheels
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.32, 10);
  rimGeo.rotateZ(Math.PI / 2);

  for (const wx of [-1.05, 1.05]) {
    for (const wz of [-1.38, 1.38]) {
      const wheel = new THREE.Mesh(wheelGeo, tireMat);
      wheel.position.set(wx, 0.42, wz);
      wheel.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.set(wx, 0.42, wz);
      g.add(wheel, rim);
    }
  }

  // Soft rectangular-ish shadow beneath
  const shadow = createContactShadow(textures.contactShadow, 5.4, 0.56);
  shadow.scale.set(0.68, 1.05, 1);
  g.add(shadow);

  return g;
}

export function createJerseyBarrier(textures: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const concMat = new THREE.MeshStandardMaterial({
    map: textures.concreteBarrier,
    roughness: 0.92,
    metalness: 0.04,
  });
  const hazMat = new THREE.MeshStandardMaterial({
    map: textures.hazardStripe,
    roughness: 0.68,
    metalness: 0.08,
  });

  // Lower wider base + tapered upper wall
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.46, 0.86), concMat);
  base.position.y = 0.23;
  base.castShadow = true;
  base.receiveShadow = true;
  const top = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.72, 0.46), concMat);
  top.position.y = 0.82;
  top.castShadow = true;
  top.receiveShadow = true;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.19, 0.49), hazMat);
  stripe.position.y = 1.02;

  g.add(base, top, stripe);
  return g;
}

export function createSupplyCrate(textures: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    map: textures.crateWood,
    roughness: 0.86,
    metalness: 0.05,
  });
  const cornerMat = new THREE.MeshStandardMaterial({
    color: 0x2b3036,
    roughness: 0.45,
    metalness: 0.65,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.35, 1.55), mat);
  body.position.y = 0.675;
  body.castShadow = true;
  body.receiveShadow = true;
  const band = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 1.6), cornerMat);
  band.position.y = 1.24;
  const bandLow = band.clone();
  bandLow.position.y = 0.12;
  g.add(body, band, bandLow);
  return g;
}

export function createStreetLamp(): THREE.Group {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2e343c, roughness: 0.42, metalness: 0.82 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.55, 8), poleMat);
  base.position.y = 0.275;
  base.castShadow = true;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 6.2, 8), poleMat);
  pole.position.y = 3.35;
  pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), poleMat);
  arm.position.set(0.75, 6.4, 0);
  const fixture = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.34), poleMat);
  fixture.position.set(1.45, 6.32, 0);
  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.08, 0.24),
    new THREE.MeshStandardMaterial({
      color: 0xffe4ad,
      emissive: 0xffb347,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
  );
  bulb.position.set(1.45, 6.22, 0);
  g.add(base, pole, arm, fixture, bulb);
  return g;
}

export function createBurningBarrel(textures: ProceduralTextureSet, seed: number): BurningBarrelProp {
  const group = new THREE.Group();
  const drumMat = new THREE.MeshStandardMaterial({ color: 0x6b3a24, roughness: 0.72, metalness: 0.48 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x2a2623, roughness: 0.5, metalness: 0.7 });

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 1.15, 14), drumMat);
  drum.position.y = 0.575;
  drum.castShadow = true;
  const rimTop = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.035, 6, 14), rimMat);
  rimTop.rotation.x = Math.PI / 2;
  rimTop.position.y = 1.14;
  const rimMid = rimTop.clone();
  rimMid.position.y = 0.62;
  const embers = new THREE.Mesh(
    new THREE.CircleGeometry(0.4, 12),
    new THREE.MeshBasicMaterial({ color: 0xff7722 }),
  );
  embers.rotation.x = -Math.PI / 2;
  embers.position.y = 1.1;

  const spriteMatA = new THREE.SpriteMaterial({
    map: textures.flameSprite,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameA = new THREE.Sprite(spriteMatA);
  flameA.position.y = 1.56;
  flameA.scale.set(1.25, 1.55, 1);

  const spriteMatB = spriteMatA.clone();
  spriteMatB.opacity = 0.75;
  const flameB = new THREE.Sprite(spriteMatB);
  flameB.position.set(0.08, 1.82, 0.05);
  flameB.scale.set(0.85, 1.1, 1);

  const light = new THREE.PointLight(0xff8c38, 16, 14, 2);
  light.position.y = 1.95;

  group.add(drum, rimTop, rimMid, embers, flameA, flameB, light);
  return { group, flameA, flameB, light, seed };
}

export function buildPerimeterForest(
  scene: THREE.Scene,
  arenaRadius: number,
  rngSeed = 42,
): { meshes: THREE.InstancedMesh[] } {
  let s = rngSeed;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const count = 95;
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.8, 7);
  trunkGeo.translate(0, 1.9, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x453528, roughness: 0.95, metalness: 0.02 });

  const crownLowGeo = new THREE.ConeGeometry(2.1, 4.4, 7);
  crownLowGeo.translate(0, 4.5, 0);
  const crownTopGeo = new THREE.ConeGeometry(1.5, 3.8, 7);
  crownTopGeo.translate(0, 6.8, 0);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2c4230, roughness: 0.92, metalness: 0.02 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const crownsLow = new THREE.InstancedMesh(crownLowGeo, foliageMat, count);
  const crownsTop = new THREE.InstancedMesh(crownTopGeo, foliageMat, count);
  trunks.castShadow = false;
  crownsLow.castShadow = false;
  crownsTop.castShadow = false;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let placed = 0;

  for (let i = 0; i < count * 2 && placed < count; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = arenaRadius + 6 + rand() * 34;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    // Leave clearings along the 4 road avenues
    if (Math.abs(x) < 9.5 || Math.abs(z) < 9.5) continue;

    const scale = 0.85 + rand() * 0.42;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale * (0.9 + rand() * 0.25), scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);
    crownsLow.setMatrixAt(placed, dummy.matrix);
    crownsTop.setMatrixAt(placed, dummy.matrix);

    const v = 0.82 + rand() * 0.34;
    tint.setRGB(0.2 * v, 0.33 * v, 0.22 * v);
    crownsLow.setColorAt(placed, tint);
    tint.setRGB(0.24 * v, 0.38 * v, 0.25 * v);
    crownsTop.setColorAt(placed, tint);
    placed++;
  }

  trunks.count = placed;
  crownsLow.count = placed;
  crownsTop.count = placed;
  trunks.computeBoundingSphere();
  crownsLow.computeBoundingSphere();
  crownsTop.computeBoundingSphere();

  scene.add(trunks, crownsLow, crownsTop);
  return { meshes: [trunks, crownsLow, crownsTop] };
}
