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
 * Otis 2040/TD74 Hall Call Touch Buttons (with 60 Hz cold-cathode neon plasma shimmer & 1F cutaway tube),
 * Directional Arrival Hall Lanterns (UP green / DOWN red), and 1F Lobby Brass Otis Rotodial.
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

    // φ6" SmarTork / Spirator Reel Closer on top-left of entrance header (rotates & winds steel cable)
    const spiratorGroup = new THREE.Group();
    spiratorGroup.position.set(-openW / 2 - 0.14, openH + 0.14, doorZ - 0.05);
    const spiratorReel = new THREE.Mesh(new THREE.CylinderGeometry(spiratorR, spiratorR, 0.045, 20), mats.castIron);
    spiratorReel.rotation.x = Math.PI / 2;
    spiratorGroup.add(spiratorReel);
    const spiratorSpoke = new THREE.Mesh(new THREE.BoxGeometry(spiratorR * 1.75, 0.016, 0.052), mats.brass);
    spiratorGroup.add(spiratorSpoke);
    fg.add(spiratorGroup);

    // Visible steel closer cable spanning from spirator reel to left landing door hanger
    const spiratorCable = new THREE.Mesh(new THREE.BoxGeometry(1, 0.005, 0.005), mats.machinedSteel);
    spiratorCable.position.set(-openW / 2 - 0.02, openH + 0.1, doorZ - 0.03);
    fg.add(spiratorCable);

    // Otis 2040/TD74 Hall Call Touch Station on right landing jamb (+X, +Z)
    const hallX = openW / 2 + 0.24;
    const hallBox = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.03), mats.brass);
    hallBox.position.set(hallX, 1.12, doorZ + 0.06);
    fg.add(hallBox);

    const upMat = new THREE.MeshStandardMaterial({ color: 0x22262b, emissive: 0x000000, roughness: 0.3 });
    const dnMat = new THREE.MeshStandardMaterial({ color: 0x22262b, emissive: 0x000000, roughness: 0.3 });

    if (floorNum < elev.floorElevations.length) {
      const upBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.015, 14), upMat);
      upBtn.name = `HallCall_Up_${floorNum}`;
      upBtn.userData = { interactiveType: 'hallCall', floor: floorNum, dir: 1 };
      upBtn.rotation.x = Math.PI / 2;
      upBtn.position.set(hallX, 1.17, doorZ + 0.078);
      fg.add(upBtn);
    }
    if (floorNum > 1) {
      const dnBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.015, 14), dnMat);
      dnBtn.name = `HallCall_Down_${floorNum}`;
      dnBtn.userData = { interactiveType: 'hallCall', floor: floorNum, dir: -1 };
      dnBtn.rotation.x = Math.PI / 2;
      dnBtn.position.set(hallX, 1.07, doorZ + 0.078);
      fg.add(dnBtn);
    }

    // Directional Arrival Hall Lantern on right transom jamb (UP green / DOWN red)
    const lanternHousing = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.045), mats.brass);
    lanternHousing.position.set(hallX, openH - 0.12, doorZ + 0.065);
    fg.add(lanternHousing);

    const lanternUpMat = new THREE.MeshStandardMaterial({ color: 0x163826, emissive: 0x000000, roughness: 0.25 });
    const lanternUp = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.042, 3), lanternUpMat);
    lanternUp.position.set(hallX, openH - 0.088, doorZ + 0.092);
    fg.add(lanternUp);

    const lanternDnMat = new THREE.MeshStandardMaterial({ color: 0x3b1818, emissive: 0x000000, roughness: 0.25 });
    const lanternDn = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.042, 3), lanternDnMat);
    lanternDn.rotation.z = Math.PI;
    lanternDn.position.set(hallX, openH - 0.152, doorZ + 0.092);
    fg.add(lanternDn);

    // 1F Lobby Special Features: Cutaway 2040/TD74 Cold-Cathode Trigger Tube (59 x 28 mm)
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

    // F-24: Grooved Landing Sill, 6178A Flat Track, 3-1/4 in Rollers, Upthrust/Gibs, 3-Side Frame, Astragal & Drop Keyhole
    const sill = new THREE.Mesh(new THREE.BoxGeometry(openW + 0.16, 0.032, 0.12), mats.machinedSteel);
    sill.name = `LandingSill_Grooved_${floorNum}`;
    sill.position.set(0, 0.01, doorZ + 0.01);
    fg.add(sill);

    const flatTrack = new THREE.Mesh(new THREE.BoxGeometry(openW * 1.9, 0.048, 0.028), mats.darkSteel);
    flatTrack.name = `LandingFlatTrack_6178A_${floorNum}`;
    flatTrack.position.set(0, openH + 0.12, doorZ - 0.02);
    fg.add(flatTrack);

    const frameGroup = new THREE.Group();
    frameGroup.name = `LandingFrame_3Side_${floorNum}`;
    for (const fx of [-openW / 2 - 0.045, openW / 2 + 0.045]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.08, openH + 0.08, 0.14), mats.darkSteel);
      jamb.position.set(fx, openH / 2 + 0.02, doorZ + 0.01);
      frameGroup.add(jamb);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(openW + 0.17, 0.09, 0.14), mats.darkSteel);
    header.position.set(0, openH + 0.05, doorZ + 0.01);
    frameGroup.add(header);
    fg.add(frameGroup);

    const astragal = new THREE.Mesh(new THREE.BoxGeometry(0.016, openH, 0.048), mats.carbonBrush);
    astragal.position.set(-0.004, openH / 2, doorZ);
    fg.add(astragal);

    const keyhole = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 10), mats.brass);
    keyhole.name = `LandingDropKeyhole_${floorNum}`;
    keyhole.rotation.x = Math.PI / 2;
    keyhole.position.set(0.16, openH - 0.14, doorZ + 0.028);
    fg.add(keyhole);

    // F-25: 1F Fire Recall Phase I Switch & Jewel Indicator, 2F-10F Hall Position Indicators (HPI)
    if (floorNum === 1) {
      const fireBox = new THREE.Group();
      fireBox.name = 'FireRecall_Phase1_Switch';
      const fPlate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.022), mats.redSafety);
      fPlate.userData = { interactiveType: 'fireRecall' };
      fPlate.position.set(hallX, 1.48, doorZ + 0.062);
      fireBox.add(fPlate);
      const fJewel = new THREE.Mesh(
        new THREE.SphereGeometry(0.014, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0x000000, roughness: 0.25 })
      );
      fJewel.position.set(hallX, 1.525, doorZ + 0.075);
      fireBox.add(fJewel);
      const fKey = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.018, 10), mats.machinedSteel);
      fKey.rotation.x = Math.PI / 2;
      fKey.position.set(hallX, 1.445, doorZ + 0.076);
      fireBox.add(fKey);
      fg.add(fireBox);
    } else {
      const hpi = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.03), mats.brass);
      hpi.name = `HallPositionIndicator_${floorNum}F`;
      hpi.position.set(0, openH + 0.24, doorZ + 0.065);
      fg.add(hpi);
    }

    root.add(fg);
    floorAssemblies.push({
      floorNum,
      leftLeaf,
      rightLeaf,
      lockHookPivot,
      spiratorGroup,
      spiratorCable,
      upMat,
      dnMat,
      lanternUpMat,
      lanternDnMat,
      tubeMat,
    });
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

      // Authentic 60 Hz ionized neon-orange plasma shimmer for 2040/TD74 cold-cathode trigger tubes
      const neonShimmer = 0.84 + 0.16 * Math.sin(snap.simTime * 377.0);

      for (let i = 0; i < floorAssemblies.length; i += 1) {
        const fa = floorAssemblies[i];
        const isActiveFloor = fa.floorNum === sel.currentFloor && sel.isLeveled;

        // Per-floor 6940A / Spirator landing door coupling or independent self-closing (F-20)
        const ld = dState.landingDoors ? dState.landingDoors[i] : null;
        const offset = ld ? ld.panelOffsetM : (isActiveFloor ? dState.panelOffsetM : 0);
        fa.leftLeaf.position.x = -panelW / 2 - offset;
        fa.rightLeaf.position.x = panelW / 2 + offset;

        // Strict 2-stage Otis 6940A interlock hook lift (or manual latch lift)
        const hookLift = ld
          ? ld.latchLiftRatio
          : (isActiveFloor ? (dState.lockHookLiftRatio ?? (!dState.interlockClosed ? 1 : 0)) : 0);
        fa.lockHookPivot.rotation.z = hookLift * 0.48;

        // φ6" Spirator closer reel unspools cable against torsion spring as landing door opens
        fa.spiratorGroup.rotation.z = -offset / spiratorR;
        const cableLen = Math.max(0.12, 0.94 + offset);
        fa.spiratorCable.scale.x = cableLen;
        fa.spiratorCable.position.x = -openW / 2 - 0.14 + cableLen / 2;

        // 2040/TD74 Hall call neon-orange halo lamps + 1F internal cold-cathode tube 60 Hz flicker
        const upLit = ctrl.hallUpCalls.includes(fa.floorNum);
        const dnLit = ctrl.hallDownCalls.includes(fa.floorNum);
        if (upLit) {
          fa.upMat.emissive.setRGB(1.0 * neonShimmer, 0.37 * neonShimmer, 0.1 * neonShimmer);
        } else {
          fa.upMat.emissive.setHex(0x000000);
        }
        if (dnLit) {
          fa.dnMat.emissive.setRGB(1.0 * neonShimmer, 0.37 * neonShimmer, 0.1 * neonShimmer);
        } else {
          fa.dnMat.emissive.setHex(0x000000);
        }
        if (fa.tubeMat) {
          if (upLit || ctrl.carCalls.includes(1)) {
            fa.tubeMat.emissive.setRGB(1.0 * neonShimmer, 0.36 * neonShimmer, 0.08 * neonShimmer);
          } else {
            fa.tubeMat.emissive.setHex(0x000000);
          }
        }

        // Directional Arrival Hall Lanterns (UP green / DOWN red)
        const lanternOn = ctrl.arrivalLanternFloor === fa.floorNum;
        fa.lanternUpMat.emissive.setHex(lanternOn && ctrl.arrivalLanternDir >= 0 ? 0x22c55e : 0x000000);
        fa.lanternDnMat.emissive.setHex(lanternOn && ctrl.arrivalLanternDir < 0 ? 0xef4444 : 0x000000);
      }
    },
  };
}
