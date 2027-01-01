import * as THREE from 'three';
import { MACHINE_72_SPEC } from '../../specs/index.js';

function createCommutatorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const bars = 64;
  const barW = canvas.width / bars;
  for (let i = 0; i < bars; i += 1) {
    const x = i * barW;
    // Burnished copper segment with subtle radial wear variation
    const grad = ctx.createLinearGradient(x, 0, x + barW, 0);
    grad.addColorStop(0.0, '#6e3d1a');
    grad.addColorStop(0.25, '#c97b3e');
    grad.addColorStop(0.55, '#e29855');
    grad.addColorStop(0.82, '#a85e28');
    grad.addColorStop(0.88, '#1a1412'); // mica undercut slot
    grad.addColorStop(1.0, '#1a1412');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, barW, canvas.height);
  }

  // Subtle dark carbon brush wear tracks across commutator face
  ctx.fillStyle = 'rgba(20, 16, 14, 0.24)';
  ctx.fillRect(0, 22, canvas.width, 28);
  ctx.fillRect(0, 74, canvas.width, 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNameplateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Aged black enamel background with brass border
  ctx.fillStyle = '#141517';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#d4af5a';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, 468, 212);

  // Corner rivets
  ctx.fillStyle = '#d4af5a';
  for (const [rx, ry] of [[32, 32], [480, 32], [32, 224], [480, 224]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#e5c470';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('OTIS ELEVATOR CO.', 256, 72);

  ctx.fillStyle = '#f2d98d';
  ctx.font = 'bold 42px monospace';
  ctx.fillText('NO. 72 MACHINE', 256, 126);

  ctx.fillStyle = '#d4af5a';
  ctx.font = 'bold 22px monospace';
  ctx.fillText('240 V DC  •  135 A  •  127 RPM', 256, 174);
  ctx.font = '18px monospace';
  ctx.fillText('500 FPM  •  2:1 DOUBLE-WRAP  •  SPL 06-6912E', 256, 210);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHazardStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#d9a426';
  ctx.fillRect(0, 0, 256, 64);

  ctx.fillStyle = '#181a1d';
  for (let x = -64; x < 320; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 16, 64);
    ctx.lineTo(x + 48, 0);
    ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createConcreteTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#363c44';
  ctx.fillRect(0, 0, 256, 256);

  // Deterministic pseudo-random speckle
  let seed = 4272;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 3200; i += 1) {
    const x = rand() * 256;
    const y = rand() * 256;
    const shade = Math.floor(42 + rand() * 34);
    ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMachineRoomMaterials() {
  const commutatorTex = createCommutatorTexture();
  const nameplateTex = createNameplateTexture();
  const hazardTex = createHazardStripeTexture();
  const concreteTex = createConcreteTexture();

  const mats = {
    otisGreen: new THREE.MeshStandardMaterial({
      color: MACHINE_72_SPEC.paintColorHex.value,
      metalness: 0.38,
      roughness: 0.42,
    }),
    otisGreenDark: new THREE.MeshStandardMaterial({
      color: 0x153b27,
      metalness: 0.42,
      roughness: 0.52,
    }),
    castIron: new THREE.MeshStandardMaterial({
      color: 0x1f2328,
      metalness: 0.48,
      roughness: 0.68,
    }),
    machinedSteel: new THREE.MeshStandardMaterial({
      color: 0xb8c3ce,
      metalness: 0.88,
      roughness: 0.24,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      color: 0x45505c,
      metalness: 0.78,
      roughness: 0.38,
    }),
    copper: new THREE.MeshStandardMaterial({
      color: 0xc87438,
      metalness: 0.86,
      roughness: 0.28,
    }),
    commutator: new THREE.MeshStandardMaterial({
      map: commutatorTex,
      metalness: 0.84,
      roughness: 0.26,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xd4ad4f,
      metalness: 0.82,
      roughness: 0.3,
    }),
    carbonBrush: new THREE.MeshStandardMaterial({
      color: 0x1b1c1f,
      metalness: 0.15,
      roughness: 0.85,
    }),
    brakeLining: new THREE.MeshStandardMaterial({
      color: 0x2c6042, // Otis Green Gripper®
      metalness: 0.1,
      roughness: 0.9,
    }),
    leatherWasher: new THREE.MeshStandardMaterial({
      color: 0x6b4324,
      metalness: 0.05,
      roughness: 0.88,
    }),
    coilCopperWrap: new THREE.MeshStandardMaterial({
      color: 0x7c3b1e,
      metalness: 0.4,
      roughness: 0.55,
    }),
    slatePanel: new THREE.MeshStandardMaterial({
      color: 0x1b1e23,
      metalness: 0.12,
      roughness: 0.76,
    }),
    bakelite: new THREE.MeshStandardMaterial({
      color: 0x3b1e14,
      metalness: 0.18,
      roughness: 0.45,
    }),
    concrete: new THREE.MeshStandardMaterial({
      map: concreteTex,
      metalness: 0.05,
      roughness: 0.92,
    }),
    hazardStripe: new THREE.MeshStandardMaterial({
      map: hazardTex,
      metalness: 0.1,
      roughness: 0.65,
    }),
    nameplate: new THREE.MeshStandardMaterial({
      map: nameplateTex,
      metalness: 0.5,
      roughness: 0.35,
    }),
    redSafety: new THREE.MeshStandardMaterial({
      color: 0xb82924,
      metalness: 0.3,
      roughness: 0.45,
    }),
    sightGlass: new THREE.MeshStandardMaterial({
      color: 0xd9c28a,
      metalness: 0.08,
      roughness: 0.12,
      transparent: true,
      opacity: 0.48,
    }),
    ceramic: new THREE.MeshStandardMaterial({
      color: 0xe6e1d5,
      metalness: 0.05,
      roughness: 0.25,
    }),
    galvanizedSteel: new THREE.MeshStandardMaterial({
      color: 0x7c8792,
      metalness: 0.72,
      roughness: 0.48,
    }),
    leadSeal: new THREE.MeshStandardMaterial({
      color: 0x5c636a,
      metalness: 0.55,
      roughness: 0.65,
    }),
  };
  if (typeof document !== 'undefined') {
    attachIndustrialPbrMaps(mats);
  }
  return mats;
}

/**
 * Generates a helical coil spring geometry along the Y axis.
 */
function createIndustrialBumpAndRoughnessMaps() {
  const size = 128;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');
  let seed = 1972;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const b = Math.floor(110 + rand() * 36);
      const r = Math.floor(140 + rand() * 55);
      bctx.fillStyle = `rgb(${b},${b},${b})`;
      bctx.fillRect(x, y, 2, 2);
      rctx.fillStyle = `rgb(${r},${r},${r})`;
      rctx.fillRect(x, y, 2, 2);
    }
  }
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);
  return { bumpMap, roughnessMap };
}

export function attachIndustrialPbrMaps(mats) {
  if (typeof document === 'undefined') return mats;
  const { bumpMap, roughnessMap } = createIndustrialBumpAndRoughnessMaps();
  for (const key of ['castIron', 'otisGreen', 'otisGreenDark', 'darkSteel']) {
    if (mats[key]) {
      mats[key].bumpMap = bumpMap;
      mats[key].bumpScale = key === 'castIron' ? 0.008 : 0.003;
      mats[key].roughnessMap = roughnessMap;
      mats[key].needsUpdate = true;
    }
  }
  return mats;
}

export function createHelicalSpringGeometry(outerRadius, wireRadius, length, turns = 7) {
  const meanR = Math.max(0.005, outerRadius - wireRadius);
  const points = [];
  const totalSteps = turns * 18;
  for (let i = 0; i <= totalSteps; i += 1) {
    const t = i / totalSteps;
    const angle = t * turns * Math.PI * 2;
    const x = Math.cos(angle) * meanR;
    const z = Math.sin(angle) * meanR;
    const y = (t - 0.5) * length;
    points.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, totalSteps, wireRadius, 8, false);
}

/**
 * Generates a multi-groove traction sheave rim via LatheGeometry (axis along Y,
 * caller rotates Z by PI/2 to align shaft along X).
 * F-21: Uses accurate semicircular U-groove profiles for double-wrap gearless sheaves.
 */
export function createGroovedSheaveGeometry(outerRadius, grooveCount, groovePitch, grooveDepth = 0.014, uSegments = 8) {
  const rimWidth = grooveCount * groovePitch + 0.036;
  const halfW = rimWidth / 2;
  const innerRimR = outerRadius * 0.78;
  const pts = [];

  // Start inner rim face (-Y)
  pts.push(new THREE.Vector2(innerRimR, -halfW));
  pts.push(new THREE.Vector2(outerRadius, -halfW));

  const startY = -((grooveCount - 1) * groovePitch) / 2;
  const halfG = Math.min(groovePitch * 0.36, grooveDepth * 0.52);
  const uRadius = Math.max(0.002, halfG);
  const straightDepth = Math.max(0, grooveDepth - uRadius);

  for (let i = 0; i < grooveCount; i += 1) {
    const cy = startY + i * groovePitch;
    // Left lip -> vertical U-groove throat -> semicircular bottom arc -> right throat -> right lip
    pts.push(new THREE.Vector2(outerRadius, cy - halfG));
    if (straightDepth > 1e-4) {
      pts.push(new THREE.Vector2(outerRadius - straightDepth, cy - halfG));
    }
    for (let s = 0; s <= uSegments; s += 1) {
      // Angle sweeps from -PI/2 (left side) through 0 (bottom) to +PI/2 (right side)
      const theta = -Math.PI / 2 + (s / uSegments) * Math.PI;
      const r = outerRadius - straightDepth - Math.cos(theta) * uRadius;
      const y = cy + Math.sin(theta) * halfG;
      pts.push(new THREE.Vector2(r, y));
    }
    if (straightDepth > 1e-4) {
      pts.push(new THREE.Vector2(outerRadius - straightDepth, cy + halfG));
    }
    pts.push(new THREE.Vector2(outerRadius, cy + halfG));
  }

  pts.push(new THREE.Vector2(outerRadius, halfW));
  pts.push(new THREE.Vector2(innerRimR, halfW));
  pts.push(new THREE.Vector2(innerRimR, -halfW));

  const geo = new THREE.LatheGeometry(pts, 48);
  geo.userData = { grooveProfile: 'U-groove', grooveCount, groovePitch, grooveDepth };
  return geo;
}
