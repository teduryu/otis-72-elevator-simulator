import * as THREE from 'three';
import { CAR_LANDING_SPEC } from '../../specs/index.js';

/**
 * High-Detail Otis Type 6970A DC Harmonic Door Operator + Type AU / 6178A Flat-Track Hanger
 * + Center-Opening Car Doors + Clutch / Retiring Cam Vane (mounted as child of Car Group).
 *
 * Stage 3 Authentic Operation:
 * - Rotating 1/2 HP DC door motor pulley & belt-driven reducer flywheel synced to motorShaftAngleRad
 * - Hydraulic oil-check dashpot piston rod stroking during end-of-stroke cushioning
 * - Smooth 2-stage retiring cam vane expansion (vaneSpreadRatio) engaging 6940A before panels slide
 * - Interactive rubber safety edge astragals with visual retraction & flash on reversal
 */
export function buildDoorOperator6970A(mats) {
  const cabSpec = CAR_LANDING_SPEC.cab;
  const doorSpec = CAR_LANDING_SPEC.doorOperator;
  const hSpec = CAR_LANDING_SPEC.hoistwayDoors;

  const h = cabSpec.interiorHeightYEst.value;
  const d = cabSpec.interiorDepthZEst.value;
  const openW = doorSpec.clearOpeningWidth.value; // 1.067 m (42 in)
  const openH = doorSpec.clearOpeningHeight.value; // 2.134 m (84 in)
  const panelW = openW / 2;
  const rollerR = hSpec.hangerRollerOD.value / 2; // 3-1/4 in / 2 = 0.0413 m

  const root = new THREE.Group();
  root.name = 'Otis6970A_DoorOperator';

  // --- 1. Otis Type 6970A Machine Assembly on Car Top (+Z header) ---
  const opGroup = new THREE.Group();
  opGroup.position.set(0, h + 0.24, d / 2 - 0.14);
  root.add(opGroup);

  const hangerTrack = new THREE.Mesh(new THREE.BoxGeometry(openW * 1.92, 0.055, 0.04), mats.darkSteel);
  hangerTrack.position.set(0, -0.14, 0.27);
  opGroup.add(hangerTrack);

  // Cast-iron gear reducer housing (center-left)
  const gearBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.2), mats.otisGreen);
  gearBox.position.set(-0.22, 0.02, 0);
  opGroup.add(gearBox);

  // 1/2 HP DC Door Motor coupled to gear reducer + live rotating pulley & V-belt drive
  const dcMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 20), mats.otisGreenDark);
  dcMotor.rotation.z = Math.PI / 2;
  dcMotor.position.set(-0.54, 0.02, 0);
  opGroup.add(dcMotor);

  const motorPulley = new THREE.Group();
  motorPulley.position.set(-0.73, 0.02, 0);
  const pulleyWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.032, 18), mats.machinedSteel);
  pulleyWheel.rotation.z = Math.PI / 2;
  motorPulley.add(pulleyWheel);
  const pulleySpoke = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.12, 0.018), mats.brass);
  motorPulley.add(pulleySpoke);
  opGroup.add(motorPulley);

  const reducerFlywheel = new THREE.Group();
  reducerFlywheel.position.set(-0.37, 0.02, 0);
  const flyRim = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.026, 20), mats.castIron);
  flyRim.rotation.z = Math.PI / 2;
  reducerFlywheel.add(flyRim);
  const flyMark = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.17, 0.016), mats.otisGreen);
  reducerFlywheel.add(flyMark);
  opGroup.add(reducerFlywheel);

  // Hydraulic Oil-Check Dashpot Cylinder & live stroking piston rod (end-of-stroke cushioning)
  const dashpot = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.24, 14), mats.castIron);
  dashpot.rotation.z = Math.PI / 2;
  dashpot.position.set(0.32, 0.06, -0.02);
  opGroup.add(dashpot);

  const dashpotRod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 10), mats.machinedSteel);
  dashpotRod.rotation.z = Math.PI / 2;
  dashpotRod.position.set(0.16, 0.06, -0.02);
  opGroup.add(dashpotRod);

  // Rotating Harmonic Crank Arm (0..170 deg)
  const crankPivot = new THREE.Group();
  crankPivot.position.set(-0.22, 0.02, 0.12);
  const crankLen = 0.26;
  const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.048, crankLen, 0.024), mats.redSafety);
  crankArm.position.y = crankLen / 2;
  crankPivot.add(crankArm);
  const crankPin = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.045, 10), mats.brass);
  crankPin.rotation.x = Math.PI / 2;
  crankPin.position.y = crankLen;
  crankPivot.add(crankPin);
  opGroup.add(crankPivot);

  // Articulated Drive Connecting Rod (from crank pin to right-door hanger bracket)
  const driveRod = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1, 8), mats.machinedSteel);
  opGroup.add(driveRod);

  // F-24 / A-30: Exact tangent V-belt loop connecting motor pulley (r=0.068) & reducer flywheel (r=0.095)
  const beltDx = 0.36;
  const beltR1 = 0.068;
  const beltR2 = 0.095;
  const beltAngle = Math.asin((beltR2 - beltR1) / beltDx);
  const beltLen = Math.sqrt(beltDx * beltDx - (beltR2 - beltR1) ** 2);
  const beltMidY = (beltR1 + beltR2) * 0.5;
  const vBelt = new THREE.Mesh(new THREE.BoxGeometry(beltLen, 0.014, 0.018), mats.carbonBrush);
  vBelt.name = 'Operator_VBelt';
  vBelt.position.set(-0.55, 0.02 + beltMidY, 0);
  vBelt.rotation.z = beltAngle;
  opGroup.add(vBelt);
  const vBeltLower = new THREE.Mesh(new THREE.BoxGeometry(beltLen, 0.014, 0.018), mats.carbonBrush);
  vBeltLower.position.set(-0.55, 0.02 - beltMidY, 0);
  vBeltLower.rotation.z = -beltAngle;
  opGroup.add(vBeltLower);

  // F-24 / A-30: Left-door synchronization link across center-opening header (translates with door motion)
  const syncLink = new THREE.Mesh(new THREE.BoxGeometry(openW * 0.92, 0.016, 0.016), mats.machinedSteel);
  syncLink.name = 'DoorSyncLink_Left';
  syncLink.position.set(0, -0.09, 0.23);
  opGroup.add(syncLink);

  // F-24: Cam switch box & Car Gate Switch (GS) housing
  const camSwitchBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.09), mats.castIron);
  camSwitchBox.name = 'Operator_CamSwitchBox';
  camSwitchBox.position.set(-0.02, 0.05, -0.08);
  opGroup.add(camSwitchBox);

  const gsMat = mats.otisGreenDark.clone();
  const gsHousing = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.075, 0.065), gsMat);
  gsHousing.name = 'CarGateSwitch_GS';
  gsHousing.position.set(0.14, -0.1, 0.12);
  opGroup.add(gsHousing);

  // --- 2. Center-Opening Stainless Steel Car Door Panels + 6178A Hanger Rollers + Clutch Vane ---
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x9aa7b4,
    metalness: 0.78,
    roughness: 0.3,
  });
  const safetyEdgeMat = mats.carbonBrush.clone();

  function createDoorPanel(side) {
    const g = new THREE.Group();
    // A-26: Car door plane at z = d/2 + 0.13 (0.97 m) -> 43 mm clearance to landing door rear face
    g.position.set(side * (panelW / 2), 0, d / 2 + 0.13);

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(panelW - 0.008, openH, 0.042), doorMat);
    leaf.position.y = openH / 2;
    g.add(leaf);

    // Rubber safety edge astragal on leading edge (interactive reversal shoe)
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.024, openH, 0.048), safetyEdgeMat);
    edge.name = side < 0 ? 'DoorSafetyEdge_L' : 'DoorSafetyEdge_R';
    edge.userData = { interactiveType: 'safetyEdge' };
    const edgeBaseX = -side * (panelW / 2 - 0.012);
    edge.position.set(edgeBaseX, openH / 2, 0);
    g.add(edge);

    // Type AU / 6178A Hanger Bracket + Twin φ3-1/4" Rollers riding on flat track
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(panelW * 0.78, 0.11, 0.03), mats.darkSteel);
    bracket.position.set(0, openH + 0.06, 0);
    g.add(bracket);

    const rollers = [];
    for (const rx of [-panelW * 0.28, panelW * 0.28]) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(rollerR, rollerR, 0.02, 18), mats.machinedSteel);
      roller.rotation.x = Math.PI / 2;
      roller.position.set(rx, openH + 0.1, 0);
      g.add(roller);
      rollers.push(roller);
    }

    root.add(g);
    return { group: g, rollers, edge, edgeBaseX, side };
  }

  const leftDoor = createDoorPanel(-1);
  const rightDoor = createDoorPanel(1);

  // Otis Clutch / Retiring Cam Vane on Right Door Panel (aligned with 6940A pick-up rollers at world x=0.06, z=0.995)
  const vaneGroup = new THREE.Group();
  vaneGroup.position.set(-panelW / 2 + 0.06, openH - 0.02, 0.018);
  const vaneBlade = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.26, 0.02), mats.brass);
  vaneGroup.add(vaneBlade);
  rightDoor.group.add(vaneGroup);

  const _pA = new THREE.Vector3();
  const _pB = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _mid = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);

  return {
    root,
    update(snap) {
      const dState = snap.door;
      const offset = dState.panelOffsetM;

      leftDoor.group.position.x = -panelW / 2 - offset;
      rightDoor.group.position.x = panelW / 2 + offset;

      // Spin 6178A hanger rollers proportionally to panel slide
      const rollerAngle = offset / rollerR;
      for (const r of leftDoor.rollers) r.rotation.z = rollerAngle;
      for (const r of rightDoor.rollers) r.rotation.z = -rollerAngle;

      // 6970A DC door motor pulley & reducer flywheel rotation
      const motorAng = dState.motorShaftAngleRad ?? 0;
      motorPulley.rotation.x = motorAng;
      reducerFlywheel.rotation.x = motorAng * 0.38;

      // Hydraulic oil-check dashpot piston rod strokes inward during end-of-stroke cushioning
      const dashStroke = dState.dashpotStrokeRatio ?? 0;
      dashpotRod.position.x = 0.16 + dashStroke * 0.075;

      // Harmonic crank sweeps 0..170°
      crankPivot.rotation.z = -dState.crankAngleRad;

      // Connect crank pin to right-door top linkage bracket in opGroup local space
      const pinX = -0.22 + Math.sin(dState.crankAngleRad) * crankLen;
      const pinY = 0.02 + Math.cos(dState.crankAngleRad) * crankLen;
      _pA.set(pinX, pinY, 0.14);
      _pB.set(panelW / 2 + offset - 0.12, -0.1, 0.25);
      _dir.subVectors(_pB, _pA);
      const len = _dir.length();
      _mid.addVectors(_pA, _pB).multiplyScalar(0.5);
      driveRod.position.copy(_mid);
      driveRod.scale.set(1, len, 1);
      driveRod.quaternion.setFromUnitVectors(_up, _dir.normalize());

      // Translate left-door sync link cleanly with panel opening
      syncLink.position.x = -offset * 0.5;

      // Strict 2-stage retiring cam vane expansion (engages 6940A rollers BEFORE panels begin sliding)
      const spread = dState.vaneSpreadRatio ?? (dState.vaneEngaged ? 1 : 0);
      vaneGroup.position.z = 0.018 + spread * 0.018;

      // Safety edge astragal visual retraction & amber warning highlight on reversal
      const gsClosed = Boolean(dState.gateSwitchClosed ?? dState.interlockClosed);
      gsMat.emissive.setHex(gsClosed ? 0x16a34a : 0xd97706);

            const edgeHit = Boolean(dState.safetyEdgeTriggered);
      safetyEdgeMat.emissive.setHex(edgeHit ? 0xd97706 : 0x000000);
      leftDoor.edge.position.x = leftDoor.edgeBaseX - (edgeHit ? 0.012 : 0);
      rightDoor.edge.position.x = rightDoor.edgeBaseX + (edgeHit ? 0.012 : 0);
    },
  };
}
