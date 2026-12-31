import * as THREE from 'three';
import { BUILDING_SPEC, CAR_LANDING_SPEC, SAFETY_HOISTWAY_SPEC } from '../../specs/index.js';

function createIeeDisplayCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, tex };
}

function drawIeeDisplay({ ctx, tex }, floor, dir) {
  ctx.fillStyle = '#090b0e';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#7c6742';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 88);

  // Classic amber-white IEE rear-projection optics glow
  ctx.fillStyle = '#ffdf9e';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${floor}`, 108, 52);

  // UP / DOWN arrow lens
  ctx.font = 'bold 40px sans-serif';
  if (dir > 0) {
    ctx.fillStyle = '#4ade80';
    ctx.fillText('▲', 196, 48);
  } else if (dir < 0) {
    ctx.fillStyle = '#f87171';
    ctx.fillText('▼', 196, 48);
  } else {
    ctx.fillStyle = '#334155';
    ctx.fillText('•', 196, 48);
  }
  tex.needsUpdate = true;
}

/**
 * High-Detail Car Sling, 4x Otis 6261C 3-Wheel Roller Guides, Type B FGC (30 Simplex) Safety,
 * Mid-Century Passenger Cab, Car-Top Inspection Box, and In-Cab 2040/TD74 COP + IEE Indicator.
 */
export function buildCarSlingAndCab(mats, { elev }) {
  const cabSpec = CAR_LANDING_SPEC.cab;
  const rgSpec = CAR_LANDING_SPEC.rollerGuides;
  const doorSpec = CAR_LANDING_SPEC.doorOperator;

  const w = cabSpec.interiorWidthXEst.value; // 1.98 m
  const h = cabSpec.interiorHeightYEst.value; // 2.44 m
  const d = cabSpec.interiorDepthZEst.value; // 1.68 m
  const doorW = doorSpec.clearOpeningWidth.value; // 1.067 m
  const doorH = doorSpec.clearOpeningHeight.value; // 2.134 m

  const root = new THREE.Group();
  root.name = 'CarSlingAndCabAssembly';
  root.position.set(0, elev.bottomFloorY, 0);

  // --- 1. Structural Car Sling (Crosshead, Stiles, Anti-Vibration Platform, Safety Plank) ---
  const slingW = w + 0.22;
  const crosshead = new THREE.Mesh(new THREE.BoxGeometry(slingW, 0.2, 0.3), mats.otisGreenDark);
  crosshead.position.y = h + 0.16;
  root.add(crosshead);

  // Left & Right vertical steel channel stiles
  for (const sx of [-1, 1]) {
    const stile = new THREE.Mesh(new THREE.BoxGeometry(0.08, h + 0.52, 0.2), mats.otisGreenDark);
    stile.position.set(sx * (slingW / 2 - 0.04), h / 2 - 0.02, 0);
    root.add(stile);
  }

  // Steel safety plank beneath platform + buffer striker plate
  const safetyPlank = new THREE.Mesh(new THREE.BoxGeometry(slingW, 0.22, 0.34), mats.otisGreenDark);
  safetyPlank.position.y = -0.22;
  root.add(safetyPlank);

  const strikerPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.32), mats.castIron);
  strikerPlate.position.y = -0.35;
  root.add(strikerPlate);

  // Anti-vibration rubber isolation pads + subfloor platform
  for (const sx of [-0.75, 0.75]) {
    for (const sz of [-0.55, 0.55]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 12), mats.carbonBrush);
      pad.position.set(sx, -0.08, sz);
      root.add(pad);
    }
  }
  const platform = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.07, d + 0.08), mats.darkSteel);
  platform.position.y = -0.035;
  root.add(platform);

  // --- 2. 2:1 Crosshead Traction Sheave (φ24 in) with Rope Guard ---
  const rCross = cabSpec.crossheadSheaveDiameterEst.value / 2; // 0.305 m
  const crossheadSheave = new THREE.Group();
  crossheadSheave.position.set(0, h + 0.42, 0);

  const cRim = new THREE.Mesh(new THREE.CylinderGeometry(rCross, rCross, 0.19, 32), mats.castIron);
  cRim.rotation.z = Math.PI / 2;
  crossheadSheave.add(cRim);
  for (let s = 0; s < 6; s += 1) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.21, rCross * 1.78, 0.045), mats.otisGreen);
    sp.rotation.x = (s / 6) * Math.PI;
    crossheadSheave.add(sp);
  }
  root.add(crossheadSheave);

  for (const sx of [-0.14, 0.14]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.38, 0.24), mats.otisGreen);
    cheek.position.set(sx, h + 0.34, 0);
    root.add(cheek);
  }

  // --- 3. 4x Otis Type 6261C 3-Wheel Roller Guides (φ7-7/8 in OD) on ISO T140-1/B Rails ---
  const rWheel = rgSpec.wheelDiameterUS.value / 2; // 0.100 m
  const railTipX = BUILDING_SPEC.hoistwayWidthX.value / 2 - 0.08 - SAFETY_HOISTWAY_SPEC.guideRails.carRail.height.value;
  const rollerWheels = [];

  for (const sx of [-1, 1]) {
    for (const sy of [h + 0.26, -0.22]) {
      const rg = new THREE.Group();
      rg.position.set(sx * (railTipX - 0.03), sy, 0);

      // Cast-iron Otis 6261C mounting baseplate
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.36), mats.otisGreen);
      rg.add(base);

      // 1 Face Roller Wheel (rolls along rail nose edge)
      const faceWheel = new THREE.Mesh(new THREE.CylinderGeometry(rWheel, rWheel, 0.036, 20), mats.carbonBrush);
      faceWheel.rotation.x = Math.PI / 2;
      faceWheel.position.set(-sx * (rWheel - 0.02), 0.06, 0);
      const faceHub = new THREE.Mesh(new THREE.CylinderGeometry(rWheel * 0.55, rWheel * 0.55, 0.04, 14), mats.machinedSteel);
      faceWheel.add(faceHub);
      rg.add(faceWheel);
      rollerWheels.push({ mesh: faceWheel, axis: 'z', sign: sx });

      // 2 Side Roller Wheels (clamping ±Z sides of the 19 mm machined rail blade)
      for (const sz of [-1, 1]) {
        const sideWheel = new THREE.Mesh(new THREE.CylinderGeometry(rWheel * 0.92, rWheel * 0.92, 0.032, 20), mats.carbonBrush);
        sideWheel.rotation.z = Math.PI / 2;
        sideWheel.position.set(sx * 0.04, 0.06, sz * (rWheel * 0.92 + 0.012));
        const sHub = new THREE.Mesh(new THREE.CylinderGeometry(rWheel * 0.48, rWheel * 0.48, 0.036, 14), mats.machinedSteel);
        sideWheel.add(sHub);
        rg.add(sideWheel);
        rollerWheels.push({ mesh: sideWheel, axis: 'x', sign: sz });
      }

      root.add(rg);
    }
  }

  // --- 4. Otis Type B Flexible Guide Clamp (30 Simplex FGC) Car Safety beneath Safety Plank ---
  const fgcGroup = new THREE.Group();
  fgcGroup.position.y = -0.34;
  const fgcMat = mats.redSafety.clone();
  for (const sx of [-1, 1]) {
    const clampBlock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.28), fgcMat);
    clampBlock.position.set(sx * (railTipX - 0.02), 0, 0);
    fgcGroup.add(clampBlock);
  }
  const syncShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, railTipX * 2, 12), mats.machinedSteel);
  syncShaft.rotation.z = Math.PI / 2;
  syncShaft.position.set(0, -0.02, -0.14);
  fgcGroup.add(syncShaft);
  root.add(fgcGroup);

  // --- 5. Mid-Century Passenger Cab Enclosure (Warm Walnut/Bronze + Cutaway Side) ---
  const wallWoodMat = new THREE.MeshStandardMaterial({
    color: 0x6e4f35,
    roughness: 0.55,
    metalness: 0.1,
    transparent: true,
    opacity: 0.82,
  });
  const stainlessMat = new THREE.MeshStandardMaterial({
    color: 0xbac4ce,
    metalness: 0.82,
    roughness: 0.28,
  });
  const floorTileMat = new THREE.MeshStandardMaterial({ color: 0x3b3834, roughness: 0.72 });

  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), floorTileMat);
  cabFloor.position.y = 0.01;
  root.add(cabFloor);

  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), wallWoodMat);
  rearWall.position.set(0, h / 2, -d / 2);
  root.add(rearWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.04, h, d), wallWoodMat);
  leftWall.position.set(-w / 2, h / 2, 0);
  root.add(leftWall);

  // Translucent cutaway right wall (+X) so user can inspect interior COP & riders
  const rightWallMat = new THREE.MeshStandardMaterial({
    color: 0x9aa8b8,
    transparent: true,
    opacity: 0.18,
    roughness: 0.4,
  });
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.03, h, d), rightWallMat);
  rightWall.position.set(w / 2, h / 2, 0);
  root.add(rightWall);

  // Brushed bronze handrails inside cab
  const rearRail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, w - 0.16, 12), mats.brass);
  rearRail.rotation.z = Math.PI / 2;
  rearRail.position.set(0, 0.92, -d / 2 + 0.07);
  root.add(rearRail);

  // Front Stainless Steel Return Panels flanking the 42" doorway
  const returnW = (w - doorW) / 2;
  for (const sx of [-1, 1]) {
    const ret = new THREE.Mesh(new THREE.BoxGeometry(returnW, h, 0.05), stainlessMat);
    ret.position.set(sx * (doorW / 2 + returnW / 2), h / 2, d / 2 - 0.02);
    root.add(ret);
  }
  const transom = new THREE.Mesh(new THREE.BoxGeometry(doorW, h - doorH, 0.05), stainlessMat);
  transom.position.set(0, doorH + (h - doorH) / 2, d / 2 - 0.02);
  root.add(transom);

  // Illuminated ceiling diffuser panel & warm interior light
  const ceiling = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.05, d),
    new THREE.MeshStandardMaterial({ color: 0xfff5e0, emissive: 0x4a3d28, roughness: 0.5 })
  );
  ceiling.position.y = h + 0.025;
  root.add(ceiling);

  // --- 6. In-Cab Otis 2040/TD74 Electronic Touch COP & IEE Projectional Floor Indicator ---
  const copPanel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.96, 0.025), mats.brass);
  copPanel.position.set(doorW / 2 + returnW * 0.5, 1.32, d / 2 - 0.055);
  root.add(copPanel);

  const copButtonMats = new Map();
  const floors = BUILDING_SPEC.floors.value;
  for (let f = 1; f <= floors; f += 1) {
    const idx = f - 1;
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const btnMat = new THREE.MeshStandardMaterial({
      color: 0x22262b,
      emissive: 0x000000,
      roughness: 0.35,
    });
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 12), btnMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(
      doorW / 2 + returnW * 0.5 + (col === 0 ? -0.045 : 0.045),
      1.02 + row * 0.13,
      d / 2 - 0.07
    );
    root.add(btn);
    copButtonMats.set(f, btnMat);
  }

  // IEE Projectional Floor Indicator above cab doorway (facing into cab)
  const iee = createIeeDisplayCanvas();
  drawIeeDisplay(iee, 1, 0);
  const ieeScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.12),
    new THREE.MeshBasicMaterial({ map: iee.tex })
  );
  ieeScreen.rotation.y = Math.PI;
  ieeScreen.position.set(0, doorH + 0.15, d / 2 - 0.052);
  root.add(ieeScreen);

  // --- 7. Car-Top Inspection Station (TOC Box: RUN/STOP/INS + UP/DOWN) ---
  const tocBox = new THREE.Group();
  tocBox.position.set(-0.62, h + 0.24, 0.42);
  const tocBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.12), mats.castIron);
  tocBox.add(tocBody);
  const tocStop = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 12), mats.redSafety);
  tocStop.rotation.x = Math.PI / 2;
  tocStop.position.set(0, 0.05, 0.068);
  tocBox.add(tocStop);
  const tocGuard = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.04), mats.hazardStripe);
  tocGuard.position.set(0, -0.04, 0.068);
  tocBox.add(tocGuard);
  root.add(tocBox);

  let lastIeeFloor = -1;
  let lastIeeDir = 99;

  return {
    root,
    update(snap) {
      const m = snap.mechanics;
      const sel = snap.selector;
      const ctrl = snap.controller;

      root.position.y = m.carY;
      crossheadSheave.rotation.x = m.crossheadSheaveAngleRad;

      // Highlight Type B FGC clamp blocks when engaged on ISO T140-1/B rails
      const fgcActive = Boolean(snap.safety && snap.safety.fgcEngaged);
      fgcMat.emissive.setHex(fgcActive ? 0xff2a00 : 0x000000);
      fgcMat.emissiveIntensity = fgcActive ? 1.4 : 0;

      // Spin all 12 Otis 6261C roller guide wheels in exact sync with car travel
      for (let i = 0; i < rollerWheels.length; i += 1) {
        const wObj = rollerWheels[i];
        if (wObj.axis === 'z') {
          wObj.mesh.rotation.z = m.rollerGuideAngleRad * wObj.sign;
        } else {
          wObj.mesh.rotation.x = m.rollerGuideAngleRad * wObj.sign;
        }
      }

      // Light up 2040/TD74 neon-orange COP buttons inside the cab
      for (const [floor, mat] of copButtonMats.entries()) {
        mat.emissive.setHex(ctrl.carCalls.includes(floor) ? 0xff5e1a : 0x000000);
      }

      // Update IEE projectional display only when floor or travel direction changes
      if (sel.currentFloor !== lastIeeFloor || ctrl.travelDir !== lastIeeDir) {
        lastIeeFloor = sel.currentFloor;
        lastIeeDir = ctrl.travelDir;
        drawIeeDisplay(iee, sel.currentFloor, ctrl.travelDir);
      }
    },
  };
}
