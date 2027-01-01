import * as THREE from 'three';
import { BUILDING_SPEC } from '../../specs/index.js';
import { createMachineRoomMaterials } from './materials.js';
import { buildOtis72Machine } from './otis72Machine.js';
import { buildMgSet } from './mgSet.js';
import { buildController69UA } from './controller69UA.js';
import { buildSelector6850BJ } from './selector6850BJ.js';
import { buildGovernorTypeF } from './governorTypeF.js';

/**
 * Phase 2 High-Detail Machine Room Assembly.
 * Composes concrete floor with hazard-bordered rope cutouts, steel machine I-beams,
 * industrial pendant lighting, and all 5 Otis machine-room assemblies.
 */
export function buildMachineRoomAssembly({ elev }) {
  const mrY = elev.machineRoomFloorY;
  const secY = elev.secondarySlabY;
  const mats = createMachineRoomMaterials();

  const root = new THREE.Group();
  root.name = 'MachineRoomAssembly';

  const w = BUILDING_SPEC.hoistwayWidthX.value + 3.0;
  const d = BUILDING_SPEC.hoistwayDepthZ.value + 2.8;
  const slabT = BUILDING_SPEC.machineRoomFloorThickness.value;

  const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(w, slabT, d), mats.concrete);
  floorSlab.position.set(0, mrY - slabT / 2, 0);
  root.add(floorSlab);

  const slotVoid = new THREE.Mesh(
    new THREE.PlaneGeometry(0.48, 1.12),
    new THREE.MeshBasicMaterial({ color: 0x070a0e })
  );
  slotVoid.rotation.x = -Math.PI / 2;
  slotVoid.position.set(-0.44, mrY + 0.004, -0.24);
  root.add(slotVoid);

  for (const bz of [-0.72, 0.32]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 0.14), mats.darkSteel);
    beam.position.set(-0.05, mrY - slabT - 0.12, bz);
    root.add(beam);
  }

  const curbY = mrY + 0.012;
  const curbParts = [
    [0.52, 0.024, 0.04, -0.44, -0.82],
    [0.52, 0.024, 0.04, -0.44, 0.34],
    [0.04, 0.024, 1.2, -0.7, -0.24],
    [0.04, 0.024, 1.2, -0.18, -0.24],
  ];
  for (const [cw, ch, cd, cx, cz] of curbParts) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), mats.hazardStripe);
    curb.position.set(cx, curbY, cz);
    root.add(curb);
  }

  const ceilY = elev.machineRoomCeilingY;
  const lampGlow = new THREE.MeshBasicMaterial({ color: 0xfff3d6 });
  for (const [lx, lz] of [[-0.6, 0.3], [1.1, -0.2]]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.45, 8), mats.darkSteel);
    rod.position.set(lx, ceilY - 0.225, lz);
    root.add(rod);

    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.12, 18, 1, true), mats.otisGreenDark);
    shade.position.set(lx, ceilY - 0.48, lz);
    root.add(shade);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), lampGlow);
    bulb.position.set(lx, ceilY - 0.54, lz);
    root.add(bulb);

    const pt = new THREE.PointLight(0xffe6bd, 14.0, 14);
    pt.position.set(lx, ceilY - 0.62, lz);
    root.add(pt);
  }

  const otis72 = buildOtis72Machine(mats, { mrY, secY });
  const mgSet = buildMgSet(mats, { mrY });
  const controller = buildController69UA(mats, { mrY });
  const selector = buildSelector6850BJ(mats, { mrY });
  const governor = buildGovernorTypeF(mats, { mrY });

  // --- F-21: Wall-Mounted Main Disconnect Switch Box & Floor Steel Cable Troughs ---
  const disconnectGroup = new THREE.Group();
  disconnectGroup.name = 'MainDisconnectSwitchBox';
  disconnectGroup.userData = { interactiveType: 'mainDisconnect' };
  disconnectGroup.position.set(w / 2 - 0.14, mrY + 1.48, 1.38);
  const discCabinet = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 0.34), mats.galvanizedSteel);
  disconnectGroup.add(discCabinet);
  const discHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.03), mats.redSafety);
  discHandle.name = 'MainDisconnectHandle';
  discHandle.position.set(-0.08, 0.06, 0.19);
  discHandle.rotation.z = 0.25;
  disconnectGroup.add(discHandle);
  const discConduit = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.2, 10), mats.darkSteel);
  discConduit.position.set(0, -0.88, 0);
  disconnectGroup.add(discConduit);
  const discWarning = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.09, 0.22), mats.hazardStripe);
  discWarning.position.set(-0.115, 0.14, 0);
  disconnectGroup.add(discWarning);

  const troughGroup = new THREE.Group();
  troughGroup.name = 'FloorCableTroughs';
  // Main feeder trough: 69UA (1.78, 0.52) -> #72 Machine (0.36, -0.2)
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.22), mats.galvanizedSteel);
  t1.position.set(1.06, mrY + 0.03, 0.52);
  troughGroup.add(t1);
  // Branch into #72 motor stator
  const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.72), mats.galvanizedSteel);
  t2.position.set(0.36, mrY + 0.03, 0.22);
  troughGroup.add(t2);
  // Cross-room trough to MG Set (-1.72, 0.85)
  const t3 = new THREE.Mesh(new THREE.BoxGeometry(3.46, 0.055, 0.22), mats.galvanizedSteel);
  t3.position.set(0.05, mrY + 0.0275, 0.85);
  troughGroup.add(t3);
  // Instanced cover seam bolts along cross-room trough
  const seamBoltGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6);
  const seamBolts = new THREE.InstancedMesh(seamBoltGeo, mats.machinedSteel, 12);
  seamBolts.name = 'CableTroughBolts_Instanced';
  const tDummy = new THREE.Object3D();
  for (let i = 0; i < 6; i += 1) {
    const bx = -1.35 + i * 0.56;
    for (let j = 0; j < 2; j += 1) {
      tDummy.position.set(bx, mrY + 0.061, 0.85 + (j === 0 ? -0.08 : 0.08));
      tDummy.updateMatrix();
      seamBolts.setMatrixAt(i * 2 + j, tDummy.matrix);
    }
  }
  seamBolts.instanceMatrix.needsUpdate = true;
  troughGroup.add(seamBolts);

  root.add(otis72.root, mgSet.root, controller.root, selector.root, governor.root, disconnectGroup, troughGroup);

  return {
    root,
    mats,
    driveWorldPos: otis72.driveWorldPos,
    driveRadius: otis72.driveRadius,
    secWorldPos: otis72.secWorldPos,
    secRadius: otis72.secRadius,
    update(snap) {
      otis72.update(snap);
      mgSet.update(snap);
      controller.update(snap);
      selector.update(snap);
      governor.update(snap);
      discHandle.rotation.z = snap.ops?.mainDisconnectOpen ? -0.65 : 0.25;
    },
  };
}
