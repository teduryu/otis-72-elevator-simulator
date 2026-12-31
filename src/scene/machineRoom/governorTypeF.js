import * as THREE from 'three';
import { SAFETY_HOISTWAY_SPEC } from '../../specs/index.js';

/**
 * High-detail L2/L3 3D Builder for the Otis Type F Centrifugal Flyball Overspeed Governor
 * with live rope-gripping jaw snap when overspeed mechanical trip occurs.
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

  const ropeGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.72, 8);
  for (const sx of [-rGov + 0.01, rGov - 0.01]) {
    const rope = new THREE.Mesh(ropeGeo, mats.machinedSteel);
    rope.position.set(sx, 0.26, 0.17);
    root.add(rope);
  }

  const jawMat = new THREE.MeshStandardMaterial({ color: 0xb82924, emissive: 0x000000, roughness: 0.45 });
  const jawBlock = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.11), jawMat);
  jawBlock.position.set(rGov + 0.05, 0.42, 0.17);
  root.add(jawBlock);

  const switchMat = new THREE.MeshStandardMaterial({ color: 0x1f2328, emissive: 0x000000, roughness: 0.65 });
  const switchBox = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.09), switchMat);
  switchBox.position.set(-0.22, 0.84, 0);
  root.add(switchBox);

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

      const omega = (Math.abs(m.carV) / rGov) * 1.8;
      spinAngle += omega * dt;
      spindleGroup.rotation.y = spinAngle;

      const swing = 0.22 + m.flyballAngleRad * 0.85;
      for (const a of flyballArms) {
        a.pivot.rotation.z = a.side * swing;
      }
      collar.position.y = 0.08 + Math.sin(swing) * 0.11;

      // Live mechanical jaw clamp & electrical overspeed switch visual state
      const tripped = Boolean(saf && saf.govMechanicalTripped);
      jawBlock.position.x = tripped ? rGov + 0.005 : rGov + 0.05;
      jawMat.emissive.setHex(tripped ? 0xef4444 : 0x000000);
      switchMat.emissive.setHex(saf && saf.govElectricalTripped ? 0xd97706 : 0x000000);
    },
  };
}
