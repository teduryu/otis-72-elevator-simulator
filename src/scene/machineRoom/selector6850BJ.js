import * as THREE from 'three';
import { BUILDING_SPEC, POWER_CONTROL_SPEC } from '../../specs/index.js';

function createPerforatedTapeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  // Brushed spring-steel strip
  ctx.fillStyle = '#aeb6bf';
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = '#8b949e';
  ctx.fillRect(0, 0, 6, 128);
  ctx.fillRect(58, 0, 6, 128);
  // Centerline sprocket perforations (4 holes per repeat)
  ctx.fillStyle = '#181c20';
  for (let y = 16; y < 128; y += 32) {
    ctx.beginPath();
    ctx.arc(32, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-detail L2/L3 3D Builder for the Otis 6850BJ "Pie Plate" Floor Selector.
 *
 * Stage 1 Authentic Operation:
 * - 2-inch perforated steel selector tape UV-scrolls in exact sync with tapeOffsetM
 * - Geared Pie Plate advances ahead of car (advanceAngleRad) with secondary car-position reference hand
 * - 6839W1 phosphor-bronze brush wipers physically deflect over each floor contact bar
 * - A6839G1 upper/lower leveling arms articulate & light up on upLevelContact / downLevelContact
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

  // Articulated phosphor-bronze brush wiper fingers (6839W1: 1-7/8 in) pressing onto floor contact bars
  const brushLen = selSpec.brushSwitchLength.value;
  const brushPivots = [];
  for (const sz of [-0.14, 0, 0.14]) {
    const bp = new THREE.Group();
    bp.position.set(0.03, 0, sz);
    const brush = new THREE.Mesh(new THREE.BoxGeometry(brushLen * 2.2, 0.014, 0.022), mats.brass);
    brush.position.set(brushLen * 1.05, 0, 0);
    bp.add(brush);
    carriageGroup.add(bp);
    brushPivots.push(bp);
  }

  // Articulated leveling switch arms (A6839G1: 2-1/4 in) on front of carriage (LU upper / LD lower)
  const levArmLen = selSpec.levelingSwitchArmLength.value;
  const upLevPivot = new THREE.Group();
  upLevPivot.position.set(-0.05, 0.032, 0.16);
  const upLevArm = new THREE.Mesh(new THREE.BoxGeometry(levArmLen, 0.014, 0.018), mats.copper);
  upLevArm.position.set(-levArmLen * 0.45, 0, 0);
  upLevPivot.add(upLevArm);
  carriageGroup.add(upLevPivot);

  const dnLevPivot = new THREE.Group();
  dnLevPivot.position.set(-0.05, -0.032, 0.16);
  const dnLevArm = new THREE.Mesh(new THREE.BoxGeometry(levArmLen, 0.014, 0.018), mats.copper);
  dnLevArm.position.set(-levArmLen * 0.45, 0, 0);
  dnLevPivot.add(dnLevArm);
  carriageGroup.add(dnLevPivot);

  const levelingIndicatorMat = new THREE.MeshStandardMaterial({ color: 0x45505c, emissive: 0x000000 });
  const levLight = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), levelingIndicatorMat);
  levLight.position.set(-0.09, 0, -0.18);
  carriageGroup.add(levLight);

  root.add(carriageGroup);

  // --- Iconic Rotating Otis 6850BJ "Pie Plate" Advance Disc (facing -X towards aisle) ---
  const piePlateGroup = new THREE.Group();
  piePlateGroup.position.set(-fD * 0.5 - 0.035, 1.32, 0);

  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.028, 32), mats.machinedSteel);
  disc.rotation.z = Math.PI / 2;
  piePlateGroup.add(disc);

  for (let s = 0; s < 6; s += 1) {
    const ang = (s / 6) * Math.PI * 2;
    const slice = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.14, 0.05), s % 2 === 0 ? mats.copper : mats.brass);
    slice.position.set(-0.016, Math.cos(ang) * 0.11, Math.sin(ang) * 0.11);
    slice.rotation.x = ang;
    piePlateGroup.add(slice);
  }

  // High-visibility orange-red advance index pointer on Pie Plate
  const pointer = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.21, 0.022), mats.redSafety);
  pointer.position.set(-0.022, 0.09, 0);
  piePlateGroup.add(pointer);
  root.add(piePlateGroup);

  // Coaxial brass reference hand showing actual car elevation angle (reveals advance lead during high-speed travel)
  const carRefGroup = new THREE.Group();
  carRefGroup.position.set(-fD * 0.5 - 0.078, 1.32, 0);
  const carRefHand = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.17, 0.014), mats.brass);
  carRefHand.position.set(0, 0.075, 0);
  carRefGroup.add(carRefHand);
  root.add(carRefGroup);

  // --- 2-inch Perforated Steel Selector Tape & Top Sprocket Wheel ---
  const tapeW = selSpec.steelTapeWidth.value; // 2 in (~0.0508 m)
  const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, tapeW + 0.02, 20), mats.brass);
  sprocket.rotation.x = Math.PI / 2;
  sprocket.position.set(-0.18, fH + 0.08, -0.22);
  root.add(sprocket);

  const tapeTex = createPerforatedTapeTexture();
  const tapeMat = new THREE.MeshStandardMaterial({
    map: tapeTex,
    metalness: 0.72,
    roughness: 0.35,
  });
  const steelTape = new THREE.Mesh(new THREE.BoxGeometry(0.004, fH + 0.35, tapeW), tapeMat);
  steelTape.position.set(-0.27, fH / 2 - 0.08, -0.22);
  root.add(steelTape);

  // --- F-21: Lower Sprocket, Drive Chain (InstancedMesh), Master-Floor Red Mark & Slack-Tape Switch (TS) ---
  const lowerSprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, tapeW + 0.02, 20), mats.brass);
  lowerSprocket.name = 'LowerSelectorSprocket';
  lowerSprocket.rotation.x = Math.PI / 2;
  lowerSprocket.position.set(-0.18, 0.14, -0.22);
  root.add(lowerSprocket);

  const chainGroup = new THREE.Group();
  chainGroup.name = 'SelectorDriveChain';
  const chainLinksCount = 26;
  const linkGeo = new THREE.BoxGeometry(0.012, 0.048, 0.018);
  const chainLinks = new THREE.InstancedMesh(linkGeo, mats.darkSteel, chainLinksCount);
  const cDummy = new THREE.Object3D();
  for (let i = 0; i < chainLinksCount; i += 1) {
    const side = i < chainLinksCount / 2 ? -1 : 1;
    const step = i % (chainLinksCount / 2);
    const ly = 0.2 + step * ((fH - 0.2) / (chainLinksCount / 2));
    cDummy.position.set(-0.18 + side * 0.068, ly, -0.22);
    cDummy.rotation.set(0, 0, 0);
    cDummy.updateMatrix();
    chainLinks.setMatrixAt(i, cDummy.matrix);
  }
  chainLinks.instanceMatrix.needsUpdate = true;
  chainGroup.add(chainLinks);
  root.add(chainGroup);

  // Master-floor (1F) red indicator mark on frame & contact bar edge
  const masterMark = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.032, 0.045), mats.redSafety);
  masterMark.name = 'MasterFloorRedMark';
  masterMark.position.set(-0.08, 0.24, -0.25);
  root.add(masterMark);

  // Slack-Tape Switch (TS) enclosure with articulated weighted trip arm
  const tsGroup = new THREE.Group();
  tsGroup.name = 'SlackTapeSwitch_TS';
  tsGroup.position.set(-0.29, 0.28, -0.22);
  const tsBoxMat = mats.castIron.clone();
  const tsBox = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.085), tsBoxMat);
  tsGroup.add(tsBox);
  const tsArmPivot = new THREE.Group();
  tsArmPivot.position.set(0.045, 0.02, 0);
  const tsArm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.014, 0.018), mats.brass);
  tsArm.position.set(0.05, 0, 0);
  tsArmPivot.add(tsArm);
  const tsRoller = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 10), mats.carbonBrush);
  tsRoller.rotation.x = Math.PI / 2;
  tsRoller.position.set(0.105, 0, 0);
  tsArmPivot.add(tsRoller);
  tsGroup.add(tsArmPivot);
  root.add(tsGroup);

  return {
    root,
    update(snap) {
      const sel = snap.selector;
      const advAngle = sel.advanceAngleRad ?? sel.piePlateAngleRad;
      piePlateGroup.rotation.x = advAngle;
      carRefGroup.rotation.x = sel.piePlateAngleRad;
      sprocket.rotation.z = -sel.piePlateAngleRad * 0.5;
      lowerSprocket.rotation.z = -sel.piePlateAngleRad * 0.5;
      carriageGroup.position.y = 0.24 + sel.carriageRatio * 1.48;

      // Scroll perforated steel tape holes & drive chain links cleanly in sync with tape travel
      tapeTex.offset.y = -(sel.tapeOffsetM * 1.8) % 1;
      const halfChain = chainLinksCount / 2;
      const chainSpan = fH - 0.2;
      const chainPhase = (((sel.tapeOffsetM * 0.35) % chainSpan) + chainSpan) % chainSpan;
      for (let i = 0; i < chainLinksCount; i += 1) {
        const side = i < halfChain ? -1 : 1;
        const step = i % halfChain;
        const baseOffset = step * (chainSpan / halfChain);
        const offset = side < 0
          ? (baseOffset + chainPhase) % chainSpan
          : ((baseOffset - chainPhase) % chainSpan + chainSpan) % chainSpan;
        cDummy.position.set(-0.18 + side * 0.068, 0.2 + offset, -0.22);
        cDummy.rotation.set(0, 0, 0);
        cDummy.updateMatrix();
        chainLinks.setMatrixAt(i, cDummy.matrix);
      }
      chainLinks.instanceMatrix.needsUpdate = true;

      // 6839W1 brush wipers deflect slightly as they ride across each floor contact bar
      const camDefl = sel.floorCamDeflection ?? 0;
      const brushAngle = -camDefl * 0.14;
      for (let i = 0; i < brushPivots.length; i += 1) {
        brushPivots[i].rotation.z = brushAngle;
      }

      // A6839G1 leveling arms articulate on up/down leveling contact
      upLevPivot.rotation.z = sel.upLevelContact ? 0.22 : 0;
      dnLevPivot.rotation.z = sel.downLevelContact ? -0.22 : 0;

      // Highlight the currently aligned floor contact bar
      const activeIdx = Math.max(0, Math.min(floors - 1, sel.currentFloor - 1));
      for (let i = 0; i < floorBars.length; i += 1) {
        floorBars[i].emissive.setHex(i === activeIdx ? 0x6b4408 : 0x000000);
      }
      if (sel.upLevelContact || sel.downLevelContact) {
        levelingIndicatorMat.emissive.setHex(0xf59e0b);
      } else {
        levelingIndicatorMat.emissive.setHex(sel.inLevelingZone ? 0x38bdf8 : 0x000000);
      }

      // F-21: Slack-tape switch (TS) alert & arm deflection
      const tsOpen = Boolean(sel.slackTapeSwitchOpen || (snap.safety && snap.safety.slackTapeSwitchOpen));
      tsArmPivot.rotation.z = tsOpen ? -0.45 : 0.08;
      tsBoxMat.emissive.setHex(tsOpen ? 0xef4444 : 0x000000);
    },
  };
}
