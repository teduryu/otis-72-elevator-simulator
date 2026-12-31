import * as THREE from 'three';
import { SAFETY_HOISTWAY_SPEC } from '../../specs/index.js';

function createGovRopeTexture() {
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
  tex.repeat.set(1, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-detail L2/L3 3D Builder for the Otis Type F Centrifugal Flyball Overspeed Governor.
 *
 * Stage 1 Authentic Operation:
 * - Both 3/8" governor rope legs UV-scroll in sync with governorRopeTravelM and freeze when jaws clamp
 * - Articulated flyball collar -> trip latch lever -> weighted rope-gripping jaw linkage
 * - Electrical overspeed switch arm snaps open at 563 fpm; mechanical jaw clamps rope at 600 fpm
 */
export function buildGovernorTypeF(mats, { mrY }) {
  const govSpec = SAFETY_HOISTWAY_SPEC.governor;
  const root = new THREE.Group();
  root.name = 'OtisTypeF_Governor';
  root.position.set(-1.32, mrY, -1.08);

  const rGov = govSpec.minSheavePitchDiameter6Strand.value / 2;

  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.46), mats.castIron);
  foot.position.y = 0.03;
  root.add(foot);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 0.56, 18), mats.otisGreen);
  pedestal.position.y = 0.34;
  root.add(pedestal);

  const gearHead = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.24), mats.otisGreenDark);
  gearHead.position.set(0, 0.62, 0);
  root.add(gearHead);

  const sheaveGroup = new THREE.Group();
  sheaveGroup.position.set(0, 0.62, 0.17);

  const sheaveRim = new THREE.Mesh(new THREE.TorusGeometry(rGov - 0.015, 0.022, 12, 36), mats.castIron);
  sheaveGroup.add(sheaveRim);
  const sheaveHub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.07, 16), mats.otisGreen);
  sheaveHub.rotation.x = Math.PI / 2;
  sheaveGroup.add(sheaveHub);
  for (let s = 0; s < 5; s += 1) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.024, rGov * 1.82, 0.018), mats.otisGreenDark);
    spoke.rotation.z = (s / 5) * Math.PI;
    sheaveGroup.add(spoke);
  }
  root.add(sheaveGroup);

  // Moving 3/8" governor rope legs (car-side descending leg at +X, return leg at -X)
  const ropeTexCar = createGovRopeTexture();
  const ropeTexRet = createGovRopeTexture();
  const ropeMatCar = new THREE.MeshStandardMaterial({ map: ropeTexCar, metalness: 0.72, roughness: 0.42 });
  const ropeMatRet = new THREE.MeshStandardMaterial({ map: ropeTexRet, metalness: 0.72, roughness: 0.42 });
  const ropeGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.72, 8);

  const ropeRet = new THREE.Mesh(ropeGeo, ropeMatRet);
  ropeRet.position.set(-rGov + 0.01, 0.26, 0.17);
  root.add(ropeRet);

  const ropeCar = new THREE.Mesh(ropeGeo, ropeMatCar);
  ropeCar.position.set(rGov - 0.01, 0.26, 0.17);
  root.add(ropeCar);

  // Articulated trip latch lever linking flyball collar to weighted rope jaw
  const latchPivot = new THREE.Group();
  latchPivot.position.set(0.08, 0.8, 0.06);
  const latchArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.022), mats.brass);
  latchArm.position.set(0.08, 0, 0);
  latchPivot.add(latchArm);
  const latchRod = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.34, 8), mats.machinedSteel);
  latchRod.position.set(0.16, -0.17, 0.08);
  latchPivot.add(latchRod);
  root.add(latchPivot);

  // Weighted rope-gripping jaw assembly (pivots/drops inward to clamp the car-side rope)
  const jawMat = new THREE.MeshStandardMaterial({ color: 0xb82924, emissive: 0x000000, roughness: 0.45 });
  const jawBlock = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.11), jawMat);
  jawBlock.position.set(rGov + 0.05, 0.42, 0.17);
  root.add(jawBlock);

  // --- F-21: Floor Rope Sleeves/Thimbles, Manual Reset Lever & Wire-and-Lead Calibration Seal ---
  const sleevesGroup = new THREE.Group();
  sleevesGroup.name = 'GovernorFloorRopeSleeves';
  for (const rx of [-rGov + 0.01, rGov - 0.01]) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.065, 12), mats.brass);
    sleeve.position.set(rx, 0.032, 0.17);
    sleevesGroup.add(sleeve);
    const thimble = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.005, 6, 12), mats.machinedSteel);
    thimble.rotation.x = Math.PI / 2;
    thimble.position.set(rx, 0.064, 0.17);
    sleevesGroup.add(thimble);
  }
  root.add(sleevesGroup);

  const resetLeverPivot = new THREE.Group();
  resetLeverPivot.name = 'GovernorManualResetLever';
  resetLeverPivot.userData = { interactiveType: 'govReset' };
  resetLeverPivot.position.set(rGov + 0.1, 0.45, 0.17);
  const resetShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 8), mats.machinedSteel);
  resetShaft.rotation.z = -0.35;
  resetShaft.position.set(0.035, 0.075, 0);
  resetLeverPivot.add(resetShaft);
  const resetKnob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), mats.redSafety);
  resetKnob.position.set(0.068, 0.145, 0);
  resetLeverPivot.add(resetKnob);
  root.add(resetLeverPivot);

  const sealGroup = new THREE.Group();
  sealGroup.name = 'GovernorCalibrationSeal';
  sealGroup.position.set(-0.22, 0.78, 0.065);
  const sealWire = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.002, 6, 16), mats.machinedSteel);
  sealGroup.add(sealWire);
  const leadDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.006, 10), mats.leadSeal);
  leadDisc.rotation.x = Math.PI / 2;
  leadDisc.position.set(0, -0.024, 0);
  sealGroup.add(leadDisc);
  root.add(sealGroup);

  // Electrical overspeed switch housing & snap-action lever
  const switchMat = new THREE.MeshStandardMaterial({ color: 0x1f2328, emissive: 0x000000, roughness: 0.65 });
  const switchBox = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.09), switchMat);
  switchBox.position.set(-0.22, 0.84, 0);
  root.add(switchBox);

  const switchLeverPivot = new THREE.Group();
  switchLeverPivot.position.set(-0.16, 0.84, 0);
  const switchLever = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.016, 0.016), mats.brass);
  switchLever.position.set(0.045, 0, 0);
  switchLeverPivot.add(switchLever);
  root.add(switchLeverPivot);

  const spindleGroup = new THREE.Group();
  spindleGroup.position.set(0, 0.71, 0);
  root.add(spindleGroup);

  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 14), mats.machinedSteel);
  spindle.position.y = 0.21;
  spindleGroup.add(spindle);

  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 14), mats.brass);
  topCap.position.y = 0.41;
  spindleGroup.add(topCap);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.05, 16), mats.brass);
  collar.position.y = 0.1;
  spindleGroup.add(collar);

  const armLen = 0.22;
  const flyballArms = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.025, 0.4, 0);

    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, armLen, 8), mats.machinedSteel);
    rod.position.y = -armLen / 2;
    pivot.add(rod);

    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 16), mats.castIron);
    ball.position.y = -armLen;
    pivot.add(ball);

    spindleGroup.add(pivot);
    flyballArms.push({ pivot, side });
  }

  let spinAngle = 0;
  let lastSimTime = 0;

  return {
    root,
    update(snap) {
      const dt = Math.max(0, Math.min(0.1, snap.simTime - lastSimTime));
      lastSimTime = snap.simTime;
      const m = snap.mechanics;
      const saf = snap.safety;

      sheaveGroup.rotation.z = m.governorSheaveAngleRad;

      // Scroll governor rope textures in sync with governorRopeTravelM (freezes immediately when jaw clamps)
      const govTravel = m.governorRopeTravelM ?? m.ropeTravelM * 0.5;
      ropeTexCar.offset.y = -(govTravel * 3.5) % 1;
      ropeTexRet.offset.y = (govTravel * 3.5) % 1;

      const govSpeed = Math.abs(m.governorRopeV ?? m.carV);
      const omega = (govSpeed / rGov) * 1.8;
      spinAngle += omega * dt;
      spindleGroup.rotation.y = spinAngle;

      const swing = 0.22 + m.flyballAngleRad * 0.85;
      for (const a of flyballArms) {
        a.pivot.rotation.z = a.side * swing;
      }
      collar.position.y = 0.08 + Math.sin(swing) * 0.11;

      // Live mechanical jaw clamp, trip latch articulation, reset lever, and electrical overspeed switch snap
      const tripped = Boolean(saf && saf.govMechanicalTripped);
      const elecTripped = Boolean(saf && saf.govElectricalTripped);
      latchPivot.rotation.z = tripped ? -0.32 : Math.max(0, (swing - 0.5) * 0.35);
      jawBlock.position.x = tripped ? rGov + 0.002 : rGov + 0.05;
      jawBlock.position.y = tripped ? 0.37 : 0.42;
      jawMat.emissive.setHex(tripped ? 0xef4444 : 0x000000);
      resetLeverPivot.rotation.z = tripped ? -0.45 : 0;

      switchLeverPivot.rotation.z = elecTripped ? 0.45 : 0;
      switchMat.emissive.setHex(elecTripped ? 0xd97706 : 0x000000);
    },
  };
}
