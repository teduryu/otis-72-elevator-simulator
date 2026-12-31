import * as THREE from 'three';
import { SAFETY_HOISTWAY_SPEC, BUILDING_SPEC } from '../../specs/index.js';

function createPitGovRopeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8b939c';
  ctx.fillRect(0, 0, 32, 64);
  ctx.strokeStyle = '#3d444d';
  ctx.lineWidth = 4;
  for (let y = -32; y < 96; y += 14) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(32, y + 18);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 140);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-detail Pit Equipment Assembly:
 * - Twin Otis 2220 Compact Spring-Return Oil Buffers (17 in stroke, bayonet dipstick — NO glass sight gauge)
 *   with live plunger compression synced to snap.safety.bufferCompressionM
 * - Weighted Pit Compensating Rope Tension Sheave with live vertical float on acceleration
 * - Governor Pit Tension Sheave & Moving Vertical 3/8" Governor Ropes (freeze on Type F jaw clamp)
 * - Pit Access Ladder & Articulated Red Pit Stop Switch
 */
export function buildPitEquipment(mats, { elev }) {
  const root = new THREE.Group();
  root.name = 'PitEquipmentAssembly';

  const bufSpec = SAFETY_HOISTWAY_SPEC.oilBuffer;
  const stroke = bufSpec.minStroke500fpm.value; // 17 in (0.4318 m)
  const cylR = bufSpec.cylinderDiameterEst.value / 2;
  const plungR = bufSpec.plungerDiameterEst.value / 2;

  function createOtis2220Buffer(x, z, pedHeight, scale = 1.0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.42 * scale, pedHeight, 0.42 * scale), mats.concrete);
    pier.position.y = pedHeight / 2;
    g.add(pier);

    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.36 * scale, 0.03, 0.36 * scale), mats.castIron);
    basePlate.position.y = pedHeight + 0.015;
    g.add(basePlate);

    const cylH = 0.56 * scale;
    const cylY = pedHeight + 0.03 + cylH / 2;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(cylR * scale, cylR * scale, cylH, 24), mats.otisGreen);
    cyl.position.y = cylY;
    g.add(cyl);

    const gland = new THREE.Mesh(
      new THREE.CylinderGeometry(cylR * 1.12 * scale, cylR * 1.12 * scale, 0.07, 24),
      mats.otisGreenDark
    );
    gland.position.y = pedHeight + 0.03 + cylH;
    g.add(gland);

    const dipstickBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.055, 10), mats.brass);
    dipstickBoss.position.set(cylR * scale + 0.015, pedHeight + 0.03 + cylH - 0.08, 0);
    dipstickBoss.rotation.z = -0.35;
    g.add(dipstickBoss);

    const swMat = new THREE.MeshStandardMaterial({ color: 0xb82924, emissive: 0x000000, roughness: 0.45 });
    const swBox = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, 0.06), swMat);
    swBox.position.set(-cylR * scale - 0.04, pedHeight + 0.03 + cylH - 0.03, 0);
    g.add(swBox);

    const plungerGroup = new THREE.Group();
    const basePlungerY = pedHeight + 0.03 + cylH;
    plungerGroup.position.y = basePlungerY;

    const plunger = new THREE.Mesh(
      new THREE.CylinderGeometry(plungR * scale, plungR * scale, stroke, 22),
      mats.machinedSteel
    );
    plunger.position.y = stroke / 2;
    plungerGroup.add(plunger);

    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(plungR * 1.55 * scale, plungR * 1.4 * scale, 0.045, 22),
      mats.castIron
    );
    head.position.y = stroke + 0.0225;
    plungerGroup.add(head);

    g.add(plungerGroup);
    root.add(g);
    return { group: g, plungerGroup, basePlungerY, swMat };
  }

  const carBuffer = createOtis2220Buffer(0, 0, 0.34, 1.0);
  const cwtBuffer = createOtis2220Buffer(0, -0.92, 0.34, 0.9);

  // Weighted Pit Compensating Rope Tension Sheave (carriage floats vertically in guide channels)
  const compGroup = new THREE.Group();
  compGroup.position.set(0.32, 0.62, -0.48);
  const compR = 0.28;

  for (const sz of [-0.34, 0.34]) {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.15, 0.05), mats.darkSteel);
    ch.position.set(0, 0, sz);
    compGroup.add(ch);
  }
  const compFloatGroup = new THREE.Group();
  const compCarriage = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.64), mats.castIron);
  compCarriage.position.y = -0.18;
  compFloatGroup.add(compCarriage);

  const compSheave = new THREE.Group();
  const compRim = new THREE.Mesh(new THREE.CylinderGeometry(compR, compR, 0.14, 28), mats.castIron);
  compRim.rotation.z = Math.PI / 2;
  compSheave.add(compRim);
  const compSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.16, compR * 1.85, 0.04), mats.otisGreen);
  compSheave.add(compSpoke);
  compFloatGroup.add(compSheave);
  compGroup.add(compFloatGroup);
  root.add(compGroup);

  // Governor Pit Tension Sheave directly beneath Machine Room Type F Governor
  const govR = SAFETY_HOISTWAY_SPEC.governor.minSheavePitchDiameter6Strand.value / 2;
  const govPitX = -1.32;
  const govPitZ = -0.91;
  const govPitY = 0.58;

  const govPitGroup = new THREE.Group();
  govPitGroup.position.set(govPitX, govPitY, govPitZ);

  const govTensionArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.14), mats.otisGreenDark);
  govTensionArm.position.y = -0.22;
  govPitGroup.add(govTensionArm);

  const govTensionSheave = new THREE.Group();
  const govRim = new THREE.Mesh(new THREE.TorusGeometry(govR - 0.015, 0.02, 10, 32), mats.castIron);
  govTensionSheave.add(govRim);
  for (let s = 0; s < 5; s += 1) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.022, govR * 1.8, 0.016), mats.otisGreen);
    sp.rotation.z = (s / 5) * Math.PI;
    govTensionSheave.add(sp);
  }
  govPitGroup.add(govTensionSheave);
  root.add(govPitGroup);

  // Moving 3/8" Hoistway Governor Ropes (synced to governorRopeTravelM)
  const govRopeH = elev.machineRoomFloorY - 0.10 - govPitY;
  const govRopeGeo = new THREE.CylinderGeometry(0.0048, 0.0048, govRopeH, 6);
  const govTexRet = createPitGovRopeTexture();
  const govTexCar = createPitGovRopeTexture();
  const govMatRet = new THREE.MeshStandardMaterial({ map: govTexRet, metalness: 0.72, roughness: 0.42 });
  const govMatCar = new THREE.MeshStandardMaterial({ map: govTexCar, metalness: 0.72, roughness: 0.42 });

  const strandRet = new THREE.Mesh(govRopeGeo, govMatRet);
  strandRet.position.set(govPitX - govR + 0.01, govPitY + govRopeH / 2, govPitZ);
  root.add(strandRet);

  const strandCar = new THREE.Mesh(govRopeGeo, govMatCar);
  strandCar.position.set(govPitX + govR - 0.01, govPitY + govRopeH / 2, govPitZ);
  root.add(strandCar);

  // Pit Access Steel Ladder (+X wall) & Articulated Red Pit Stop Switch
  const hwHalfX = BUILDING_SPEC.hoistwayWidthX.value / 2;
  const ladderH = elev.bottomFloorY + 0.9;
  for (const sz of [0.52, 0.88]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, ladderH, 0.045), mats.darkSteel);
    rail.position.set(hwHalfX - 0.08, ladderH / 2, sz);
    root.add(rail);
  }
  const rungCount = Math.floor(ladderH / 0.3);
  for (let r = 1; r <= rungCount; r += 1) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8), mats.machinedSteel);
    rung.rotation.x = Math.PI / 2;
    rung.position.set(hwHalfX - 0.08, r * 0.3, 0.7);
    root.add(rung);
  }

  const pitStopGroup = new THREE.Group();
  pitStopGroup.name = 'PitStopSwitch';
  pitStopGroup.position.set(hwHalfX - 0.06, elev.bottomFloorY - 0.45, 0.96);

  const pitStopBoxMat = mats.redSafety.clone();
  const pitStopBox = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.08), pitStopBoxMat);
  pitStopBox.name = 'PitStopSwitch_Box';
  pitStopBox.userData = { interactiveType: 'pitStop' };
  pitStopGroup.add(pitStopBox);

  const pitStopActuator = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 12), mats.machinedSteel);
  pitStopActuator.name = 'PitStopSwitch_Actuator';
  pitStopActuator.userData = { interactiveType: 'pitStop' };
  pitStopActuator.rotation.z = Math.PI / 2;
  pitStopActuator.position.set(-0.045, 0.01, 0);
  pitStopGroup.add(pitStopActuator);

  root.add(pitStopGroup);

  // --- F-22: CWT Guard Screen, Lower Pit Stop Switch, Guarded Pit Cage Work Light & Sump Pump ---
  const cwtGuardGroup = new THREE.Group();
  cwtGuardGroup.name = 'CWTGuardScreen_Pit';
  cwtGuardGroup.position.set(0, 1.05, -0.68);
  const screenMat = mats.galvanizedSteel.clone();
  screenMat.transparent = true;
  screenMat.opacity = 0.55;
  const screenPanel = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.65, 0.018), screenMat);
  cwtGuardGroup.add(screenPanel);
  for (const sx of [-0.78, 0.78]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.95, 0.035), mats.darkSteel);
    post.position.set(sx, -0.075, 0);
    cwtGuardGroup.add(post);
  }
  root.add(cwtGuardGroup);

  const lowerPitStopGroup = new THREE.Group();
  lowerPitStopGroup.name = 'LowerPitStopSwitch';
  lowerPitStopGroup.userData = { interactiveType: 'pitStop' };
  lowerPitStopGroup.position.set(hwHalfX - 0.06, 1.12, 0.96);
  const lowerStopMat = mats.redSafety.clone();
  const lowerStopBox = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.08), lowerStopMat);
  lowerPitStopGroup.add(lowerStopBox);
  const lowerStopBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 12), mats.machinedSteel);
  lowerStopBtn.rotation.z = Math.PI / 2;
  lowerStopBtn.position.set(-0.045, 0.01, 0);
  lowerPitStopGroup.add(lowerStopBtn);
  root.add(lowerPitStopGroup);

  const cageLightGroup = new THREE.Group();
  cageLightGroup.name = 'PitCageWorkLight';
  cageLightGroup.position.set(hwHalfX - 0.14, 1.65, 0.18);
  const lightBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
  );
  cageLightGroup.add(lightBulb);
  const lightCage = new THREE.Mesh(
    new THREE.TorusGeometry(0.075, 0.006, 6, 12),
    mats.galvanizedSteel
  );
  lightCage.rotation.y = Math.PI / 2;
  cageLightGroup.add(lightCage);
  const lightCageCross = new THREE.Mesh(
    new THREE.TorusGeometry(0.075, 0.006, 6, 12),
    mats.galvanizedSteel
  );
  cageLightGroup.add(lightCageCross);
  root.add(cageLightGroup);

  const sumpGroup = new THREE.Group();
  sumpGroup.name = 'PitSumpPump';
  sumpGroup.position.set(-hwHalfX + 0.34, 0, 0.72);
  const sumpBasin = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 16), mats.darkSteel);
  sumpBasin.position.y = 0.02;
  sumpGroup.add(sumpBasin);
  const pumpMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.28, 14), mats.otisGreenDark);
  pumpMotor.position.y = 0.18;
  sumpGroup.add(pumpMotor);
  const dischargePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.95, 8), mats.galvanizedSteel);
  dischargePipe.position.set(0.11, 0.48, 0);
  sumpGroup.add(dischargePipe);
  root.add(sumpGroup);

  return {
    root,
    compSheavePos: new THREE.Vector3(0.32, 0.62, -0.48),
    compRadius: compR,
    update(snap) {
      const m = snap.mechanics;
      const saf = snap.safety;
      compSheave.rotation.x = m.carY / compR;
      compFloatGroup.position.y = m.compSheaveFloatM ?? 0;

      govTensionSheave.rotation.z = m.governorSheaveAngleRad;
      const govTravel = m.governorRopeTravelM ?? m.ropeTravelM * 0.5;
      govTexCar.offset.y = -(govTravel * 3.5) % 1;
      govTexRet.offset.y = (govTravel * 3.5) % 1;

      // Live Otis 2220 chrome plunger compression & 3 in safety switch alert glow
      const compM = saf ? saf.bufferCompressionM : 0;
      carBuffer.plungerGroup.position.y = carBuffer.basePlungerY - compM;
      carBuffer.swMat.emissive.setHex(saf && saf.bufferSwitchTripped ? 0xef4444 : 0x000000);

      // F-07: Live Counterweight Otis 2220 plunger compression & 3 in safety switch alert glow
      const cwtCompM = saf ? (saf.cwtBufferCompressionM ?? 0) : 0;
      cwtBuffer.plungerGroup.position.y = cwtBuffer.basePlungerY - cwtCompM;
      cwtBuffer.swMat.emissive.setHex(saf && saf.cwtBufferSwitchTripped ? 0xef4444 : 0x000000);

      // Articulated Pit Stop Switch (upper & lower) plunger & alert glow
      const pitOpen = Boolean(saf && saf.pitStopOpen);
      pitStopActuator.position.x = pitOpen ? -0.06 : -0.042;
      pitStopBoxMat.emissive.setHex(pitOpen ? 0xef4444 : 0x000000);
      lowerStopBtn.position.x = pitOpen ? -0.06 : -0.042;
      lowerStopMat.emissive.setHex(pitOpen ? 0xef4444 : 0x000000);
    },
  };
}
