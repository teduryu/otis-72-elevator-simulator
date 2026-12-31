import * as THREE from 'three';
import { SAFETY_HOISTWAY_SPEC, BUILDING_SPEC } from '../../specs/index.js';

/**
 * High-detail Pit Equipment Assembly:
 * - Twin Otis 2220 Compact Spring-Return Oil Buffers (17 in stroke, bayonet dipstick — NO glass sight gauge per CCR Title 8 §3031(k))
 * - Weighted Pit Compensating Rope Tension Sheave (500 fpm class)
 * - Governor Pit Tension Sheave & Vertical 3/8" Governor Ropes
 * - Pit Access Ladder & Red Pit Stop Switch
 */
export function buildPitEquipment(mats, { elev }) {
  const root = new THREE.Group();
  root.name = 'PitEquipmentAssembly';

  const bufSpec = SAFETY_HOISTWAY_SPEC.oilBuffer;
  const stroke = bufSpec.minStroke500fpm.value; // 17 in (0.4318 m)
  const cylR = bufSpec.cylinderDiameterEst.value / 2; // 0.11 m
  const plungR = bufSpec.plungerDiameterEst.value / 2; // 0.057 m

  function createOtis2220Buffer(x, z, pedHeight, scale = 1.0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    // Concrete pier pedestal + bolted steel base flange
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.42 * scale, pedHeight, 0.42 * scale), mats.concrete);
    pier.position.y = pedHeight / 2;
    g.add(pier);

    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.36 * scale, 0.03, 0.36 * scale), mats.castIron);
    basePlate.position.y = pedHeight + 0.015;
    g.add(basePlate);

    // Heavy steel oil cylinder body (Otis Industrial Green)
    const cylH = 0.56 * scale;
    const cylY = pedHeight + 0.03 + cylH / 2;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(cylR * scale, cylR * scale, cylH, 24), mats.otisGreen);
    cyl.position.y = cylY;
    g.add(cyl);

    // Upper gland collar & spring-return shroud
    const gland = new THREE.Mesh(
      new THREE.CylinderGeometry(cylR * 1.12 * scale, cylR * 1.12 * scale, 0.07, 24),
      mats.otisGreenDark
    );
    gland.position.y = pedHeight + 0.03 + cylH;
    g.add(gland);

    // Brass bayonet dipstick oil-check cap (CA Title 8 §3031(k): glass sight gauges prohibited)
    const dipstickBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.055, 10), mats.brass);
    dipstickBoss.position.set(cylR * scale + 0.015, pedHeight + 0.03 + cylH - 0.08, 0);
    dipstickBoss.rotation.z = -0.35;
    g.add(dipstickBoss);

    // Buffer plunger compression safety switch (trips at > 3 in compression)
    const swBox = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, 0.06), mats.redSafety);
    swBox.position.set(-cylR * scale - 0.04, pedHeight + 0.03 + cylH - 0.03, 0);
    g.add(swBox);

    // Machined chrome steel plunger extending 17 in (0.4318 m) + rubber-faced striker head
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
    return { group: g, plungerGroup, basePlungerY };
  }

  // Car Oil Buffer centered at (0, 0, 0) & Counterweight Oil Buffer at (0, 0, -0.92)
  const carBuffer = createOtis2220Buffer(0, 0, 0.34, 1.0);
  const cwtBuffer = createOtis2220Buffer(0, -0.92, 0.34, 0.9);

  // --- Weighted Pit Compensating Rope Tension Sheave (between Car & CWT at Z = -0.48) ---
  const compGroup = new THREE.Group();
  compGroup.position.set(0.32, 0.62, -0.48);
  const compR = 0.28;

  // Vertical pit guide channels for floating tension weight carriage
  for (const sz of [-0.34, 0.34]) {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.15, 0.05), mats.darkSteel);
    ch.position.set(0, 0, sz);
    compGroup.add(ch);
  }
  const compCarriage = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.64), mats.castIron);
  compCarriage.position.y = -0.18;
  compGroup.add(compCarriage);

  const compSheave = new THREE.Group();
  const compRim = new THREE.Mesh(new THREE.CylinderGeometry(compR, compR, 0.14, 28), mats.castIron);
  compRim.rotation.z = Math.PI / 2;
  compSheave.add(compRim);
  const compSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.16, compR * 1.85, 0.04), mats.otisGreen);
  compSheave.add(compSpoke);
  compGroup.add(compSheave);
  root.add(compGroup);

  // --- Governor Pit Tension Sheave directly beneath Machine Room Type F Governor (-1.32, 0.58, -0.91) ---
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

  // Full-height 3/8" Governor Rope Loop (Pit Tension Sheave <-> Machine Room Type F Sheave)
  const govRopeH = elev.machineRoomFloorY + 0.62 - govPitY;
  const govRopeGeo = new THREE.CylinderGeometry(0.0048, 0.0048, govRopeH, 6);
  for (const sx of [-govR + 0.01, govR - 0.01]) {
    const strand = new THREE.Mesh(govRopeGeo, mats.machinedSteel);
    strand.position.set(govPitX + sx, govPitY + govRopeH / 2, govPitZ);
    root.add(strand);
  }

  // --- Pit Access Steel Ladder (+X wall) & Red Pit Stop Switch ---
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

  const pitStopBox = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.08), mats.redSafety);
  pitStopBox.position.set(hwHalfX - 0.06, elev.bottomFloorY - 0.45, 0.96);
  root.add(pitStopBox);

  return {
    root,
    compSheavePos: new THREE.Vector3(0.32, 0.62, -0.48),
    compRadius: compR,
    update(snap) {
      const m = snap.mechanics;
      compSheave.rotation.x = m.carY / compR;
      govTensionSheave.rotation.z = m.governorSheaveAngleRad;
      void carBuffer;
      void cwtBuffer;
    },
  };
}
