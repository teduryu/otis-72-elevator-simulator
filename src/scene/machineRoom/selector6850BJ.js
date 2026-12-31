import * as THREE from 'three';
import { BUILDING_SPEC, POWER_CONTROL_SPEC } from '../../specs/index.js';

/**
 * High-detail L2/L3 3D Builder for the Otis 6850BJ "Pie Plate" Floor Selector
 * (500 fpm geared advance disc, 1F–10F brass contact studs, 6839W1 brush switches,
 * A6839G1 leveling arms, travelling carriage, and 2-inch perforated steel selector tape).
 */
export function buildSelector6850BJ(mats, { mrY }) {
  const selSpec = POWER_CONTROL_SPEC.selector;
  const root = new THREE.Group();
  root.name = 'Otis6850BJ_Selector';
  root.position.set(1.68, mrY, -0.96);

  const fW = selSpec.frameWidthEst.value; // 0.75 m (Z)
  const fH = selSpec.frameHeightEst.value; // 2.0 m (Y)
  const fD = selSpec.frameDepthEst.value; // 0.55 m (X)

  // Vertical stand-up angle-iron frame & heavy cast base
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(fD, 0.06, fW), mats.castIron);
  basePlate.position.y = 0.03;
  root.add(basePlate);

  const topHeader = new THREE.Mesh(new THREE.BoxGeometry(fD, 0.06, fW), mats.castIron);
  topHeader.position.y = fH - 0.03;
  root.add(topHeader);

  for (const sx of [-fD * 0.44, fD * 0.44]) {
    for (const sz of [-fW * 0.44, fW * 0.44]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, fH, 0.035), mats.otisGreenDark);
      post.position.set(sx, fH / 2, sz);
      root.add(post);
    }
  }

  // Twin vertical precision leadscrews / guide rods for carriage travel
  for (const sz of [-0.18, 0.18]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, fH - 0.16, 12), mats.machinedSteel);
    rod.position.set(-0.08, fH / 2, sz);
    root.add(rod);
  }

  // 1F–10F Stationary Brass Floor Contact Bars (horizontal banks along back slate strip)
  const floors = BUILDING_SPEC.floors.value;
  const floorBars = [];
  for (let i = 0; i < floors; i += 1) {
    const ratio = i / (floors - 1);
    const barY = 0.24 + ratio * 1.48;
    const barMat = new THREE.MeshStandardMaterial({
      color: 0xd4ad4f,
      metalness: 0.78,
      roughness: 0.32,
      emissive: 0x000000,
    });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.022, 0.44), barMat);
    bar.position.set(0.08, barY, 0);
    root.add(bar);
    floorBars.push(barMat);
  }

  // --- Travelling Selector Crosshead Carriage + 6839W1 Brush Fingers + A6839G1 Leveling Arms ---
  const carriageGroup = new THREE.Group();
  carriageGroup.position.set(-0.08, 0.24, 0);

  const carriageBeam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.46), mats.otisGreen);
  carriageGroup.add(carriageBeam);

  // Phosphor-bronze brush wiper fingers (6839W1: 1-7/8 in) pressing onto floor contact bars
  const brushLen = selSpec.brushSwitchLength.value;
  for (const sz of [-0.14, 0, 0.14]) {
    const brush = new THREE.Mesh(new THREE.BoxGeometry(brushLen * 2.2, 0.014, 0.022), mats.brass);
    brush.position.set(0.08, 0, sz);
    carriageGroup.add(brush);
  }

  // Leveling switch arms (A6839G1: 2-1/4 in) on front of carriage
  const levArmLen = selSpec.levelingSwitchArmLength.value;
  const levelingIndicatorMat = new THREE.MeshStandardMaterial({ color: 0x45505c, emissive: 0x000000 });
  for (const sy of [-0.032, 0.032]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(levArmLen, 0.014, 0.018), mats.copper);
    arm.position.set(-0.08, sy, 0.16);
    carriageGroup.add(arm);
  }
  const levLight = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), levelingIndicatorMat);
  levLight.position.set(-0.09, 0, -0.18);
  carriageGroup.add(levLight);

  root.add(carriageGroup);

  // --- Iconic Rotating Otis 6850BJ "Pie Plate" Advance Disc (facing -X towards aisle) ---
  const piePlateGroup = new THREE.Group();
  piePlateGroup.position.set(-fD * 0.5 - 0.035, 1.32, 0);

  // Machined brass/steel segmented disc
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.028, 32), mats.machinedSteel);
  disc.rotation.z = Math.PI / 2;
  piePlateGroup.add(disc);

  // Raised copper "pie-slice" commutator contact arcs around the face
  for (let s = 0; s < 6; s += 1) {
    const ang = (s / 6) * Math.PI * 2;
    const slice = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.14, 0.05), s % 2 === 0 ? mats.copper : mats.brass);
    slice.position.set(-0.016, Math.cos(ang) * 0.11, Math.sin(ang) * 0.11);
    slice.rotation.x = ang;
    piePlateGroup.add(slice);
  }

  // High-visibility orange-red index pointer on Pie Plate
  const pointer = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.21, 0.022), mats.redSafety);
  pointer.position.set(-0.022, 0.09, 0);
  piePlateGroup.add(pointer);

  root.add(piePlateGroup);

  // --- 2-inch Perforated Steel Selector Tape & Top Sprocket Wheel ---
  const tapeW = selSpec.steelTapeWidth.value; // 2 in (~0.0508 m)
  const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, tapeW + 0.02, 20), mats.brass);
  sprocket.rotation.x = Math.PI / 2;
  sprocket.position.set(-0.18, fH + 0.08, -0.22);
  root.add(sprocket);

  const steelTape = new THREE.Mesh(new THREE.BoxGeometry(0.004, fH + 0.35, tapeW), mats.machinedSteel);
  steelTape.position.set(-0.27, fH / 2 - 0.08, -0.22);
  root.add(steelTape);

  return {
    root,
    update(snap) {
      const sel = snap.selector;
      piePlateGroup.rotation.x = sel.piePlateAngleRad;
      sprocket.rotation.z = -sel.piePlateAngleRad * 0.5;
      carriageGroup.position.y = 0.24 + sel.carriageRatio * 1.48;

      // Highlight the currently aligned floor contact bar
      const activeIdx = Math.max(0, Math.min(floors - 1, sel.currentFloor - 1));
      for (let i = 0; i < floorBars.length; i += 1) {
        floorBars[i].emissive.setHex(i === activeIdx ? 0x6b4408 : 0x000000);
      }
      levelingIndicatorMat.emissive.setHex(sel.inLevelingZone ? 0x38bdf8 : 0x000000);
    },
  };
}
