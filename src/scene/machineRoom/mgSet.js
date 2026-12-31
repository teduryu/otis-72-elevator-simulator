import * as THREE from 'three';
import { POWER_CONTROL_SPEC } from '../../specs/index.js';

/**
 * High-detail L2/L3 3D Builder for the Otis Inline 3-Machine DC Motor-Generator (MG) Set
 * (4-pole 1,800 RPM AC Induction Motor + Ward-Leonard Main DC Generator + 115 V DC Exciter).
 */
export function buildMgSet(mats, { mrY }) {
  const mgSpec = POWER_CONTROL_SPEC.mgSet;
  const root = new THREE.Group();
  root.name = 'OtisDC_MGSet';
  root.position.set(-1.72, mrY, 0.85);

  const bedW = mgSpec.bedplateWidthEst.value;
  const bedL = mgSpec.bedplateLengthEst.value;
  const bedH = 0.16;
  const shaftY = 0.48;

  // Rubber vibration isolation pads under common cast-iron bedplate
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.18), mats.carbonBrush);
      pad.position.set(sx * (bedW * 0.4), 0.0175, sz * (bedL * 0.42));
      root.add(pad);
    }
  }

  // Heavy cast-iron common bedplate
  const bed = new THREE.Mesh(new THREE.BoxGeometry(bedW, bedH, bedL), mats.castIron);
  bed.position.y = 0.035 + bedH / 2;
  root.add(bed);

  // --- 1. AC 4-Pole 1,800 RPM Induction Motor (Rear, Z = -0.54) ---
  const acGroup = new THREE.Group();
  acGroup.position.set(0, shaftY, -0.54);
  const acBody = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.56, 28), mats.otisGreen);
  acBody.rotation.x = Math.PI / 2;
  acGroup.add(acBody);

  // Axial cooling fins around AC motor housing
  for (let f = 0; f < 16; f += 1) {
    const ang = (f / 16) * Math.PI * 2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.03, 0.48), mats.otisGreenDark);
    fin.position.set(Math.cos(ang) * 0.252, Math.sin(ang) * 0.252, 0);
    fin.rotation.z = ang;
    acGroup.add(fin);
  }
  // Conduit terminal box on side (+X)
  const acTerm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.14), mats.castIron);
  acTerm.position.set(0.26, 0.05, 0);
  acGroup.add(acTerm);
  root.add(acGroup);

  // --- 2. Ward-Leonard DC Main Generator (Center, Z = +0.12) ---
  const genGroup = new THREE.Group();
  genGroup.position.set(0, shaftY, 0.12);
  const genYoke = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.52, 28), mats.otisGreen);
  genYoke.rotation.x = Math.PI / 2;
  genGroup.add(genYoke);

  // End bells & open brush-inspection window housing
  const endBell = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.16, 24), mats.otisGreenDark);
  endBell.rotation.x = Math.PI / 2;
  endBell.position.z = 0.32;
  genGroup.add(endBell);

  // Heavy copper busbar terminal block on top of generator
  const busBase = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.18), mats.bakelite);
  busBase.position.set(0, 0.285, 0);
  genGroup.add(busBase);
  for (const bx of [-0.055, 0.055]) {
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.06, 0.08), mats.copper);
    lug.position.set(bx, 0.32, 0);
    genGroup.add(lug);
  }
  root.add(genGroup);

  // --- 3. 115 V DC Exciter Generator (Front, Z = +0.66) ---
  const excGroup = new THREE.Group();
  excGroup.position.set(0, shaftY, 0.66);
  const excBody = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.3, 24), mats.otisGreen);
  excBody.rotation.x = Math.PI / 2;
  excGroup.add(excBody);
  root.add(excGroup);

  // Mounting feet connecting all 3 machines to bedplate
  for (const zPos of [-0.54, 0.12, 0.66]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.42, shaftY - bedH - 0.16, 0.28), mats.otisGreenDark);
    foot.position.set(0, bedH + 0.035 + (shaftY - bedH - 0.16) / 2, zPos);
    root.add(foot);
  }

  // --- 4. Common Rotating Shaft, Flexible Couplings, Generator Commutator & Cooling Fan ---
  const rotorGroup = new THREE.Group();
  rotorGroup.position.set(0, shaftY, 0);
  root.add(rotorGroup);

  const mainShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, bedL * 0.94, 18), mats.machinedSteel);
  mainShaft.rotation.x = Math.PI / 2;
  rotorGroup.add(mainShaft);

  // Flanged flexible shaft couplings between AC motor <-> DC gen <-> Exciter
  for (const cz of [-0.21, 0.48]) {
    const coup = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.07, 20), mats.darkSteel);
    coup.rotation.x = Math.PI / 2;
    coup.position.z = cz;
    rotorGroup.add(coup);
  }

  // Visible Generator Copper Commutator & End-Shaft Cooling Fan
  const genComm = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.11, 28), mats.commutator);
  genComm.rotation.x = Math.PI / 2;
  genComm.position.z = 0.4;
  rotorGroup.add(genComm);

  for (let i = 0; i < 6; i += 1) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.014), mats.machinedSteel);
    blade.position.z = 0.85;
    blade.rotation.z = (i / 6) * Math.PI;
    rotorGroup.add(blade);
  }

  // Subtle status indicator light for MG running / Y-Delta start
  const mgGlowMat = new THREE.MeshStandardMaterial({
    color: 0x203528,
    emissive: 0x000000,
    roughness: 0.3,
  });
  const mgBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 12), mgGlowMat);
  mgBeacon.position.set(0.26, shaftY + 0.16, -0.54);
  root.add(mgBeacon);

  return {
    root,
    update(snap) {
      const drv = snap.drive;
      rotorGroup.rotation.z = drv.mgShaftAngleRad;

      if (drv.mgState === 'RUNNING') {
        mgGlowMat.emissive.setHex(0x1fd17a);
      } else if (drv.mgState === 'STARTING_WYE' || drv.mgState === 'STARTING_DELTA') {
        mgGlowMat.emissive.setHex(0xf59e0b);
      } else {
        mgGlowMat.emissive.setHex(0x000000);
      }
    },
  };
}
