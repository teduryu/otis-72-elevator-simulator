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
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Builds full-height ISO T140-1/B Car Guide Rails (±X), ISO T127-2/B Counterweight Guide Rails (-Z),
 * instanced steel wall brackets every 2.5 m, and articulated L7S Final Limit + 1LS/2LS Normal
 * Terminal Slowdown switches driven live by snap.safety.
 */
export function buildGuideRails(mats, { elev }) {
  const root = new THREE.Group();
  root.name = 'ISO7465_GuideRails';

  const railSpecs = SAFETY_HOISTWAY_SPEC.guideRails;
  const carSpec = railSpecs.carRail;
  const cwtSpec = railSpecs.cwtRail;
  const railLen = elev.machineRoomFloorY - 0.35;

  const carRailWallX = BUILDING_SPEC.hoistwayWidthX.value / 2 - 0.08;
  const carGeo = createTSectionRailGeometry(
    carSpec.baseWidth.value,
    carSpec.height.value,
    carSpec.bladeThickness.value,
    railLen
  );

  const leftCarRail = new THREE.Mesh(carGeo, mats.machinedSteel);
  leftCarRail.position.set(-carRailWallX, 0.05, 0);
  root.add(leftCarRail);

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
    dummy.position.set(-carRailWallX - 0.04, y, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    brackets.setMatrixAt(idx++, dummy.matrix);

    dummy.position.set(carRailWallX + 0.04, y, 0);
    dummy.updateMatrix();
    brackets.setMatrixAt(idx++, dummy.matrix);

    dummy.position.set(-cwtSpanX - cwtSpec.height.value, y, cwtZ - 0.14);
    dummy.updateMatrix();
    brackets.setMatrixAt(idx++, dummy.matrix);

    dummy.position.set(cwtSpanX + cwtSpec.height.value, y, cwtZ - 0.14);
    dummy.updateMatrix();
    brackets.setMatrixAt(idx++, dummy.matrix);
  }
  brackets.instanceMatrix.needsUpdate = true;
  root.add(brackets);

  // --- F-22: Instanced 5.0 m Rail-Joint Fishplates, Rail Clips & Divider Beams (low draw calls) ---
  const jointSpacing = 5.0;
  const jointCountPerRail = Math.floor((railLen - 0.8) / jointSpacing);
  const fishplateGeo = new THREE.BoxGeometry(0.018, 0.36, 0.13);
  const fishplates = new THREE.InstancedMesh(fishplateGeo, mats.castIron, jointCountPerRail * 4);
  fishplates.name = 'RailFishplates_5m_Instanced';
  let fpIdx = 0;
  for (let i = 1; i <= jointCountPerRail; i += 1) {
    const jy = i * jointSpacing;
    dummy.position.set(-carRailWallX - 0.01, jy, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    fishplates.setMatrixAt(fpIdx++, dummy.matrix);

    dummy.position.set(carRailWallX + 0.01, jy, 0);
    dummy.updateMatrix();
    fishplates.setMatrixAt(fpIdx++, dummy.matrix);

    dummy.position.set(-cwtSpanX - cwtSpec.height.value - 0.01, jy, cwtZ);
    dummy.updateMatrix();
    fishplates.setMatrixAt(fpIdx++, dummy.matrix);

    dummy.position.set(cwtSpanX + cwtSpec.height.value + 0.01, jy, cwtZ);
    dummy.updateMatrix();
    fishplates.setMatrixAt(fpIdx++, dummy.matrix);
  }
  fishplates.instanceMatrix.needsUpdate = true;
  root.add(fishplates);

  // Rail clips (2 clips per bracket)
  const clipGeo = new THREE.BoxGeometry(0.032, 0.032, 0.038);
  const railClips = new THREE.InstancedMesh(clipGeo, mats.machinedSteel, countPerRail * 8);
  railClips.name = 'RailClips_Instanced';
  let clipIdx = 0;
  for (let i = 0; i < countPerRail; i += 1) {
    const y = 0.5 + i * spacing;
    for (const side of [-1, 1]) {
      dummy.position.set(-carRailWallX + 0.018, y, side * 0.068);
      dummy.updateMatrix();
      railClips.setMatrixAt(clipIdx++, dummy.matrix);

      dummy.position.set(carRailWallX - 0.018, y, side * 0.068);
      dummy.updateMatrix();
      railClips.setMatrixAt(clipIdx++, dummy.matrix);

      dummy.position.set(-cwtSpanX - cwtSpec.height.value + 0.018, y, cwtZ + side * 0.062);
      dummy.updateMatrix();
      railClips.setMatrixAt(clipIdx++, dummy.matrix);

      dummy.position.set(cwtSpanX + cwtSpec.height.value - 0.018, y, cwtZ + side * 0.062);
      dummy.updateMatrix();
      railClips.setMatrixAt(clipIdx++, dummy.matrix);
    }
  }
  railClips.instanceMatrix.needsUpdate = true;
  root.add(railClips);

  // Horizontal divider beams spanning between rear CWT brackets every 5.0 m
  const dividerGeo = new THREE.BoxGeometry(BUILDING_SPEC.hoistwayWidthX.value - 0.12, 0.11, 0.09);
  const dividers = new THREE.InstancedMesh(dividerGeo, mats.darkSteel, jointCountPerRail);
  dividers.name = 'DividerBeams_Instanced';
  for (let i = 0; i < jointCountPerRail; i += 1) {
    dummy.position.set(0, (i + 1) * jointSpacing, cwtZ - 0.19);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    dividers.setMatrixAt(i, dummy.matrix);
  }
  dividers.instanceMatrix.needsUpdate = true;
  root.add(dividers);

  // Helper to build an articulated cam-actuated hoistway limit switch (L7S or 1LS/2LS)
  function createLimitSwitch(y, baseColorMat, labelName) {
    const group = new THREE.Group();
    group.name = labelName;
    group.position.set(-carRailWallX + 0.05, y, 0.12);

    const boxMat = baseColorMat.clone();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.09), boxMat);
    group.add(box);

    const armPivot = new THREE.Group();
    armPivot.position.set(0.035, 0, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.02), mats.brass);
    arm.position.set(0.055, 0, 0);
    armPivot.add(arm);
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.024, 12), mats.carbonBrush);
    roller.rotation.x = Math.PI / 2;
    roller.position.set(0.11, 0, 0);
    armPivot.add(roller);
    group.add(armPivot);

    root.add(group);
    return { group, armPivot, boxMat };
  }

  // F-01: Upper (car-top cam) & Lower (sill cam) Terminal Final Limit Switches (L7S) derived from SSOT
  const limitOffset = SAFETY_HOISTWAY_SPEC.limitsAndComp.finalLimitOffset.value;
  const lowerL7S = createLimitSwitch(elev.bottomFloorY - limitOffset, mats.redSafety, 'Lower_L7S_Limit');
  const upperL7S = createLimitSwitch(
    elev.topFloorY + CAR_LANDING_SPEC.cab.interiorHeightYEst.value + limitOffset,
    mats.redSafety,
    'Upper_L7S_Limit'
  );

  // F-06: Normal Terminal Slowdown Switches (1LS bottom / 2LS top) derived from SSOT (3.5 m)
  const slowdownDist = SAFETY_HOISTWAY_SPEC.limitsAndComp.normalSlowdownDistance.value;
  const switch1LS = createLimitSwitch(elev.bottomFloorY + slowdownDist, mats.otisGreenDark, 'Normal_1LS_Switch');
  const switch2LS = createLimitSwitch(elev.topFloorY - slowdownDist, mats.otisGreenDark, 'Normal_2LS_Switch');

  return {
    root,
    carRailX: carRailWallX - carSpec.height.value,
    cwtRailX: cwtSpanX,
    update(snap) {
      const saf = snap.safety;
      if (!saf) return;

      // L7S Final Limit roller arms physically kick & housings flash red on overtravel
      lowerL7S.armPivot.rotation.z = saf.lowerFinalLimitTripped ? -0.68 : 0;
      lowerL7S.boxMat.emissive.setHex(saf.lowerFinalLimitTripped ? 0xef4444 : 0x000000);

      upperL7S.armPivot.rotation.z = saf.upperFinalLimitTripped ? 0.68 : 0;
      upperL7S.boxMat.emissive.setHex(saf.upperFinalLimitTripped ? 0xef4444 : 0x000000);

      // 1LS / 2LS Normal Terminal Slowdown switches deflect cleanly when car is in terminal zones
      switch1LS.armPivot.rotation.z = saf.normalLimit1LS ? -0.42 : 0;
      switch1LS.boxMat.emissive.setHex(saf.normalLimit1LS ? 0x38bdf8 : 0x000000);

      switch2LS.armPivot.rotation.z = saf.normalLimit2LS ? 0.42 : 0;
      switch2LS.boxMat.emissive.setHex(saf.normalLimit2LS ? 0x38bdf8 : 0x000000);
    },
  };
}
