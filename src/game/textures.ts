import * as THREE from 'three';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTextureSet {
  groundAsphalt: THREE.CanvasTexture;
  groundAsphaltRoughness: THREE.CanvasTexture;
  terrainSoil: THREE.CanvasTexture;
  concreteBarrier: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  crateWood: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  flameSprite: THREE.CanvasTexture;
  smokeSprite: THREE.CanvasTexture;
  scorchDecal: THREE.CanvasTexture;
  splatterDecal: THREE.CanvasTexture;
  acidPoolTex: THREE.CanvasTexture;
  disposables: THREE.Texture[];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Crossroads asphalt texture (high detail 1024x1024 mapped over the central arena)
  const [roadCanvas, rCtx] = makeCanvas(1024, 1024);
  rCtx.fillStyle = '#31373d';
  rCtx.fillRect(0, 0, 1024, 1024);

  // Subtle earth/moss corners forming sidewalks & lots around the crossroads
  const lotColor = '#3f4539';
  const sideWalkColor = '#5d6368';
  const curbColor = '#747a80';

  const roadHalf = 152;
  const center = 512;
  const sidewalkW = 46;

  // Draw 4 corner sidewalk pads + dirt lots
  const corners = [
    [0, 0, center - roadHalf, center - roadHalf],
    [center + roadHalf, 0, center - roadHalf, center - roadHalf],
    [0, center + roadHalf, center - roadHalf, center - roadHalf],
    [center + roadHalf, center + roadHalf, center - roadHalf, center - roadHalf],
  ];
  for (const [cx, cy, cw, ch] of corners) {
    rCtx.fillStyle = curbColor;
    rCtx.fillRect(cx, cy, cw, ch);
    rCtx.fillStyle = sideWalkColor;
    const pad = 7;
    rCtx.fillRect(cx + (cx === 0 ? 0 : pad), cy + (cy === 0 ? 0 : pad), cw - pad, ch - pad);
    // Dirt/overgrown plaza inside sidewalk
    rCtx.fillStyle = lotColor;
    rCtx.fillRect(
      cx + (cx === 0 ? 0 : sidewalkW),
      cy + (cy === 0 ? 0 : sidewalkW),
      cw - sidewalkW,
      ch - sidewalkW,
    );
  }

  // Asphalt noise speckles & aggregate grain
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const v = 40 + Math.floor(Math.random() * 44);
    rCtx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.28)`;
    const s = Math.random() > 0.7 ? 2 : 1;
    rCtx.fillRect(x, y, s, s);
  }

  // Grass patches on corner lots
  for (let i = 0; i < 550; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const inRoadX = Math.abs(x - center) < roadHalf + sidewalkW;
    const inRoadY = Math.abs(y - center) < roadHalf + sidewalkW;
    if (inRoadX || inRoadY) continue;
    const g = 65 + Math.floor(Math.random() * 35);
    rCtx.fillStyle = `rgba(${g - 10},${g + 4},${g - 20},0.35)`;
    rCtx.beginPath();
    rCtx.arc(x, y, 4 + Math.random() * 16, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Sidewalk expansion joints
  rCtx.strokeStyle = 'rgba(30,34,38,0.45)';
  rCtx.lineWidth = 2;
  for (let p = 0; p < 1024; p += 38) {
    // Horizontal joints on vertical sidewalks
    if (Math.abs(p - center) > roadHalf) {
      rCtx.beginPath();
      rCtx.moveTo(center - roadHalf - sidewalkW, p);
      rCtx.lineTo(center - roadHalf, p);
      rCtx.moveTo(center + roadHalf, p);
      rCtx.lineTo(center + roadHalf + sidewalkW, p);
      rCtx.stroke();

      rCtx.beginPath();
      rCtx.moveTo(p, center - roadHalf - sidewalkW);
      rCtx.lineTo(p, center - roadHalf);
      rCtx.moveTo(p, center + roadHalf);
      rCtx.lineTo(p, center + roadHalf + sidewalkW);
      rCtx.stroke();
    }
  }

  // Faded yellow center lane markings
  rCtx.fillStyle = 'rgba(222, 174, 58, 0.72)';
  for (let d = 16; d < center - roadHalf - 55; d += 44) {
    rCtx.fillRect(center - 4, d, 8, 24);
    rCtx.fillRect(center - 4, 1024 - d - 24, 8, 24);
    rCtx.fillRect(d, center - 4, 24, 8);
    rCtx.fillRect(1024 - d - 24, center - 4, 24, 8);
  }

  // Faded white crosswalk stripes
  rCtx.fillStyle = 'rgba(218, 224, 230, 0.56)';
  for (let s = -roadHalf + 18; s <= roadHalf - 34; s += 26) {
    rCtx.fillRect(center + s, center - roadHalf - 38, 15, 34);
    rCtx.fillRect(center + s, center + roadHalf + 4, 15, 34);
    rCtx.fillRect(center - roadHalf - 38, center + s, 34, 15);
    rCtx.fillRect(center + roadHalf + 4, center + s, 34, 15);
  }

  // Road cracks & wear marks
  rCtx.strokeStyle = 'rgba(18, 21, 25, 0.55)';
  rCtx.lineWidth = 2;
  for (let c = 0; c < 18; c++) {
    let x = Math.random() * 1024;
    let y = Math.random() * 1024;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    for (let step = 0; step < 6; step++) {
      x += (Math.random() - 0.5) * 42;
      y += (Math.random() - 0.5) * 42;
      rCtx.lineTo(x, y);
    }
    rCtx.stroke();
  }

  // Subtle dark grime vignette inside center intersection
  const grime = rCtx.createRadialGradient(center, center, 20, center, center, 190);
  grime.addColorStop(0, 'rgba(18, 20, 22, 0.28)');
  grime.addColorStop(1, 'rgba(18, 20, 22, 0)');
  rCtx.fillStyle = grime;
  rCtx.fillRect(0, 0, 1024, 1024);

  const groundAsphalt = finalizeColorTexture(roadCanvas, maxAnisotropy);

  // 2. Outer terrain soil & dead grass
  const [soilCanvas, sCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#333b2e';
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = Math.random();
    sCtx.fillStyle = shade > 0.55 ? 'rgba(66,76,52,0.45)' : 'rgba(34,38,30,0.45)';
    sCtx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }
  const terrainSoil = finalizeColorTexture(soilCanvas, maxAnisotropy, 18, 18);

  // 3. Weathered concrete barrier texture
  const [concCanvas, cCtx] = makeCanvas(256, 128);
  cCtx.fillStyle = '#8b9094';
  cCtx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 3200; i++) {
    const v = 100 + Math.floor(Math.random() * 75);
    cCtx.fillStyle = `rgba(${v},${v},${v - 2},0.3)`;
    cCtx.fillRect(Math.random() * 256, Math.random() * 128, 2, 2);
  }
  // Base dirt gradient
  const dirt = cCtx.createLinearGradient(0, 75, 0, 128);
  dirt.addColorStop(0, 'rgba(54,48,38,0)');
  dirt.addColorStop(1, 'rgba(42,38,32,0.55)');
  cCtx.fillStyle = dirt;
  cCtx.fillRect(0, 75, 256, 53);
  const concreteBarrier = finalizeColorTexture(concCanvas, maxAnisotropy);

  // 4. Hazard diagonal stripes
  const [hazCanvas, hCtx] = makeCanvas(256, 64);
  hCtx.fillStyle = '#e5a01d';
  hCtx.fillRect(0, 0, 256, 64);
  hCtx.fillStyle = '#1f2328';
  for (let x = -64; x < 320; x += 48) {
    hCtx.beginPath();
    hCtx.moveTo(x, 64);
    hCtx.lineTo(x + 24, 64);
    hCtx.lineTo(x + 56, 0);
    hCtx.lineTo(x + 32, 0);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazardStripe = finalizeColorTexture(hazCanvas, maxAnisotropy, 2, 1);

  // 5. Military wood crate texture
  const [woodCanvas, wCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#6c5a3e';
  wCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    wCtx.fillStyle = y % 64 === 0 ? 'rgba(92,76,50,0.5)' : 'rgba(116,96,66,0.45)';
    wCtx.fillRect(0, y, 256, 30);
    wCtx.fillStyle = 'rgba(30,24,18,0.55)';
    wCtx.fillRect(0, y + 30, 256, 2);
  }
  wCtx.strokeStyle = '#3f3424';
  wCtx.lineWidth = 22;
  wCtx.strokeRect(11, 11, 234, 234);
  wCtx.beginPath();
  wCtx.moveTo(14, 14);
  wCtx.lineTo(242, 242);
  wCtx.stroke();
  const crateWood = finalizeColorTexture(woodCanvas, maxAnisotropy);

  // 6. Soft radial contact shadow
  const [shadCanvas, shCtx] = makeCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(6,8,12,0.68)');
  shGrad.addColorStop(0.55, 'rgba(6,8,12,0.32)');
  shGrad.addColorStop(1, 'rgba(6,8,12,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeColorTexture(shadCanvas, 1);

  // 7. Radial flame glow sprite
  const [flCanvas, flCtx] = makeCanvas(128, 128);
  const flGrad = flCtx.createRadialGradient(64, 72, 4, 64, 64, 58);
  flGrad.addColorStop(0, 'rgba(255,245,190,1)');
  flGrad.addColorStop(0.32, 'rgba(255,168,42,0.92)');
  flGrad.addColorStop(0.68, 'rgba(220,64,18,0.45)');
  flGrad.addColorStop(1, 'rgba(120,20,0,0)');
  flCtx.fillStyle = flGrad;
  flCtx.fillRect(0, 0, 128, 128);
  const flameSprite = finalizeColorTexture(flCanvas, 1);

  // 8. Linear Roughness map for crossroads asphalt (dark = glossy wet puddle, bright = matte dry asphalt/grass)
  const [roughCanvas, rgCtx] = makeCanvas(512, 512);
  rgCtx.fillStyle = '#e6e6e6'; // high roughness (~0.9) base
  rgCtx.fillRect(0, 0, 512, 512);
  // Subtle dry variation grain
  for (let i = 0; i < 4000; i++) {
    const v = 205 + Math.floor(Math.random() * 48);
    rgCtx.fillStyle = `rgb(${v},${v},${v})`;
    rgCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Rain puddles along the crossroads lanes (low roughness ~0.12-0.25)
  const puddles = [
    { x: 236, y: 210, rx: 32, ry: 22 },
    { x: 292, y: 286, rx: 38, ry: 24 },
    { x: 245, y: 365, rx: 28, ry: 18 },
    { x: 145, y: 258, rx: 34, ry: 20 },
    { x: 375, y: 248, rx: 30, ry: 19 },
    { x: 260, y: 120, rx: 26, ry: 22 },
  ];
  for (const pd of puddles) {
    const grad = rgCtx.createRadialGradient(pd.x, pd.y, 4, pd.x, pd.y, Math.max(pd.rx, pd.ry));
    grad.addColorStop(0, 'rgba(26,26,26,0.95)');
    grad.addColorStop(0.6, 'rgba(55,55,55,0.78)');
    grad.addColorStop(1, 'rgba(220,220,220,0)');
    rgCtx.save();
    rgCtx.translate(pd.x, pd.y);
    rgCtx.scale(pd.rx / Math.max(pd.rx, pd.ry), pd.ry / Math.max(pd.rx, pd.ry));
    rgCtx.translate(-pd.x, -pd.y);
    rgCtx.fillStyle = grad;
    rgCtx.beginPath();
    rgCtx.arc(pd.x, pd.y, Math.max(pd.rx, pd.ry), 0, Math.PI * 2);
    rgCtx.fill();
    rgCtx.restore();
  }
  // Keep data texture in linear space (do NOT set SRGBColorSpace)
  const groundAsphaltRoughness = new THREE.CanvasTexture(roughCanvas);
  groundAsphaltRoughness.anisotropy = maxAnisotropy;
  groundAsphaltRoughness.needsUpdate = true;

  // 9. Soft smoke puff sprite
  const [smCanvas, smCtx] = makeCanvas(128, 128);
  const smGrad = smCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  smGrad.addColorStop(0, 'rgba(130,136,144,0.52)');
  smGrad.addColorStop(0.5, 'rgba(72,76,84,0.32)');
  smGrad.addColorStop(1, 'rgba(30,32,36,0)');
  smCtx.fillStyle = smGrad;
  smCtx.fillRect(0, 0, 128, 128);
  const smokeSprite = finalizeColorTexture(smCanvas, 1);

  // 10. Explosion scorch decal
  const [scCanvas, scCtx] = makeCanvas(128, 128);
  const scGrad = scCtx.createRadialGradient(64, 64, 6, 64, 64, 58);
  scGrad.addColorStop(0, 'rgba(12,12,12,0.88)');
  scGrad.addColorStop(0.45, 'rgba(24,20,18,0.62)');
  scGrad.addColorStop(0.75, 'rgba(42,32,24,0.22)');
  scGrad.addColorStop(1, 'rgba(18,18,18,0)');
  scCtx.fillStyle = scGrad;
  scCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + Math.random() * 0.25;
    const len = 36 + Math.random() * 24;
    scCtx.strokeStyle = 'rgba(16,14,12,0.5)';
    scCtx.lineWidth = 2 + Math.random() * 3;
    scCtx.beginPath();
    scCtx.moveTo(64 + Math.cos(a) * 14, 64 + Math.sin(a) * 14);
    scCtx.lineTo(64 + Math.cos(a) * len, 64 + Math.sin(a) * len);
    scCtx.stroke();
  }
  const scorchDecal = finalizeColorTexture(scCanvas, 1);

  // 11. Zombie splatter decal
  const [spCanvas, spCtx] = makeCanvas(128, 128);
  const spGrad = spCtx.createRadialGradient(64, 64, 4, 64, 64, 38);
  spGrad.addColorStop(0, 'rgba(110,18,22,0.78)');
  spGrad.addColorStop(0.7, 'rgba(84,12,16,0.45)');
  spGrad.addColorStop(1, 'rgba(60,8,12,0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 18 + Math.random() * 36;
    spCtx.fillStyle = 'rgba(96,16,20,0.62)';
    spCtx.beginPath();
    spCtx.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 3 + Math.random() * 7, 0, Math.PI * 2);
    spCtx.fill();
  }
  const splatterDecal = finalizeColorTexture(spCanvas, 1);

  // 12. Bubbling toxic acid pool texture
  const [acCanvas, acCtx] = makeCanvas(128, 128);
  const acGrad = acCtx.createRadialGradient(64, 64, 8, 64, 64, 58);
  acGrad.addColorStop(0, 'rgba(163,230,53,0.88)');
  acGrad.addColorStop(0.55, 'rgba(77,124,15,0.76)');
  acGrad.addColorStop(0.86, 'rgba(45,190,145,0.38)');
  acGrad.addColorStop(1, 'rgba(20,60,30,0)');
  acCtx.fillStyle = acGrad;
  acCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 40;
    acCtx.strokeStyle = 'rgba(220,255,130,0.65)';
    acCtx.lineWidth = 1.6;
    acCtx.beginPath();
    acCtx.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 3 + Math.random() * 6, 0, Math.PI * 2);
    acCtx.stroke();
  }
  const acidPoolTex = finalizeColorTexture(acCanvas, 1);

  return {
    groundAsphalt,
    groundAsphaltRoughness,
    terrainSoil,
    concreteBarrier,
    hazardStripe,
    crateWood,
    contactShadow,
    flameSprite,
    smokeSprite,
    scorchDecal,
    splatterDecal,
    acidPoolTex,
    disposables: [
      groundAsphalt,
      groundAsphaltRoughness,
      terrainSoil,
      concreteBarrier,
      hazardStripe,
      crateWood,
      contactShadow,
      flameSprite,
      smokeSprite,
      scorchDecal,
      splatterDecal,
      acidPoolTex,
    ],
  };
}
