import * as THREE from 'three';
import {
  BUILDING_SPEC,
  SAFETY_HOISTWAY_SPEC,
  CAR_LANDING_SPEC,
} from '../../specs/index.js';

/**
 * Creates a true ISO 7465 T-section elevator guide rail ExtrudeGeometry
 * oriented vertically along +Y (length = railHeight), with the machined blade
 * pointing along +X (caller rotates Y to aim blade toward car or counterweight).
 */
function createTSectionRailGeometry(baseWidth, height, bladeThickness, length) {
  const flangeThickness = Math.max(0.014, bladeThickness * 0.85);
  const halfB = baseWidth / 2;
  const halfT = bladeThickness / 2;

  // 2D cross-section in XY: base along Y (-halfB..+halfB), blade protruding along +X (0..height)
  const shape = new THREE.Shape();
  shape.moveTo(0, -halfB);
  shape.lineTo(flangeThickness, -halfB);
  shape.lineTo(flangeThickness, -halfT);
  shape.lineTo(height, -halfT);
  shape.lineTo(height, halfT);
  shape.lineTo(flangeThickness, halfT);
  shape.lineTo(flangeThickness, halfB);
  shape.lineTo(0, halfB);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
    steps: 1,
  });
  // Rotate so extrusion depth (+Z) runs vertically upward along +Y (0..length)
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Builds full-height ISO T140-1/B Car Guide Rails (±X), ISO T127-2/B Counterweight Guide Rails (-Z),
 * instanced steel wall brackets every 2.5 m, and upper/lower L7S final limit switches.
 */
export function buildGuideRails(mats, { elev }) {
  const root = new THREE.Group();
  root.name = 'ISO7465_GuideRails';

  const railSpecs = SAFETY_HOISTWAY_SPEC.guideRails;
  const carSpec = railSpecs.carRail;
  const cwtSpec = railSpecs.cwtRail;
  const railLen = elev.machineRoomFloorY - 0.35;

  // Car rail X placement (blade tip clears cab exterior)
  const carRailWallX = BUILDING_SPEC.hoistwayWidthX.value / 2 - 0.08;
  const carGeo = createTSectionRailGeometry(
    carSpec.baseWidth.value,
    carSpec.height.value,
    carSpec.bladeThickness.value,
    railLen
  );

  // Left Car Rail (-X wall, blade points +X toward car)
  const leftCarRail = new THREE.Mesh(carGeo, mats.machinedSteel);
  leftCarRail.position.set(-carRailWallX, 0.05, 0);
  root.add(leftCarRail);

  // Right Car Rail (+X wall, blade points -X toward car)
  const rightCarRail = new THREE.Mesh(carGeo, mats.machinedSteel);
  rightCarRail.rotation.y = Math.PI;
  rightCarRail.position.set(carRailWallX, 0.05, 0);
  root.add(rightCarRail);

  // Counterweight Rails (ISO T127-2/B, 15 lb/ft) flanking CWT at Z = -0.92, X = ±0.74
  const cwtSpanX = 0.74;
  const cwtZ = -0.92;
  const cwtGeo = createTSectionRailGeometry(
    cwtSpec.baseWidth.value,
    cwtSpec.height.value,
    cwtSpec.bladeThickness.value,
    railLen
  );

  const leftCwtRail = new THREE.Mesh(cwtGeo, mats.machinedSteel);
  leftCwtRail.position.set(-cwtSpanX - cwtSpec.height.value, 0.05, cwtZ);
  root.add(leftCwtRail);

  const rightCwtRail = new THREE.Mesh(cwtGeo, mats.machinedSteel);
  rightCwtRail.rotation.y = Math.PI;
  rightCwtRail.position.set(cwtSpanX + cwtSpec.height.value, 0.05, cwtZ);
  root.add(rightCwtRail);

  // --- Instanced Rail Mounting Brackets (every 2.5 m) for 60 fps efficiency ---
  const spacing = railSpecs.bracketSpacingEst.value;
  const countPerRail = Math.floor((railLen - 0.6) / spacing);
  const bracketGeo = new THREE.BoxGeometry(0.16, 0.055, 0.2);
  const totalBrackets = countPerRail * 4;
  const brackets = new THREE.InstancedMesh(bracketGeo, mats.darkSteel, totalBrackets);
  const dummy = new THREE.Object3D();
  let idx = 0;

  for (let i = 0; i < countPerRail; i += 1) {
    const y = 0.5 + i * spacing;
    // Left & Right Car Rail Brackets
    dummy.position.set(-carRailWallX - 0.04, y, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    brackets.setMatrixAt(idx++, dummy.matrix);

    dummy.position.set(carRailWallX + 0.04, y, 0);
    dummy.updateMatrix();
    brackets.setMatrixAt(idx++, dummy.matrix);

    // Left & Right CWT Rail Brackets (anchored toward -Z rear wall)
    dummy.position.set(-cwtSpanX - cwtSpec.height.value, y, cwtZ - 0.14);
    dummy.updateMatrix();
    brackets.setMatrixAt(idx++, dummy.matrix);

    dummy.position.set(cwtSpanX + cwtSpec.height.value, y, cwtZ - 0.14);
    dummy.updateMatrix();
    brackets.setMatrixAt(idx++, dummy.matrix);
  }
  brackets.instanceMatrix.needsUpdate = true;
  root.add(brackets);

  // --- Upper & Lower Terminal Final Limit Switches (L7S, 300 mm beyond terminal floors) ---
  const limitOffset = SAFETY_HOISTWAY_SPEC.limitsAndComp.finalLimitOffset.value;
  const switchYs = [
    elev.bottomFloorY - limitOffset,
    elev.topFloorY + CAR_LANDING_SPEC.cab.interiorHeightYEst.value + limitOffset,
  ];
  for (const sy of switchYs) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.09), mats.redSafety);
    box.position.set(-carRailWallX + 0.05, sy, 0.12);
    root.add(box);
    const rollerArm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.02), mats.brass);
    rollerArm.position.set(-carRailWallX + 0.11, sy, 0.12);
    root.add(rollerArm);
  }

  return {
    root,
    carRailX: carRailWallX - carSpec.height.value,
    cwtRailX: cwtSpanX,
  };
}
