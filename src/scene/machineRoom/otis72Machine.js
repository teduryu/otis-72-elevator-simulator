import * as THREE from 'three';
import { MACHINE_72_SPEC } from '../../specs/index.js';
import { createGroovedSheaveGeometry, createHelicalSpringGeometry } from './materials.js';

/**
 * High-detail L2/L3 3D Builder for the 1945–1979 Otis #72 Machine
 * (SPL 06-6912E, GA 199-TM / 6912E, Brake A-34-TM / 6912D) + φ28 in Secondary Sheave.
 *
 * Stage 1 Authentic Operation:
 * - Twin iron brake magnet plungers stroke inward & leather washers compress on 2-stage picking/holding
 * - Lower brake springs compress dynamically against bedplate stops
 * - 6 discrete reaction-type carbon brush (240F25) commutator sparks modulated by armature current & regen
 * - 115 V AC cooling blower impeller rotates whenever MG set is active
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

  const boltGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.045, 6);
  const boltCoords = [];
  for (let i = -3; i <= 3; i += 1) {
    const x = i * (bedL * 0.13);
    for (const sz of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.04, bedH * 0.8, 0.09), mats.castIron);
      rib.position.set(x, bedH * 0.45, sz * (bedW * 0.47));
      machineGroup.add(rib);

      if (Math.abs(i) === 3 || i === 0) {
        boltCoords.push([x, bedH * 0.68, sz * (bedW * 0.46)]);
      }
    }
  }
  const anchorBolts = new THREE.InstancedMesh(boltGeo, mats.machinedSteel, boltCoords.length);
  anchorBolts.name = 'BedplateAnchorBolts_Instanced';
  const dummy = new THREE.Object3D();
  for (let i = 0; i < boltCoords.length; i += 1) {
    dummy.position.set(boltCoords[i][0], boltCoords[i][1], boltCoords[i][2]);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    anchorBolts.setMatrixAt(i, dummy.matrix);
  }
  anchorBolts.instanceMatrix.needsUpdate = true;
  machineGroup.add(anchorBolts);

  // --- 2. Pedestal Babbitt Bearing Stands + Brass 1/4" Anti-Magnetic Oil Chains (AAA332BP1) + Glass Sight Gauges ---
  const oilChains = [];
  for (const bx of [-0.78, 0.84]) {
    const ped = new THREE.Group();
    ped.position.set(bx, bedH, 0);

    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, shaftY - bedH - 0.08, 12), mats.otisGreen);
    col.position.y = (shaftY - bedH - 0.08) / 2;
    ped.add(col);

    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.22, 20), mats.otisGreen);
    housing.rotation.z = Math.PI / 2;
    housing.position.y = shaftY - bedH;
    ped.add(housing);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.14), mats.brass);
    cap.position.set(0, shaftY - bedH + 0.175, 0);
    ped.add(cap);

    // F-21: Glass oil sight gauge with brass fittings and amber oil meniscus
    const sightGroup = new THREE.Group();
    sightGroup.name = 'PedestalOilSightGauge';
    sightGroup.position.set(0, shaftY - bedH - 0.05, 0.185);
    const sightElbow = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.04), mats.brass);
    sightElbow.position.set(0, -0.045, -0.015);
    sightGroup.add(sightElbow);
    const sightTopCap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.014, 10), mats.brass);
    sightTopCap.position.y = 0.052;
    sightGroup.add(sightTopCap);
    const sightBotCap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.014, 10), mats.brass);
    sightBotCap.position.y = -0.045;
    sightGroup.add(sightBotCap);
    const sightGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.088, 12), mats.sightGlass);
    sightGlass.position.y = 0.004;
    sightGroup.add(sightGlass);
    const oilLevel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.056, 10),
      new THREE.MeshStandardMaterial({ color: 0x9c6b1f, metalness: 0.15, roughness: 0.2 })
    );
    oilLevel.position.y = -0.012;
    sightGroup.add(oilLevel);
    ped.add(sightGroup);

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
  const poleBolts = new THREE.InstancedMesh(poleBoltGeo, mats.machinedSteel, 8);
  poleBolts.name = 'StatorPoleBolts_Instanced';
  const pbDummy = new THREE.Object3D();
  for (let p = 0; p < 8; p += 1) {
    const ang = (p / 8) * Math.PI * 2 + Math.PI / 8;
    pbDummy.position.set(0, Math.cos(ang) * (statorR + 0.012), Math.sin(ang) * (statorR + 0.012));
    pbDummy.rotation.set(ang, 0, 0);
    pbDummy.updateMatrix();
    poleBolts.setMatrixAt(p, pbDummy.matrix);
  }
  poleBolts.instanceMatrix.needsUpdate = true;
  statorGroup.add(poleBolts);

  for (const sz of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.5, shaftY - bedH - statorR * 0.62, 0.24), mats.otisGreenDark);
    foot.position.set(0, -(shaftY - bedH) + (shaftY - bedH - statorR * 0.62) / 2, sz * (statorR * 0.72));
    statorGroup.add(foot);
  }

  const eyebolt = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 10, 20), mats.darkSteel);
  eyebolt.position.set(0, statorR + 0.065, 0);
  statorGroup.add(eyebolt);

  const nameplate = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.16), mats.nameplate);
  nameplate.position.set(0, 0.04, statorR + 0.008);
  statorGroup.add(nameplate);

  // 115 V AC Squirrel-Cage Cooling Blower (SPL 06-6912E p.16: 6091P7) with live rotating impeller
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

  const blowerImpeller = new THREE.Group();
  blowerImpeller.position.set(0, 0, 0.075);
  for (let b = 0; b < 6; b += 1) {
    const vane = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.02, 0.008), mats.machinedSteel);
    vane.rotation.z = (b / 6) * Math.PI;
    blowerImpeller.add(vane);
  }
  blowerGroup.add(blowerImpeller);
  statorGroup.add(blowerGroup);

  machineGroup.add(statorGroup);

  // --- 4. Rotating Armature Shaft + Copper Commutator + φ30" 12-Groove Drive Sheave + Brake Drum ---
  const rotorGroup = new THREE.Group();
  rotorGroup.position.set(0, shaftY, 0);
  machineGroup.add(rotorGroup);

  const shaftMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.72, 24), mats.machinedSteel);
  shaftMesh.rotation.z = Math.PI / 2;
  shaftMesh.position.x = 0.02;
  rotorGroup.add(shaftMesh);

  const commR = 0.29;
  const commLen = 0.19;
  const commMesh = new THREE.Mesh(new THREE.CylinderGeometry(commR, commR, commLen, 40, 1, false), mats.commutator);
  commMesh.rotation.z = Math.PI / 2;
  commMesh.position.x = 0.69;
  rotorGroup.add(commMesh);

  const riser = new THREE.Mesh(new THREE.CylinderGeometry(commR + 0.035, commR, 0.04, 32), mats.copper);
  riser.rotation.z = Math.PI / 2;
  riser.position.x = 0.61;
  rotorGroup.add(riser);

  // F-21: Tachogenerator coupled coaxially to armature shaft end (+X)
  const tachGroup = new THREE.Group();
  tachGroup.name = 'Tachogenerator_Assembly';
  tachGroup.position.set(0.98, shaftY, 0);
  const tachFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.025, 16), mats.darkSteel);
  tachFlange.rotation.z = Math.PI / 2;
  tachFlange.position.x = -0.04;
  tachGroup.add(tachFlange);
  const tachBody = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.14, 18), mats.otisGreenDark);
  tachBody.rotation.z = Math.PI / 2;
  tachBody.position.x = 0.045;
  tachGroup.add(tachBody);
  const tachCap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.035, 16), mats.brass);
  tachCap.rotation.z = Math.PI / 2;
  tachCap.position.x = 0.13;
  tachGroup.add(tachCap);
  const tachJBox = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.055), mats.castIron);
  tachJBox.position.set(0.05, 0.085, 0);
  tachGroup.add(tachJBox);
  machineGroup.add(tachGroup);

  // φ30 in 12-Groove Drive Sheave (261E1 / 807712) at X = -0.44
  const driveX = -0.44;
  const driveSheaveGroup = new THREE.Group();
  driveSheaveGroup.name = 'DriveSheave_UGroove_30in';
  driveSheaveGroup.position.x = driveX;

  const rimGeo = createGroovedSheaveGeometry(driveR, grooves, pitch, 0.015);
  const driveRim = new THREE.Mesh(rimGeo, mats.castIron);
  driveRim.rotation.z = Math.PI / 2;
  driveRim.userData = { grooveProfile: 'U-groove' };
  driveSheaveGroup.add(driveRim);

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

  // --- 5. Stationary Reaction-Type Carbon Brush Rigging (SPL 06-6912E p.5: 240F25) + Discrete Sparks ---
  const brushRig = new THREE.Group();
  brushRig.position.set(0.69, shaftY, 0);
  const rockerRing = new THREE.Mesh(new THREE.TorusGeometry(commR + 0.12, 0.022, 10, 32), mats.castIron);
  rockerRing.rotation.y = Math.PI / 2;
  brushRig.add(rockerRing);

  const brushW = MACHINE_72_SPEC.brushWidth.value; // 5/8 in
  const brushL = MACHINE_72_SPEC.brushLength.value; // 1-1/2 in
  const brushSparks = [];
  const sparkGeo = new THREE.SphereGeometry(0.011, 8, 8);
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

    const sMat = new THREE.MeshBasicMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0,
    });
    const sparkMesh = new THREE.Mesh(sparkGeo, sMat);
    sparkMesh.position.set((b % 2 === 0 ? 1 : -1) * 0.02, commR + 0.002, 0.012);
    holder.add(sparkMesh);
    brushSparks.push({ mesh: sparkMesh, mat: sMat, phase: b * 1.37 });

    brushRig.add(holder);
  }

  // Commutator high-current micro-spark glow light (physical candela scale)
  const commSparkLight = new THREE.PointLight(0x88ccff, 0, 1.4);
  commSparkLight.position.set(0, commR + 0.02, 0.08);
  brushRig.add(commSparkLight);
  machineGroup.add(brushRig);

  // --- 6. Magnet Shoe Brake Assembly (A-34-TM / 6912D) ---
  const brakeAsm = new THREE.Group();
  brakeAsm.position.set(brakeX, shaftY, 0);
  machineGroup.add(brakeAsm);

  const magnetHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.28, 24), mats.otisGreen);
  magnetHousing.rotation.x = Math.PI / 2;
  magnetHousing.position.set(0, brakeR + 0.19, 0);
  brakeAsm.add(magnetHousing);

  // F-21: Manual Brake Release Lever & Brake Switch (BS) Housing
  const manualBrakePivot = new THREE.Group();
  manualBrakePivot.name = 'ManualBrakeReleaseLever';
  manualBrakePivot.userData = { interactiveType: 'manualBrakeRelease' };
  manualBrakePivot.position.set(0, brakeR + 0.19, 0.34);
  const leverBar = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.32, 0.028), mats.darkSteel);
  leverBar.position.set(0, 0.14, 0.04);
  leverBar.rotation.x = 0.25;
  manualBrakePivot.add(leverBar);
  const leverGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.11, 10), mats.redSafety);
  leverGrip.position.set(0, 0.3, 0.08);
  leverGrip.rotation.x = 0.25;
  manualBrakePivot.add(leverGrip);
  brakeAsm.add(manualBrakePivot);

  const bsGroup = new THREE.Group();
  bsGroup.name = 'BrakeSwitch_BS';
  bsGroup.position.set(0.09, brakeR + 0.04, 0.36);
  const bsBoxMat = mats.castIron.clone();
  const bsBox = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.095, 0.075), bsBoxMat);
  bsGroup.add(bsBox);
  const bsPlunger = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.045, 8), mats.brass);
  bsPlunger.rotation.x = Math.PI / 2;
  bsPlunger.position.set(0, 0.01, -0.05);
  bsGroup.add(bsPlunger);
  brakeAsm.add(bsGroup);

  // Twin magnetic iron plungers + leather damper washers
  const washerR = MACHINE_72_SPEC.magnetLeatherWasherOD.value / 2;
  const leatherWashers = [];
  const brakePlungers = [];
  for (const sz of [-1, 1]) {
    const washer = new THREE.Mesh(new THREE.CylinderGeometry(washerR, washerR, 0.018, 20), mats.leatherWasher);
    washer.rotation.x = Math.PI / 2;
    washer.position.set(0, brakeR + 0.19, sz * 0.15);
    brakeAsm.add(washer);
    leatherWashers.push({ mesh: washer, sz });

    const plunger = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 18), mats.machinedSteel);
    plunger.rotation.x = Math.PI / 2;
    plunger.position.set(0, brakeR + 0.19, sz * 0.26);
    brakeAsm.add(plunger);
    brakePlungers.push({ mesh: plunger, sz });
  }

  // Brake picking/holding coil status indicator collar
  const brakeCoilMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, emissive: 0x000000, roughness: 0.4 });
  const brakeCoilBand = new THREE.Mesh(new THREE.CylinderGeometry(0.149, 0.149, 0.04, 24), brakeCoilMat);
  brakeCoilBand.rotation.x = Math.PI / 2;
  brakeCoilBand.position.set(0, brakeR + 0.19, 0);
  brakeAsm.add(brakeCoilBand);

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

  // Solid extruded curved Green Gripper® brake shoe (415P5) with real radial thickness
  const shoeMat = mats.brakeLining;
  function createSolidBrakeShoe(sz) {
    const shape = new THREE.Shape();
    const rIn = brakeR + 0.008;
    const rOut = brakeR + 0.044;
    const aStart = sz > 0 ? -0.65 : Math.PI - 0.65;
    const aEnd = aStart + 1.3;
    shape.absarc(0, 0, rOut, aStart, aEnd, false);
    shape.absarc(0, 0, rIn, aEnd, aStart, true);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.19, bevelEnabled: false, curveSegments: 18 });
    geo.translate(0, 0, -0.095);
    geo.rotateY(-Math.PI / 2);
    return new THREE.Mesh(geo, shoeMat);
  }

  const lowerSpringGeo = createHelicalSpringGeometry(
    MACHINE_72_SPEC.lowerBrakeSpringOD.value / 2,
    0.004,
    MACHINE_72_SPEC.lowerBrakeSpringLength.value,
    6
  );
  const brakeArmPivots = {};
  const lowerSprings = [];
  for (const [side, sz] of [['left', 1], ['right', -1]]) {
    const pivot = new THREE.Group();
    pivot.position.set(0, -brakeR - 0.1, sz * 0.24);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, brakeR * 2 + 0.42, 0.07), mats.otisGreen);
    arm.position.set(0, brakeR + 0.2, sz * 0.14);
    pivot.add(arm);

    const shoeBoss = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.07), mats.otisGreenDark);
    shoeBoss.position.set(0, brakeR + 0.1, sz * 0.11);
    pivot.add(shoeBoss);

    const shoeMesh = createSolidBrakeShoe(sz);
    shoeMesh.position.set(0, brakeR + 0.1, -sz * 0.24);
    pivot.add(shoeMesh);

    const lSpring = new THREE.Mesh(lowerSpringGeo, mats.machinedSteel);
    lSpring.rotation.x = Math.PI / 2;
    lSpring.position.set(0, 0.05, sz * 0.2);
    pivot.add(lSpring);
    lowerSprings.push(lSpring);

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

  for (const sx of [-secShaftL / 2 + 0.05, secShaftL / 2 - 0.05]) {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.34), mats.castIron);
    pillow.position.set(sx, -0.06, 0);
    secAssembly.add(pillow);
  }

  const secSheaveGroup = new THREE.Group();
  secSheaveGroup.name = 'SecondarySheave_UGroove_28in';
  const secRimGeo = createGroovedSheaveGeometry(secR, grooves, pitch, 0.014);
  const secRim = new THREE.Mesh(secRimGeo, mats.castIron);
  secRim.rotation.z = Math.PI / 2;
  secRim.userData = { grooveProfile: 'U-groove' };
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

  let blowerAngle = 0;
  let lastSimTime = 0;

  return {
    root,
    driveWorldPos: new THREE.Vector3(driveX, mrY + shaftY, -0.2),
    driveRadius: driveR,
    secWorldPos: new THREE.Vector3(secWorldX, secY, secWorldZ),
    secRadius: secR,
    update(snap) {
      const dt = Math.max(0, Math.min(0.1, snap.simTime - lastSimTime));
      lastSimTime = snap.simTime;
      const m = snap.mechanics;
      const drv = snap.drive;

      rotorGroup.rotation.x = m.driveSheaveAngleRad;
      secSheaveGroup.rotation.x = m.secondarySheaveAngleRad;

      // 2-stage brake arm opening, main spring & lower spring compression, plunger stroke & leather washer damping
      const openRatio = m.brakeOpenRatio;
      const stroke = m.brakePlungerStroke ?? openRatio;
      const openAngle = openRatio * 0.062;
      brakeArmPivots.left.rotation.x = openAngle;
      brakeArmPivots.right.rotation.x = -openAngle;
      mainBrakeSpring.scale.y = 1 - openRatio * 0.1;
      manualBrakePivot.rotation.x = openRatio * 0.18;
      bsPlunger.position.z = -0.05 - openRatio * 0.014;
      bsBoxMat.emissive.setHex(openRatio > 0.5 ? 0x10b981 : 0x000000);

      for (let i = 0; i < lowerSprings.length; i += 1) {
        lowerSprings[i].scale.y = 1 - openRatio * 0.16;
      }
      for (let i = 0; i < brakePlungers.length; i += 1) {
        const p = brakePlungers[i];
        p.mesh.position.z = p.sz * (0.26 - stroke * 0.036);
      }
      for (let i = 0; i < leatherWashers.length; i += 1) {
        const w = leatherWashers[i];
        w.mesh.scale.y = 1 - stroke * 0.16;
      }

      // Subtle warm glow on brake magnet coil collar during full picking vs economy holding
      if (m.brakeStage === 'PICKING') {
        brakeCoilMat.emissive.setHex(0xb45309);
      } else if (m.brakeStage === 'HOLDING') {
        brakeCoilMat.emissive.setHex(0x451a03);
      } else {
        brakeCoilMat.emissive.setHex(0x000000);
      }

      for (let i = 0; i < oilChains.length; i += 1) {
        oilChains[i].rotation.x = m.driveSheaveAngleRad * 0.35;
      }

      // 115 V AC squirrel-cage cooling blower spins whenever MG set is running
      if (drv.mgState !== 'OFF') {
        blowerAngle += dt * 42.0;
        blowerImpeller.rotation.z = blowerAngle;
      }

      // Discrete reaction-type carbon brush commutator sparking under load (> 65 A) & regeneration
      const absA = Math.abs(drv.armatureCurrentA);
      const spinning = Math.abs(m.driveRpm) > 4;
      if (absA > 65 && spinning) {
        const loadFrac = Math.min(1, (absA - 65) / 185);
        const flicker = 0.5 + 0.5 * Math.sin(snap.simTime * 87.3);
        commSparkLight.color.setHex(drv.isRegenerating ? 0x67e8f9 : 0x93c5fd);
        commSparkLight.intensity = loadFrac * 4.8 * flicker;

        for (let i = 0; i < brushSparks.length; i += 1) {
          const sp = brushSparks[i];
          const pulse = Math.sin(snap.simTime * 113.0 + sp.phase) * Math.sin(snap.simTime * 47.0 + sp.phase * 2.1);
          const vis = Math.max(0, pulse) * loadFrac;
          sp.mat.color.setHex(drv.isRegenerating ? 0x67e8f9 : 0xe0f2fe);
          sp.mat.opacity = vis * 0.95;
          sp.mesh.scale.setScalar(0.45 + vis * 1.35);
        }
      } else {
        commSparkLight.intensity = 0;
        for (let i = 0; i < brushSparks.length; i += 1) {
          brushSparks[i].mat.opacity = 0;
        }
      }
    },
  };
}
