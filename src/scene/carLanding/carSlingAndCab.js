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
 *
 * Stage 2 Authentic Operation:
 * - Type B FGC syncShaft rotates, twin machined-steel wedges physically clamp T140-1/B rails,
 *   FGC compression springs compress, and rail-friction sparks fly during sliding arrest
 * - 4x Otis 6261C spring-loaded roller arms articulate over 5.0 m ISO guide rail joints
 * - Anti-vibration rubber isolation pads compress & cab settles under passenger load
 * - Car-Top Inspection Box RUN/INS toggle, mushroom STOP, and UP/DOWN buttons visibly actuate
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

  // --- 1. Structural Car Sling (Crosshead, Stiles, Anti-Vibration Pads, Safety Plank) ---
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

  // Anti-vibration rubber isolation pads (compress dynamically with passengerLoadKg)
  const isolationPads = [];
  for (const sx of [-0.75, 0.75]) {
    for (const sz of [-0.55, 0.55]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 12), mats.carbonBrush);
      pad.position.set(sx, -0.08, sz);
      root.add(pad);
      isolationPads.push(pad);
    }
  }

  // Isolated cab platform & enclosure group (settles subtly onto isolation pads under passenger load)
  const cabBodyGroup = new THREE.Group();
  root.add(cabBodyGroup);

  const platform = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.07, d + 0.08), mats.darkSteel);
  platform.position.y = -0.035;
  cabBodyGroup.add(platform);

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

  // --- 3. 4x Otis Type 6261C 3-Wheel Spring-Loaded Roller Guides (φ7-7/8 in OD) on ISO T140-1/B Rails ---
  const rWheel = rgSpec.wheelDiameterUS.value / 2; // 0.100 m
  const railTipX = BUILDING_SPEC.hoistwayWidthX.value / 2 - 0.08 - SAFETY_HOISTWAY_SPEC.guideRails.carRail.height.value;
  const rollerWheels = [];
  const rollerArmPivots = [];

  for (const sx of [-1, 1]) {
    for (const [syIdx, sy] of [[0, h + 0.26], [1, -0.22]]) {
      const rg = new THREE.Group();
      rg.position.set(sx * (railTipX - 0.03), sy, 0);

      // Cast-iron Otis 6261C mounting baseplate
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.36), mats.otisGreen);
      rg.add(base);

      // Spring-loaded rocker sub-assembly that articulates slightly over 5.0 m ISO rail joints
      const armPivot = new THREE.Group();
      rg.add(armPivot);
      rollerArmPivots.push({ pivot: armPivot, sx, phase: syIdx === 0 ? 1 : -0.8 });

      // F-22: Cast rocker arm linking mounting base to face roller wheel
      const rockerArm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.028, 0.085), mats.castIron);
      rockerArm.name = 'RollerGuide6261C_RockerArm';
      rockerArm.position.set(-sx * 0.02, 0.036, 0);
      armPivot.add(rockerArm);

      // Visible return spring cylinder on face arm
      const springPost = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.08, 8), mats.brass);
      springPost.rotation.z = Math.PI / 2;
      springPost.position.set(-sx * 0.04, 0.06, 0.06);
      armPivot.add(springPost);

      // 1 Face Roller Wheel (rolls along rail nose edge)
      const faceWheel = new THREE.Mesh(new THREE.CylinderGeometry(rWheel, rWheel, 0.036, 20), mats.carbonBrush);
      faceWheel.rotation.x = Math.PI / 2;
      faceWheel.position.set(-sx * (rWheel - 0.02), 0.06, 0);
      const faceHub = new THREE.Mesh(new THREE.CylinderGeometry(rWheel * 0.55, rWheel * 0.55, 0.04, 14), mats.machinedSteel);
      faceWheel.add(faceHub);
      armPivot.add(faceWheel);
      rollerWheels.push({ mesh: faceWheel, axis: 'z', sign: sx });

      // 2 Side Roller Wheels (clamping ±Z sides of the 19 mm machined rail blade)
      for (const sz of [-1, 1]) {
        const sideWheel = new THREE.Mesh(new THREE.CylinderGeometry(rWheel * 0.92, rWheel * 0.92, 0.032, 20), mats.carbonBrush);
        sideWheel.rotation.z = Math.PI / 2;
        sideWheel.position.set(sx * 0.04, 0.06, sz * (rWheel * 0.92 + 0.012));
        const sHub = new THREE.Mesh(new THREE.CylinderGeometry(rWheel * 0.48, rWheel * 0.48, 0.036, 14), mats.machinedSteel);
        sideWheel.add(sHub);
        armPivot.add(sideWheel);
        rollerWheels.push({ mesh: sideWheel, axis: 'x', sign: sz });
      }

      root.add(rg);
    }
  }

  // --- 4. Otis Type B Flexible Guide Clamp (30 Simplex FGC) Car Safety beneath Safety Plank ---
  const fgcGroup = new THREE.Group();
  fgcGroup.position.y = -0.34;
  const fgcMat = mats.redSafety.clone();
  const fgcWedges = [];
  const fgcSprings = [];
  const fgcSparks = [];
  const fgcSparkGeo = new THREE.SphereGeometry(0.022, 8, 8);

  for (const sx of [-1, 1]) {
    const housingX = sx * (railTipX - 0.02);
    const clampBlock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.28), fgcMat);
    clampBlock.position.set(housingX, 0, 0);
    fgcGroup.add(clampBlock);

    // Twin opposing machined-steel wedge jaws (±Z around the 19 mm rail blade)
    for (const sz of [-1, 1]) {
      const wedge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.045), mats.machinedSteel);
      wedge.position.set(sx * (railTipX + 0.03), -0.04, sz * 0.055);
      fgcGroup.add(wedge);
      fgcWedges.push({ mesh: wedge, sz });
    }

    // FGC flexible leaf/coil compression spring pack on outer side of jaw housing
    const fgcSpring = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.14, 10), mats.brass);
    fgcSpring.rotation.x = Math.PI / 2;
    fgcSpring.position.set(housingX - sx * 0.06, -0.02, 0);
    fgcGroup.add(fgcSpring);
    fgcSprings.push(fgcSpring);

    // Rail-friction sparks emitted while FGC wedges slide on ISO T140-1/B rail blade
    const spMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0 });
    const sp = new THREE.Mesh(fgcSparkGeo, spMat);
    sp.position.set(sx * (railTipX + 0.04), 0.06, 0);
    fgcGroup.add(sp);
    fgcSparks.push({ mesh: sp, mat: spMat, phase: sx > 0 ? 0.5 : 2.1 });
  }

  // Rotating Type B FGC synchronization shaft + safety drum pulled by governor rope
  const syncShaftGroup = new THREE.Group();
  syncShaftGroup.position.set(0, -0.02, -0.14);
  const syncShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, railTipX * 2, 12), mats.machinedSteel);
  syncShaft.rotation.z = Math.PI / 2;
  syncShaftGroup.add(syncShaft);
  const safetyDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.14, 18), mats.castIron);
  safetyDrum.rotation.z = Math.PI / 2;
  safetyDrum.position.x = -railTipX * 0.55;
  syncShaftGroup.add(safetyDrum);
  const drumMarker = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.022, 0.022), mats.brass);
  drumMarker.position.set(-railTipX * 0.55, 0.065, 0);
  syncShaftGroup.add(drumMarker);
  fgcGroup.add(syncShaftGroup);

  // F-22: FGC Lift Rod, Releasing Carrier Bracket & Independent SOS Switch Box
  const fgcLiftRod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.42, 8), mats.machinedSteel);
  fgcLiftRod.name = 'FGC_LiftRod';
  fgcLiftRod.position.set(-railTipX + 0.14, 0.18, -0.14);
  fgcGroup.add(fgcLiftRod);

  const carrierBracket = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.09), mats.castIron);
  carrierBracket.name = 'FGC_ReleasingCarrierBracket';
  carrierBracket.position.set(-railTipX + 0.14, 0.36, -0.14);
  fgcGroup.add(carrierBracket);

  const sosBoxMat = mats.redSafety.clone();
  const sosSwitchBox = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.08), sosBoxMat);
  sosSwitchBox.name = 'FGC_SOS_SwitchBox';
  sosSwitchBox.position.set(-railTipX + 0.28, 0.12, -0.14);
  fgcGroup.add(sosSwitchBox);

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
  cabBodyGroup.add(cabFloor);

  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), wallWoodMat);
  rearWall.position.set(0, h / 2, -d / 2);
  cabBodyGroup.add(rearWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.04, h, d), wallWoodMat);
  leftWall.position.set(-w / 2, h / 2, 0);
  cabBodyGroup.add(leftWall);

  const rightWallMat = new THREE.MeshStandardMaterial({
    color: 0x9aa8b8,
    transparent: true,
    opacity: 0.18,
    roughness: 0.4,
  });
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.03, h, d), rightWallMat);
  rightWall.position.set(w / 2, h / 2, 0);
  cabBodyGroup.add(rightWall);

  const rearRail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, w - 0.16, 12), mats.brass);
  rearRail.rotation.z = Math.PI / 2;
  rearRail.position.set(0, 0.92, -d / 2 + 0.07);
  cabBodyGroup.add(rearRail);

  const returnW = (w - doorW) / 2;
  for (const sx of [-1, 1]) {
    const ret = new THREE.Mesh(new THREE.BoxGeometry(returnW, h, 0.05), stainlessMat);
    ret.position.set(sx * (doorW / 2 + returnW / 2), h / 2, d / 2 - 0.02);
    cabBodyGroup.add(ret);
  }
  const transom = new THREE.Mesh(new THREE.BoxGeometry(doorW, h - doorH, 0.05), stainlessMat);
  transom.position.set(0, doorH + (h - doorH) / 2, d / 2 - 0.02);
  cabBodyGroup.add(transom);

  const ceiling = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.05, d),
    new THREE.MeshStandardMaterial({ color: 0xfff5e0, emissive: 0x4a3d28, roughness: 0.5 })
  );
  ceiling.position.y = h + 0.025;
  cabBodyGroup.add(ceiling);

  // --- F-23: Car Safety Equipment (1,220 mm Toe Guard, Crosshead Plate, Exit Hatch, Railing/Work Light/GFCI) & Interior Details ---
  const toeGuardH = 1.22; // ASME A17.1 1,220 mm (48 in) toe guard apron
  const toeGuard = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.12, toeGuardH, 0.018), mats.darkSteel);
  toeGuard.name = 'ToeGuard_1220mm';
  toeGuard.position.set(0, -toeGuardH / 2 - 0.04, d / 2 + 0.05);
  cabBodyGroup.add(toeGuard);

  const crossheadPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.012), mats.brass);
  crossheadPlate.name = 'CrossheadDataPlate';
  crossheadPlate.position.set(0, h + 0.16, 0.158);
  root.add(crossheadPlate);

  const exitHatch = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.42), mats.galvanizedSteel || mats.darkSteel);
  exitHatch.name = 'EmergencyExitHatch';
  exitHatch.position.set(0.32, h + 0.06, -0.24);
  cabBodyGroup.add(exitHatch);

  const railingGroup = new THREE.Group();
  railingGroup.name = 'CarTopSafetyRailing';
  const railH = 1.07;
  for (const [rx, rz, rw, rd] of [
    [0, -d / 2 + 0.05, w - 0.1, 0.025],
    [-w / 2 + 0.05, 0, 0.025, d - 0.1],
    [w / 2 - 0.05, 0, 0.025, d - 0.1],
  ]) {
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.028, rd), mats.hazardStripe);
    topBar.position.set(rx, h + railH, rz);
    railingGroup.add(topBar);
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.022, rd), mats.darkSteel);
    midBar.position.set(rx, h + railH * 0.52, rz);
    railingGroup.add(midBar);
  }
  root.add(railingGroup);

  const workLight = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.12, 10),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.4, roughness: 0.25 })
  );
  workLight.name = 'CarTopWorkLight';
  workLight.position.set(-0.42, h + 0.42, 0.26);
  root.add(workLight);

  const gfciOutlet = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.045), mats.galvanizedSteel || mats.darkSteel);
  gfciOutlet.name = 'CarTopGFCI_Outlet';
  gfciOutlet.position.set(-0.78, h + 0.24, 0.42);
  root.add(gfciOutlet);

  // Cab Interior Details: kickplates, wall seams, ceiling grid, vent fan, capacity plate & cert frame
  const kickRear = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.16, 0.014), stainlessMat);
  kickRear.name = 'CabKickplates';
  kickRear.position.set(0, 0.09, -d / 2 + 0.028);
  cabBodyGroup.add(kickRear);
  const kickLeft = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.16, d - 0.06), stainlessMat);
  kickLeft.position.set(-w / 2 + 0.028, 0.09, 0);
  cabBodyGroup.add(kickLeft);

  const seamGroup = new THREE.Group();
  seamGroup.name = 'CabWallSeams';
  for (const sx of [-0.55, 0, 0.55]) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.012, h - 0.2, 0.008), mats.brass);
    seam.position.set(sx, h / 2 + 0.05, -d / 2 + 0.026);
    seamGroup.add(seam);
  }
  cabBodyGroup.add(seamGroup);

  const ceilingGrid = new THREE.Mesh(
    new THREE.BoxGeometry(w - 0.28, 0.02, d - 0.28),
    new THREE.MeshStandardMaterial({ color: 0xfff8e7, emissive: 0xffe4b5, emissiveIntensity: 0.45, roughness: 0.35 })
  );
  ceilingGrid.name = 'CabCeilingGrid';
  ceilingGrid.position.set(0, h - 0.015, 0);
  cabBodyGroup.add(ceilingGrid);

  const ventFan = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 16), mats.darkSteel);
  ventFan.name = 'CabVentFan';
  ventFan.position.set(-0.35, h + 0.05, -0.2);
  cabBodyGroup.add(ventFan);

  const capPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.01), mats.brass);
  capPlate.name = 'CabCapacityPlate';
  capPlate.position.set(-0.45, 1.56, -d / 2 + 0.03);
  cabBodyGroup.add(capPlate);

  const certFrame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.012), mats.brass);
  certFrame.name = 'CabInspectionCertFrame';
  certFrame.position.set(-w / 2 + 0.03, 1.48, -0.25);
  cabBodyGroup.add(certFrame);

  const cabWarmLight = new THREE.PointLight(0xffebd2, 5.5, 4.8);
  cabWarmLight.name = 'CabInteriorWarmLight';
  cabWarmLight.position.set(0, h - 0.18, 0);
  cabBodyGroup.add(cabWarmLight);

  // --- 6. In-Cab Otis 2040/TD74 Electronic Touch COP & IEE Projectional Floor Indicator ---
  const copPanel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.04, 0.025), mats.brass);
  copPanel.position.set(doorW / 2 + returnW * 0.5, 1.30, d / 2 - 0.055);
  cabBodyGroup.add(copPanel);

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
    btn.name = `COP_Btn_${f}`;
    btn.userData = { interactiveType: 'carCall', floor: f };
    btn.rotation.x = Math.PI / 2;
    btn.position.set(
      doorW / 2 + returnW * 0.5 + (col === 0 ? -0.045 : 0.045),
      1.02 + row * 0.13,
      d / 2 - 0.07
    );
    cabBodyGroup.add(btn);
    copButtonMats.set(f, btnMat);
  }

  // F-25: COP Auxiliary Controls (Door Open/Close, E-Stop, Alarm, Phone, Key Switches)
  const copBaseX = doorW / 2 + returnW * 0.5;
  const copOpenBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.016, 12), mats.machinedSteel);
  copOpenBtn.name = 'COP_DoorOpenBtn';
  copOpenBtn.userData = { interactiveType: 'doorOpen' };
  copOpenBtn.rotation.x = Math.PI / 2;
  copOpenBtn.position.set(copBaseX - 0.045, 0.91, d / 2 - 0.07);
  cabBodyGroup.add(copOpenBtn);

  const copCloseBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.016, 12), mats.machinedSteel);
  copCloseBtn.name = 'COP_DoorCloseBtn';
  copCloseBtn.userData = { interactiveType: 'doorClose' };
  copCloseBtn.rotation.x = Math.PI / 2;
  copCloseBtn.position.set(copBaseX + 0.045, 0.91, d / 2 - 0.07);
  cabBodyGroup.add(copCloseBtn);

  const copEStopBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 12), mats.redSafety);
  copEStopBtn.name = 'COP_EStopBtn';
  copEStopBtn.userData = { interactiveType: 'eStop', location: 'COP' };
  copEStopBtn.rotation.x = Math.PI / 2;
  copEStopBtn.position.set(copBaseX - 0.045, 1.69, d / 2 - 0.072);
  cabBodyGroup.add(copEStopBtn);

  const copAlarmBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.016, 12), mats.brass);
  copAlarmBtn.name = 'COP_AlarmBtn';
  copAlarmBtn.rotation.x = Math.PI / 2;
  copAlarmBtn.position.set(copBaseX + 0.045, 1.69, d / 2 - 0.07);
  cabBodyGroup.add(copAlarmBtn);

  const copPhoneBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.018), mats.darkSteel);
  copPhoneBox.name = 'COP_PhoneBox';
  copPhoneBox.position.set(copBaseX, 0.835, d / 2 - 0.068);
  cabBodyGroup.add(copPhoneBox);

  const copKeyGroup = new THREE.Group();
  copKeyGroup.name = 'COP_KeySwitchGroup';
  for (const kx of [-0.045, 0, 0.045]) {
    const kCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.018, 10), mats.machinedSteel);
    kCyl.rotation.x = Math.PI / 2;
    kCyl.position.set(copBaseX + kx, 1.77, d / 2 - 0.068);
    copKeyGroup.add(kCyl);
  }
  cabBodyGroup.add(copKeyGroup);

  const iee = createIeeDisplayCanvas();
  drawIeeDisplay(iee, 1, 0);
  const ieeScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.12),
    new THREE.MeshBasicMaterial({ map: iee.tex })
  );
  ieeScreen.rotation.y = Math.PI;
  ieeScreen.position.set(0, doorH + 0.15, d / 2 - 0.052);
  cabBodyGroup.add(ieeScreen);

  // --- 7. Car-Top Inspection Station (TOC Box: Live RUN/INS Toggle, Mushroom STOP, UP/DOWN Buttons) ---
  const tocBox = new THREE.Group();
  tocBox.name = 'TOC_InspectionBox';
  tocBox.position.set(-0.62, h + 0.24, 0.42);
  const tocBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.12), mats.castIron);
  tocBox.add(tocBody);

  const tocStopMat = mats.redSafety.clone();
  const tocStop = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.032, 12), tocStopMat);
  tocStop.name = 'TOC_Stop';
  tocStop.userData = { interactiveType: 'eStop' };
  tocStop.rotation.x = Math.PI / 2;
  tocStop.position.set(0, 0.065, 0.072);
  tocBox.add(tocStop);

  // RUN / INS rotary toggle switch
  const tocTogglePivot = new THREE.Group();
  tocTogglePivot.position.set(-0.045, -0.01, 0.065);
  const tocToggle = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.052, 0.024), mats.brass);
  tocToggle.name = 'TOC_Toggle';
  tocToggle.userData = { interactiveType: 'insToggle' };
  tocTogglePivot.add(tocToggle);
  tocBox.add(tocTogglePivot);

  // UP / DOWN momentary inspection pushbuttons
  const tocUpMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x000000, roughness: 0.4 });
  const tocUp = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.022, 10), tocUpMat);
  tocUp.name = 'TOC_Up';
  tocUp.userData = { interactiveType: 'insUp' };
  tocUp.rotation.x = Math.PI / 2;
  tocUp.position.set(0.042, 0.005, 0.068);
  tocBox.add(tocUp);

  const tocDnMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x000000, roughness: 0.4 });
  const tocDn = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.022, 10), tocDnMat);
  tocDn.name = 'TOC_Down';
  tocDn.userData = { interactiveType: 'insDown' };
  tocDn.rotation.x = Math.PI / 2;
  tocDn.position.set(0.042, -0.048, 0.068);
  tocBox.add(tocDn);

  const tocGuard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.03), mats.hazardStripe);
  tocGuard.position.set(0, -0.095, 0.068);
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
      const saf = snap.safety;

      root.position.y = m.carY;
      crossheadSheave.rotation.x = m.crossheadSheaveAngleRad;

      // Anti-vibration rubber isolation pads compress & cab body settles under passenger load
      const padComp = m.padCompressionM ?? 0;
      const padScale = Math.max(0.7, 1 - padComp / 0.06);
      for (let i = 0; i < isolationPads.length; i += 1) {
        isolationPads[i].scale.y = padScale;
        isolationPads[i].position.y = -0.08 - padComp * 0.5;
      }
      cabBodyGroup.position.y = -padComp;

      // Type B FGC mechanical actuation: sync shaft rotation, lift rod, wedge clamping, SOS switch & rail sparks
      const fgcActive = Boolean(saf && saf.fgcEngaged);
      const clampP = saf ? (saf.fgcClampProgress ?? (fgcActive ? 1 : 0)) : 0;
      const liftP = saf ? (saf.fgcLiftRodProgress ?? 0) : 0;
      const sosTripped = Boolean(saf && saf.sosTripped);
      const fgcStage = saf ? (saf.fgcStage ?? 'RETRACTED') : 'RETRACTED';
      syncShaftGroup.rotation.x = saf ? (saf.fgcSyncShaftAngleRad ?? 0) : 0;
      fgcLiftRod.position.y = 0.18 + liftP * 0.08;
      carrierBracket.position.y = 0.36 + (fgcStage === 'RETRACTED' ? 0 : 0.03);
      sosBoxMat.emissive.setHex(sosTripped ? 0xef4444 : 0x000000);

      for (let i = 0; i < fgcWedges.length; i += 1) {
        const wObj = fgcWedges[i];
        wObj.mesh.position.y = -0.04 + clampP * 0.065;
        wObj.mesh.position.z = wObj.sz * (0.055 - clampP * 0.023);
      }
      for (let i = 0; i < fgcSprings.length; i += 1) {
        fgcSprings[i].scale.y = 1 - clampP * 0.22;
      }

      fgcMat.emissive.setHex(fgcActive ? 0xff2a00 : 0x000000);
      fgcMat.emissiveIntensity = fgcActive ? 0.65 + clampP * 0.75 : 0;

      const sparkInt = saf ? (saf.fgcSparkIntensity ?? 0) : 0;
      for (let i = 0; i < fgcSparks.length; i += 1) {
        const sp = fgcSparks[i];
        if (sparkInt > 0.04) {
          const flick = 0.4 + 0.6 * Math.abs(Math.sin(snap.simTime * 95.0 + sp.phase));
          sp.mat.opacity = Math.min(1, sparkInt * flick * 1.15);
          sp.mesh.scale.setScalar(0.6 + sparkInt * flick * 1.6);
        } else {
          sp.mat.opacity = 0;
        }
      }

      // Spin all 12 Otis 6261C roller guide wheels + articulate spring arms on 5.0 m ISO rail joints
      const jointImp = m.railJointImpulse ?? 0;
      for (let i = 0; i < rollerArmPivots.length; i += 1) {
        const ap = rollerArmPivots[i];
        ap.pivot.rotation.z = jointImp * ap.sx * ap.phase * 0.045;
      }
      for (let i = 0; i < rollerWheels.length; i += 1) {
        const wObj = rollerWheels[i];
        if (wObj.axis === 'z') {
          wObj.mesh.rotation.z = m.rollerGuideAngleRad * wObj.sign;
        } else {
          wObj.mesh.rotation.x = m.rollerGuideAngleRad * wObj.sign;
        }
      }

      // Car-Top Inspection Box live switch actuation
      const isIns = Boolean(saf && saf.testMode === 'INSPECTION');
      tocTogglePivot.rotation.z = isIns ? -0.55 : 0.45;
      tocStop.position.z = ctrl.eStop ? 0.062 : 0.072;
      tocStopMat.emissive.setHex(ctrl.eStop ? 0xef4444 : 0x000000);
      const insDir = isIns ? saf.insCmdDir : 0;
      tocUp.position.z = insDir > 0 ? 0.061 : 0.068;
      tocUpMat.emissive.setHex(insDir > 0 ? 0x22c55e : 0x000000);
      tocDn.position.z = insDir < 0 ? 0.061 : 0.068;
      tocDnMat.emissive.setHex(insDir < 0 ? 0x38bdf8 : 0x000000);

      // Light up 2040/TD74 neon-orange COP buttons with unified 60 Hz cold-cathode shimmer
      const NEON_RGB = [1.0, 0.37, 0.1];
      const copShimmer = 0.84 + 0.16 * Math.sin(snap.simTime * 377.0);
      for (const [floor, mat] of copButtonMats.entries()) {
        if (ctrl.carCalls.includes(floor)) {
          mat.emissive.setRGB(NEON_RGB[0] * copShimmer, NEON_RGB[1] * copShimmer, NEON_RGB[2] * copShimmer);
        } else {
          mat.emissive.setHex(0x000000);
        }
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
