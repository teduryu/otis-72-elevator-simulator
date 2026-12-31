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

  // --- Architectural Concrete Floor, Steel I-Beams & Safety-Yellow Rope Slot Curbs ---
  const w = BUILDING_SPEC.hoistwayWidthX.value + 3.0;
  const d = BUILDING_SPEC.hoistwayDepthZ.value + 2.8;
  const slabT = BUILDING_SPEC.machineRoomFloorThickness.value;

  const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(w, slabT, d), mats.concrete);
  floorSlab.position.set(0, mrY - slabT / 2, 0);
  root.add(floorSlab);

  // Dark recessed floor-slot insert inside the rope cutout curb
  const slotVoid = new THREE.Mesh(
    new THREE.PlaneGeometry(0.48, 1.12),
    new THREE.MeshBasicMaterial({ color: 0x070a0e })
  );
  slotVoid.rotation.x = -Math.PI / 2;
  slotVoid.position.set(-0.44, mrY + 0.004, -0.24);
  root.add(slotVoid);

  // Twin steel structural I-beams supporting the 12,000 lb Otis #72 Machine
  for (const bz of [-0.72, 0.32]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 0.14), mats.darkSteel);
    beam.position.set(-0.05, mrY - slabT - 0.12, bz);
    root.add(beam);
  }

  // Safety-yellow hazard curb framing the hoistway rope cutout beneath the #72 drive sheave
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

  // Overhead Industrial Enamel Pendant Lamps (2 warm work lights, physical candela scale)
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

  // --- 5 High-Detail Otis Machine Room Equipment Assemblies ---
  const otis72 = buildOtis72Machine(mats, { mrY, secY });
  const mgSet = buildMgSet(mats, { mrY });
  const controller = buildController69UA(mats, { mrY });
  const selector = buildSelector6850BJ(mats, { mrY });
  const governor = buildGovernorTypeF(mats, { mrY });

  root.add(otis72.root, mgSet.root, controller.root, selector.root, governor.root);

  return {
    root,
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
    },
  };
}
