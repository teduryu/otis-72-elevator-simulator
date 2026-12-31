import * as THREE from 'three';
import { CAR_LANDING_SPEC } from '../../specs/index.js';

/**
 * High-Detail Otis Type 6970A DC Harmonic Door Operator + Type AU / 6178A Flat-Track Hanger
 * + Center-Opening Car Doors + Clutch / Retiring Cam Vane (mounted as child of Car Group).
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

  // Steel mounting frame & flat-track hanger rail
  const hangerTrack = new THREE.Mesh(new THREE.BoxGeometry(openW * 1.92, 0.055, 0.04), mats.darkSteel);
  hangerTrack.position.set(0, -0.14, 0.18);
  opGroup.add(hangerTrack);

  // Cast-iron gear reducer housing (center-left)
  const gearBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.2), mats.otisGreen);
  gearBox.position.set(-0.22, 0.02, 0);
  opGroup.add(gearBox);

  // 1/2 HP DC Door Motor coupled to gear reducer
  const dcMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 20), mats.otisGreenDark);
  dcMotor.rotation.z = Math.PI / 2;
  dcMotor.position.set(-0.54, 0.02, 0);
  opGroup.add(dcMotor);

  // Hydraulic Oil-Check Dashpot Cylinder (end-of-stroke cushioning)
  const dashpot = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.24, 14), mats.castIron);
  dashpot.rotation.z = Math.PI / 2;
  dashpot.position.set(0.32, 0.06, -0.02);
  opGroup.add(dashpot);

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

  // --- 2. Center-Opening Stainless Steel Car Door Panels + 6178A Hanger Rollers + Clutch Vane ---
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x9aa7b4,
    metalness: 0.78,
    roughness: 0.3,
  });

  function createDoorPanel(side) {
    const g = new THREE.Group();
    g.position.set(side * (panelW / 2), 0, d / 2 + 0.04);

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(panelW - 0.008, openH, 0.042), doorMat);
    leaf.position.y = openH / 2;
    g.add(leaf);

    // Rubber safety edge astragal on leading edge
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.024, openH, 0.048), mats.carbonBrush);
    edge.position.set(-side * (panelW / 2 - 0.012), openH / 2, 0);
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
    return { group: g, rollers };
  }

  const leftDoor = createDoorPanel(-1);
  const rightDoor = createDoorPanel(1);

  // Otis Clutch / Retiring Cam Vane on Right Door Panel (engages 6940A landing interlock rollers)
  const vaneGroup = new THREE.Group();
  vaneGroup.position.set(-panelW * 0.32, openH - 0.08, 0.04);
  const vaneBlade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.36, 0.025), mats.brass);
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

      // Harmonic crank sweeps 0..170°
      crankPivot.rotation.z = -dState.crankAngleRad;

      // Connect crank pin to right-door top linkage bracket in opGroup local space
      const pinX = -0.22 + Math.sin(dState.crankAngleRad) * crankLen;
      const pinY = 0.02 + Math.cos(dState.crankAngleRad) * crankLen;
      _pA.set(pinX, pinY, 0.14);
      _pB.set(panelW / 2 + offset - 0.12, -0.1, 0.16);
      _dir.subVectors(_pB, _pA);
      const len = _dir.length();
      _mid.addVectors(_pA, _pB).multiplyScalar(0.5);
      driveRod.position.copy(_mid);
      driveRod.scale.set(1, len, 1);
      driveRod.quaternion.setFromUnitVectors(_up, _dir.normalize());

      // Retiring cam vane expands slightly outward (+Z) when engaged with 6940A interlock
      vaneGroup.position.z = dState.vaneEngaged ? 0.068 : 0.04;
    },
  };
}
