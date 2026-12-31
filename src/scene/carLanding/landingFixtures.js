import * as THREE from 'three';
import { BUILDING_SPEC, CAR_LANDING_SPEC } from '../../specs/index.js';

function createRotodialTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Semi-circular brushed bronze Otis Rotodial half-moon face
  ctx.clearRect(0, 0, 512, 256);
  ctx.fillStyle = '#241e17';
  ctx.beginPath();
  ctx.arc(256, 246, 234, Math.PI, 0, false);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#d4ad4f';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Floor numerals 1..10 distributed along upper 156° arc
  ctx.fillStyle = '#f3d88c';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let f = 1; f <= 10; f += 1) {
    const t = (f - 1) / 9;
    const ang = Math.PI - 0.22 - t * (Math.PI - 0.44);
    const rx = 256 + Math.cos(ang) * 182;
    const ry = 246 - Math.sin(ang) * 182;
    ctx.fillText(`${f}`, rx, ry);
  }

  ctx.fillStyle = '#b59242';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText('OTIS', 256, 178);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-Detail 1F–10F Hoistway Landing Doors, Otis 6940A Interlocks, φ6" Spirator Closers,
 * Otis 2040/TD74 Hall Call Touch Buttons (with 1F cutaway cold-cathode trigger tubes),
 * and 1F Lobby Half-Moon Brass Otis Rotodial Position Indicator.
 */
export function buildLandingFixtures(mats, { elev }) {
  const dShaft = BUILDING_SPEC.hoistwayDepthZ.value;
  const doorSpec = CAR_LANDING_SPEC.doorOperator;
  const hSpec = CAR_LANDING_SPEC.hoistwayDoors;
  const fixSpec = CAR_LANDING_SPEC.fixtures;

  const openW = doorSpec.clearOpeningWidth.value; // 1.067 m
  const openH = doorSpec.clearOpeningHeight.value; // 2.134 m
  const panelW = openW / 2;
  const doorZ = dShaft / 2 + 0.04;
  const spiratorR = hSpec.spiratorCloserDiameter.value / 2; // 6 in / 2 = 0.076 m

  const root = new THREE.Group();
  root.name = 'LandingDoorsAndFixtures';

  const landingDoorMat = new THREE.MeshStandardMaterial({
    color: 0x5c6875,
    metalness: 0.65,
    roughness: 0.38,
    transparent: true,
    opacity: 0.88,
  });

  const floorAssemblies = [];

  for (let i = 0; i < elev.floorElevations.length; i += 1) {
    const floorNum = i + 1;
    const y = elev.floorElevations[i];
    const fg = new THREE.Group();
    fg.position.set(0, y, 0);

    // Center-opening Hoistway Landing Door Panels
    const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(panelW - 0.008, openH, 0.042), landingDoorMat);
    leftLeaf.position.set(-panelW / 2, openH / 2, doorZ);
    fg.add(leftLeaf);

    const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(panelW - 0.008, openH, 0.042), landingDoorMat);
    rightLeaf.position.set(panelW / 2, openH / 2, doorZ);
    fg.add(rightLeaf);

    // Otis Type 6940A Interlock Assembly on Header (hoistway side)
    const lockBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.08), mats.otisGreenDark);
    lockBox.position.set(0.16, openH + 0.07, doorZ - 0.06);
    fg.add(lockBox);

    const lockHookPivot = new THREE.Group();
    lockHookPivot.position.set(0.1, openH + 0.06, doorZ - 0.06);
    const lockHook = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.03), mats.brass);
    lockHook.position.x = -0.04;
    lockHookPivot.add(lockHook);
    for (const rx of [-0.028, 0.028]) {
      const pickRoller = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10), mats.carbonBrush);
      pickRoller.rotation.x = Math.PI / 2;
      pickRoller.position.set(-0.04 + rx, -0.055, -0.02);
      lockHookPivot.add(pickRoller);
    }
    fg.add(lockHookPivot);

    // φ6" SmarTork / Spirator Reel Closer on top-left of entrance header
    const spirator = new THREE.Mesh(new THREE.CylinderGeometry(spiratorR, spiratorR, 0.045, 20), mats.castIron);
    spirator.rotation.x = Math.PI / 2;
    spirator.position.set(-openW / 2 - 0.14, openH + 0.14, doorZ - 0.05);
    fg.add(spirator);

    // Otis 2040/TD74 Hall Call Touch Station on right landing jamb (+X, +Z)
    const hallX = openW / 2 + 0.24;
    const hallBox = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.03), mats.brass);
    hallBox.position.set(hallX, 1.12, doorZ + 0.06);
    fg.add(hallBox);

    const upMat = new THREE.MeshStandardMaterial({ color: 0x22262b, emissive: 0x000000, roughness: 0.3 });
    const dnMat = new THREE.MeshStandardMaterial({ color: 0x22262b, emissive: 0x000000, roughness: 0.3 });

    if (floorNum < elev.floorElevations.length) {
      const upBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.015, 14), upMat);
      upBtn.rotation.x = Math.PI / 2;
      upBtn.position.set(hallX, 1.17, doorZ + 0.078);
      fg.add(upBtn);
    }
    if (floorNum > 1) {
      const dnBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.015, 14), dnMat);
      dnBtn.rotation.x = Math.PI / 2;
      dnBtn.position.set(hallX, 1.07, doorZ + 0.078);
      fg.add(dnBtn);
    }

    // 1F Lobby Special Features: Cutaway 2040/TD74 Cold-Cathode Trigger Tube (59 x 28 mm) + Brass Rotodial
    let tubeMat = null;
    if (floorNum === 1) {
      const tubeH = fixSpec.touchTubeHeight.value; // 59 mm
      const tubeR = fixSpec.touchTubeDiameter.value / 2; // 14 mm
      tubeMat = new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        emissive: 0x000000,
        transparent: true,
        opacity: 0.65,
        roughness: 0.15,
      });
      const glassTube = new THREE.Mesh(new THREE.CylinderGeometry(tubeR, tubeR, tubeH, 16), tubeMat);
      glassTube.rotation.x = Math.PI / 2;
      glassTube.position.set(hallX, 1.17, doorZ + 0.02);
      fg.add(glassTube);
    }

    root.add(fg);
    floorAssemblies.push({ floorNum, leftLeaf, rightLeaf, lockHookPivot, upMat, dnMat, tubeMat });
  }

  // --- 1F Lobby Classic Mid-Century Otis "Rotodial" Half-Moon Brass Position Indicator ---
  const rotodialGroup = new THREE.Group();
  rotodialGroup.position.set(0, elev.bottomFloorY + openH + 0.34, doorZ + 0.08);

  const dialFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.28),
    new THREE.MeshBasicMaterial({ map: createRotodialTexture(), transparent: true })
  );
  rotodialGroup.add(dialFace);

  const needlePivot = new THREE.Group();
  needlePivot.position.set(0, -0.125, 0.012);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.19, 0.008), mats.brass);
  needle.position.y = 0.095;
  needlePivot.add(needle);
  const pivotCap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 14), mats.brass);
  pivotCap.rotation.x = Math.PI / 2;
  needlePivot.add(pivotCap);
  rotodialGroup.add(needlePivot);

  root.add(rotodialGroup);

  return {
    root,
    update(snap) {
      const sel = snap.selector;
      const dState = snap.door;
      const ctrl = snap.controller;

      // Rotate 1F brass Rotodial needle smoothly from left (+77° = 1F) to right (-77° = 10F)
      const sweep = 1.35; // rad (~77 deg each side)
      needlePivot.rotation.z = sweep - sel.carriageRatio * (sweep * 2);

      for (let i = 0; i < floorAssemblies.length; i += 1) {
        const fa = floorAssemblies[i];
        const isActiveFloor = fa.floorNum === sel.currentFloor && sel.isLeveled;

        // Mechanically couple hoistway landing doors to car doors ONLY at the leveled floor
        const offset = isActiveFloor ? dState.panelOffsetM : 0;
        fa.leftLeaf.position.x = -panelW / 2 - offset;
        fa.rightLeaf.position.x = panelW / 2 + offset;

        // Lift Otis 6940A interlock hook when unlocked at the active floor
        fa.lockHookPivot.rotation.z = isActiveFloor && !dState.interlockClosed ? 0.45 : 0;

        // 2040/TD74 Hall call neon-orange halo lamps + 1F internal cold-cathode tube glow
        const upLit = ctrl.hallUpCalls.includes(fa.floorNum);
        const dnLit = ctrl.hallDownCalls.includes(fa.floorNum);
        fa.upMat.emissive.setHex(upLit ? 0xff5e1a : 0x000000);
        fa.dnMat.emissive.setHex(dnLit ? 0xff5e1a : 0x000000);
        if (fa.tubeMat) {
          fa.tubeMat.emissive.setHex(upLit || ctrl.carCalls.includes(1) ? 0xff5e1a : 0x000000);
        }
      }
    },
  };
}
