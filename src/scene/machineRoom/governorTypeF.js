import * as THREE from 'three';
import { SAFETY_HOISTWAY_SPEC } from '../../specs/index.js';

/**
 * High-detail L2/L3 3D Builder for the Otis Type F Centrifugal Flyball Overspeed Governor
 * (φ17.25 in V-groove sheave, bevel gear drive, articulated twin flyball weights & collar,
 * electrical overspeed trip switch, and mechanical rope-gripping jaws).
 */
export function buildGovernorTypeF(mats, { mrY }) {
  const govSpec = SAFETY_HOISTWAY_SPEC.governor;
  const root = new THREE.Group();
  root.name = 'OtisTypeF_Governor';
  root.position.set(-1.32, mrY, -1.08);

  const rGov = govSpec.minSheavePitchDiameter6Strand.value / 2; // 17.25 in / 2 = 0.219 m

  // Heavy flared cast-iron pedestal stand
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.46), mats.castIron);
  foot.position.y = 0.03;
  root.add(foot);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 0.56, 18), mats.otisGreen);
  pedestal.position.y = 0.34;
  root.add(pedestal);

  // Horizontal shaft bearing boss & bevel gear housing
  const gearHead = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.24), mats.otisGreenDark);
  gearHead.position.set(0, 0.62, 0);
  root.add(gearHead);

  // Machined φ17.25 in V-Groove Governor Sheave (rotating on Z axis)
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

  // Twin vertical 3/8" governor steel ropes descending through floor slot
  const ropeGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.72, 8);
  for (const sx of [-rGov + 0.01, rGov - 0.01]) {
    const rope = new THREE.Mesh(ropeGeo, mats.machinedSteel);
    rope.position.set(sx, 0.26, 0.17);
    root.add(rope);
  }

  // Mechanical Rope-Gripping Jaw Assembly & Electrical Overspeed Switch Box
  const jawBlock = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.11), mats.redSafety);
  jawBlock.position.set(rGov + 0.05, 0.42, 0.17);
  root.add(jawBlock);

  const switchBox = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.09), mats.castIron);
  switchBox.position.set(-0.22, 0.84, 0);
  root.add(switchBox);

  // --- Articulated Centrifugal Flyball Spindle & Linkage ---
  const spindleGroup = new THREE.Group();
  spindleGroup.position.set(0, 0.71, 0);
  root.add(spindleGroup);

  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 14), mats.machinedSteel);
  spindle.position.y = 0.21;
  spindleGroup.add(spindle);

  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 14), mats.brass);
  topCap.position.y = 0.41;
  spindleGroup.add(topCap);

  // Sliding brass speed collar (rises as flyballs swing outward)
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
  let lastTimeS = 0;

  return {
    root,
    update(snap) {
      const dt = Math.max(0, Math.min(0.1, snap.timeS - lastTimeS));
      lastTimeS = snap.timeS;
      const m = snap.mechanics;

      sheaveGroup.rotation.z = m.governorSheaveAngleRad;

      // Spin vertical flyball spindle proportional to car speed
      const omega = (Math.abs(m.carV) / rGov) * 1.8;
      spinAngle += omega * dt;
      spindleGroup.rotation.y = spinAngle;

      // Swing flyball arms outward & lift sliding brass collar
      const swing = 0.22 + m.flyballAngleRad * 0.85;
      for (const a of flyballArms) {
        a.pivot.rotation.z = a.side * swing;
      }
      collar.position.y = 0.08 + Math.sin(swing) * 0.11;
    },
  };
}
