import * as THREE from 'three';
import { MACHINE_72_SPEC } from '../../specs/index.js';
import { createGroovedSheaveGeometry, createHelicalSpringGeometry } from './materials.js';

/**
 * High-detail L2/L3 3D Builder for the 1945–1979 Otis #72 Machine
 * (SPL 06-6912E, GA 199-TM / 6912E, Brake A-34-TM / 6912D) + φ28 in Secondary Sheave.
 *
 * Local machine origin sits on the Machine Room floor (mrY) at (0, mrY, -0.2).
 * Main armature shaft runs along the X axis at Y = bedplateHeight + shaftCenterHeightAboveBedplate.
 */
export function buildOtis72Machine(mats, { mrY, secY }) {
  const root = new THREE.Group();
  root.name = 'Otis72MachineAssembly';

  const machineGroup = new THREE.Group();
  machineGroup.position.set(0, mrY, -0.2);
  root.add(machineGroup);

  const bedL = MACHINE_72_SPEC.bedplateLengthX.value;
  const bedH = MACHINE_72_SPEC.bedplateHeightY.value;
  const bedW = MACHINE_72_SPEC.bedplateWidthZ.value;
  const shaftY = bedH + MACHINE_72_SPEC.shaftCenterHeightAboveBedplate.value;
  const statorR = MACHINE_72_SPEC.statorOuterDiameter.value / 2;
  const driveR = MACHINE_72_SPEC.driveSheaveDiameter.value / 2;
  const brakeR = MACHINE_72_SPEC.brakeDrumDiameterEst.value / 2;
  const grooves = MACHINE_72_SPEC.driveSheaveGrooves.value;
  const pitch = MACHINE_72_SPEC.groovePitch.value;

  // --- 1. Cast-Iron Ribbed Bedplate & Anchor Bolts ---
  const bedBase = new THREE.Mesh(new THREE.BoxGeometry(bedL, bedH * 0.65, bedW), mats.castIron);
  bedBase.position.y = bedH * 0.325;
  machineGroup.add(bedBase);

  const bedTop = new THREE.Mesh(new THREE.BoxGeometry(bedL * 0.94, bedH * 0.35, bedW * 0.9), mats.otisGreenDark);
  bedTop.position.y = bedH * 0.825;
  machineGroup.add(bedTop);

  // Side stiffening ribs & anchor bolts
  const boltGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.045, 6);
  for (let i = -3; i <= 3; i += 1) {
    const x = i * (bedL * 0.13);
    for (const sz of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.04, bedH * 0.8, 0.09), mats.castIron);
      rib.position.set(x, bedH * 0.45, sz * (bedW * 0.47));
      machineGroup.add(rib);

      if (Math.abs(i) === 3 || i === 0) {
        const bolt = new THREE.Mesh(boltGeo, mats.machinedSteel);
        bolt.position.set(x, bedH * 0.68, sz * (bedW * 0.46));
        machineGroup.add(bolt);
      }
    }
  }

  // --- 2. Pedestal Babbitt Bearing Stands + Brass 1/4" Anti-Magnetic Oil Chains (AAA332BP1) ---
  const oilChains = [];
  for (const bx of [-0.78, 0.84]) {
    const ped = new THREE.Group();
    ped.position.set(bx, bedH, 0);

    // Flared cast-iron pedestal column
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, shaftY - bedH - 0.08, 12), mats.otisGreen);
    col.position.y = (shaftY - bedH - 0.08) / 2;
    ped.add(col);

    // Split Babbitt bearing housing
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.22, 20), mats.otisGreen);
    housing.rotation.z = Math.PI / 2;
    housing.position.y = shaftY - bedH;
    ped.add(housing);

    // Top oil-inspection cap (flipped slightly angled to show brass oil chain)
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.14), mats.brass);
    cap.position.set(0, shaftY - bedH + 0.175, 0);
    ped.add(cap);

    // Oil sight-glass gauge on front face
    const sight = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 10), mats.brass);
    sight.position.set(0, shaftY - bedH - 0.05, 0.18);
    ped.add(sight);

    // Visible 1/4" brass oil chain loop peeking through top inspection window
    const chainRing = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.008, 8, 24), mats.brass);
    chainRing.rotation.y = Math.PI / 2;
    chainRing.position.set(0, shaftY - bedH + 0.03, 0);
    ped.add(chainRing);
    oilChains.push(chainRing);

    machineGroup.add(ped);
  }

  // --- 3. DC Gearless Traction Motor Stator Yoke + Cooling Ribs + Nameplate + Blower ---
  const statorX = 0.36;
  const statorLen = 0.56;
  const statorGroup = new THREE.Group();
  statorGroup.position.set(statorX, shaftY, 0);

  const statorBody = new THREE.Mesh(
    new THREE.CylinderGeometry(statorR, statorR, statorLen, 36),
    mats.otisGreen
  );
  statorBody.rotation.z = Math.PI / 2;
  statorGroup.add(statorBody);

  // Heavy end-flange rings & 8-pole field-shoe mounting bolts
  for (const sx of [-statorLen / 2 + 0.03, statorLen / 2 - 0.03]) {
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(statorR + 0.028, statorR + 0.028, 0.05, 36),
      mats.otisGreenDark
    );
    flange.rotation.z = Math.PI / 2;
    flange.position.x = sx;
    statorGroup.add(flange);
  }
  const poleBoltGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.04, 6);
  for (let p = 0; p < 8; p += 1) {
    const ang = (p / 8) * Math.PI * 2 + Math.PI / 8;
    const pb = new THREE.Mesh(poleBoltGeo, mats.machinedSteel);
    pb.position.set(0, Math.cos(ang) * (statorR + 0.012), Math.sin(ang) * (statorR + 0.012));
    pb.rotation.x = ang;
    statorGroup.add(pb);
  }

  // Stator mounting feet onto bedplate
  for (const sz of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.5, shaftY - bedH - statorR * 0.62, 0.24), mats.otisGreenDark);
    foot.position.set(0, -(shaftY - bedH) + (shaftY - bedH - statorR * 0.62) / 2, sz * (statorR * 0.72));
    statorGroup.add(foot);
  }

  // Top forged lifting eyebolt
  const eyebolt = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 10, 20), mats.darkSteel);
  eyebolt.position.set(0, statorR + 0.065, 0);
  statorGroup.add(eyebolt);

  // Brass Otis #72 Machine Nameplate on front (+Z) side of stator
  const nameplate = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.16), mats.nameplate);
  nameplate.position.set(0, 0.04, statorR + 0.008);
  statorGroup.add(nameplate);

  // 115 V AC Squirrel-Cage Cooling Blower (SPL 06-6912E p.16: 6091P7)
  const blowerGroup = new THREE.Group();
  blowerGroup.position.set(-0.08, statorR + 0.16, -0.18);
  const blowerScroll = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 20), mats.otisGreenDark);
  blowerScroll.rotation.x = Math.PI / 2;
  blowerGroup.add(blowerScroll);
  const blowerMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.2, 16), mats.castIron);
  blowerMotor.rotation.x = Math.PI / 2;
  blowerMotor.position.z = -0.15;
  blowerGroup.add(blowerMotor);
  const blowerDuct = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.12), mats.darkSteel);
  blowerDuct.position.set(0.06, -0.11, 0.02);
  blowerGroup.add(blowerDuct);
  statorGroup.add(blowerGroup);

  machineGroup.add(statorGroup);

  // --- 4. Rotating Armature Shaft + Copper Commutator + φ30" 12-Groove Drive Sheave + Brake Drum ---
  const rotorGroup = new THREE.Group();
  rotorGroup.position.set(0, shaftY, 0);
  machineGroup.add(rotorGroup);

  // Main forged steel hollow armature shaft
  const shaftMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.72, 24), mats.machinedSteel);
  shaftMesh.rotation.z = Math.PI / 2;
  shaftMesh.position.x = 0.02;
  rotorGroup.add(shaftMesh);

  // Segmented Copper-and-Mica Commutator Drum (on front/right side of stator at X = +0.69)
  const commR = 0.29;
  const commLen = 0.19;
  const commMesh = new THREE.Mesh(new THREE.CylinderGeometry(commR, commR, commLen, 40, 1, false), mats.commutator);
  commMesh.rotation.z = Math.PI / 2;
  commMesh.position.x = 0.69;
  rotorGroup.add(commMesh);

  // Commutator riser bars (copper strips connecting armature coils to commutator bars)
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(commR + 0.035, commR, 0.04, 32), mats.copper);
  riser.rotation.z = Math.PI / 2;
  riser.position.x = 0.61;
  rotorGroup.add(riser);

  // φ30 in 12-Groove Drive Sheave (261E1 / 807712) at X = -0.44
  const driveX = -0.44;
  const driveSheaveGroup = new THREE.Group();
  driveSheaveGroup.position.x = driveX;

  const rimGeo = createGroovedSheaveGeometry(driveR, grooves, pitch, 0.015);
  const driveRim = new THREE.Mesh(rimGeo, mats.castIron);
  driveRim.rotation.z = Math.PI / 2;
  driveSheaveGroup.add(driveRim);

  // Sheave web disc + 6 heavy radial spokes + hub flange bolts
  const driveHub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 20), mats.otisGreenDark);
  driveHub.rotation.z = Math.PI / 2;
  driveSheaveGroup.add(driveHub);

  for (let s = 0; s < 6; s += 1) {
    const ang = (s / 6) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, driveR * 1.56, 0.065), mats.otisGreen);
    spoke.rotation.x = ang;
    driveSheaveGroup.add(spoke);
  }
  rotorGroup.add(driveSheaveGroup);

  // φ24 in Machined Cast-Iron Brake Drum (coaxial between Drive Sheave & Stator at X = -0.14)
  const brakeX = -0.14;
  const brakeDrum = new THREE.Mesh(new THREE.CylinderGeometry(brakeR, brakeR, 0.22, 36), mats.machinedSteel);
  brakeDrum.rotation.z = Math.PI / 2;
  brakeDrum.position.x = brakeX;
  rotorGroup.add(brakeDrum);

  const brakeWeb = new THREE.Mesh(new THREE.CylinderGeometry(brakeR * 0.88, brakeR * 0.88, 0.16, 28), mats.castIron);
  brakeWeb.rotation.z = Math.PI / 2;
  brakeWeb.position.x = brakeX;
  rotorGroup.add(brakeWeb);

  // --- 5. Stationary Reaction-Type Carbon Brush Rigging (SPL 06-6912E p.5: 240F25) ---
  const brushRig = new THREE.Group();
  brushRig.position.set(0.69, shaftY, 0);
  const rockerRing = new THREE.Mesh(new THREE.TorusGeometry(commR + 0.12, 0.022, 10, 32), mats.castIron);
  rockerRing.rotation.y = Math.PI / 2;
  brushRig.add(rockerRing);

  const brushW = MACHINE_72_SPEC.brushWidth.value; // 5/8 in
  const brushL = MACHINE_72_SPEC.brushLength.value; // 1-1/2 in
  for (let b = 0; b < 6; b += 1) {
    const ang = (b / 6) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.rotation.x = ang;

    const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 10), mats.brass);
    stud.rotation.z = Math.PI / 2;
    stud.position.set(0, commR + 0.085, 0);
    holder.add(stud);

    const box = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.045), mats.brass);
    box.position.set(0, commR + 0.038, 0);
    holder.add(box);

    const carbon = new THREE.Mesh(new THREE.BoxGeometry(brushL, 0.04, brushW), mats.carbonBrush);
    carbon.position.set(0, commR + 0.016, 0);
    holder.add(carbon);

    brushRig.add(holder);
  }

  // Commutator high-current micro-spark glow light
  const commSparkLight = new THREE.PointLight(0x88ccff, 0, 1.2);
  commSparkLight.position.set(0, commR + 0.02, 0.08);
  brushRig.add(commSparkLight);
  machineGroup.add(brushRig);

  // --- 6. Magnet Shoe Brake Assembly (A-34-TM / 6912D) ---
  const brakeAsm = new THREE.Group();
  brakeAsm.position.set(brakeX, shaftY, 0);
  machineGroup.add(brakeAsm);

  // Overhead Magnet Coil Housing (666-III) + Leather Washer (800980) + Main Spring (90ND6)
  const magnetHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.28, 24), mats.otisGreen);
  magnetHousing.rotation.x = Math.PI / 2;
  magnetHousing.position.set(0, brakeR + 0.19, 0);
  brakeAsm.add(magnetHousing);

  // Leather cushion washer (800980: 4" ID x 5.5" OD) visible at magnet plunger ends
  const washerR = MACHINE_72_SPEC.magnetLeatherWasherOD.value / 2;
  for (const sz of [-1, 1]) {
    const washer = new THREE.Mesh(new THREE.CylinderGeometry(washerR, washerR, 0.018, 20), mats.leatherWasher);
    washer.rotation.x = Math.PI / 2;
    washer.position.set(0, brakeR + 0.19, sz * 0.15);
    brakeAsm.add(washer);
  }

  // Main Compression Spring (90ND6: 5.5 in OD x 8.875 in L) mounted horizontally across upper brake arms
  const mainSpringGeo = createHelicalSpringGeometry(
    MACHINE_72_SPEC.mainBrakeSpringOD.value / 2,
    0.012,
    MACHINE_72_SPEC.mainBrakeSpringLength.value,
    7
  );
  const mainBrakeSpring = new THREE.Mesh(mainSpringGeo, mats.darkSteel);
  mainBrakeSpring.rotation.x = Math.PI / 2;
  mainBrakeSpring.position.set(0, brakeR + 0.34, 0);
  brakeAsm.add(mainBrakeSpring);

  // Pivoting Left (+Z) and Right (-Z) Cast-Iron Brake Arms + Green Gripper® Shoes + Lower Springs (90KC2)
  const lowerSpringGeo = createHelicalSpringGeometry(
    MACHINE_72_SPEC.lowerBrakeSpringOD.value / 2,
    0.004,
    MACHINE_72_SPEC.lowerBrakeSpringLength.value,
    6
  );
  const brakeArmPivots = {};
  for (const [side, sz] of [['left', 1], ['right', -1]]) {
    const pivot = new THREE.Group();
    pivot.position.set(0, -brakeR - 0.1, sz * 0.24);

    // Curved cast-iron arm rising from lower hinge pin to overhead magnet plunger
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, brakeR * 2 + 0.42, 0.07), mats.otisGreen);
    arm.position.set(0, brakeR + 0.2, sz * 0.14);
    pivot.add(arm);

    // Curved Green Gripper® Brake Shoe (415P5) hugging the φ24" drum
    const shoeArc = new THREE.Mesh(
      new THREE.CylinderGeometry(brakeR + 0.035, brakeR + 0.035, 0.19, 18, 1, true, sz > 0 ? -0.65 : Math.PI - 0.65, 1.3),
      mats.brakeLining
    );
    shoeArc.rotation.z = Math.PI / 2;
    shoeArc.position.set(0, brakeR + 0.1, -sz * 0.24);
    pivot.add(shoeArc);

    // Lower auxiliary brake spring (90KC2)
    const lSpring = new THREE.Mesh(lowerSpringGeo, mats.machinedSteel);
    lSpring.rotation.x = Math.PI / 2;
    lSpring.position.set(0, 0.05, sz * 0.2);
    pivot.add(lSpring);

    brakeAsm.add(pivot);
    brakeArmPivots[side] = pivot;
  }

  // --- 7. φ28 in Secondary Sheave (810570 / A262P2) with Verified +1/2 Groove Pitch Axial Offset ---
  const secR = MACHINE_72_SPEC.secondarySheaveDiameter.value / 2;
  const secShaftL = MACHINE_72_SPEC.secondarySheaveShaftLength.value;
  const axialOffset = MACHINE_72_SPEC.secondarySheaveAxialOffset.value; // +5/16 in
  const secWorldX = driveX + axialOffset;
  const secWorldZ = -0.58;

  const secAssembly = new THREE.Group();
  secAssembly.position.set(secWorldX, secY, secWorldZ);
  root.add(secAssembly);

  // Secondary structural I-beam support brackets & pillow-block bearings
  for (const sx of [-secShaftL / 2 + 0.05, secShaftL / 2 - 0.05]) {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.34), mats.castIron);
    pillow.position.set(sx, -0.06, 0);
    secAssembly.add(pillow);
  }

  const secSheaveGroup = new THREE.Group();
  const secRimGeo = createGroovedSheaveGeometry(secR, grooves, pitch, 0.014);
  const secRim = new THREE.Mesh(secRimGeo, mats.castIron);
  secRim.rotation.z = Math.PI / 2;
  secSheaveGroup.add(secRim);

  const secShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, secShaftL, 18), mats.machinedSteel);
  secShaft.rotation.z = Math.PI / 2;
  secSheaveGroup.add(secShaft);

  for (let s = 0; s < 6; s += 1) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.065, secR * 1.54, 0.055), mats.otisGreenDark);
    spoke.rotation.x = (s / 6) * Math.PI * 2;
    secSheaveGroup.add(spoke);
  }
  secAssembly.add(secSheaveGroup);

  return {
    root,
    driveWorldPos: new THREE.Vector3(driveX, mrY + shaftY, -0.2),
    secWorldPos: new THREE.Vector3(secWorldX, secY, secWorldZ),
    update(snap) {
      const m = snap.mechanics;
      const drv = snap.drive;

      rotorGroup.rotation.x = m.driveSheaveAngleRad;
      secSheaveGroup.rotation.x = m.secondarySheaveAngleRad;

      // Brake arms pivot open ~3.5 degrees & main spring compresses slightly
      const openAngle = m.brakeOpenRatio * 0.062;
      brakeArmPivots.left.rotation.x = openAngle;
      brakeArmPivots.right.rotation.x = -openAngle;
      mainBrakeSpring.scale.y = 1 - m.brakeOpenRatio * 0.08;

      // Brass oil chains subtly oscillate with shaft motion
      for (let i = 0; i < oilChains.length; i += 1) {
        oilChains[i].rotation.x = m.driveSheaveAngleRad * 0.35;
      }

      // Subtle blue-white commutator sparking under high armature load (> 95 A)
      const absA = Math.abs(drv.armatureCurrentA);
      if (absA > 95 && Math.abs(m.driveSheaveRpm) > 5) {
        const flicker = 0.5 + 0.5 * Math.sin(snap.timeS * 87.3);
        commSparkLight.intensity = ((absA - 95) / 160) * 1.4 * flicker;
      } else {
        commSparkLight.intensity = 0;
      }
    },
  };
}
