import * as THREE from 'three';
import { MACHINE_72_SPEC, CAR_LANDING_SPEC, POWER_CONTROL_SPEC } from '../../specs/index.js';

function createWireRopeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#4e5863';
  ctx.fillRect(0, 0, 64, 128);

  // Diagonal 6x19 wire-rope strand lay pattern
  for (let y = -64; y < 192; y += 16) {
    ctx.strokeStyle = '#9aa8b8';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(64, y + 32);
    ctx.stroke();

    ctx.strokeStyle = '#252b32';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y + 7);
    ctx.lineTo(64, y + 39);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 24);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Updates a unit-height (Y = 1) cylinder mesh to span cleanly between point A and point B
 * without any per-frame geometry reallocation.
 */
const _tmpDir = new THREE.Vector3();
const _tmpMid = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

function orientSegment(mesh, a, b) {
  _tmpDir.subVectors(b, a);
  const len = _tmpDir.length();
  if (len < 1e-4) {
    mesh.visible = false;
    return;
  }
  mesh.visible = true;
  _tmpMid.addVectors(a, b).multiplyScalar(0.5);
  mesh.position.copy(_tmpMid);
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(_upAxis, _tmpDir.normalize());
}

/**
 * High-detail 2:1 Double-Wrap Hoist Roping (6 x φ1/2 in ropes at 5/8 in pitch),
 * UV-scrolling wire-rope lay texture, overhead spring-shackle dead-end hitches,
 * pit compensating ropes, and 2-inch perforated steel selector tape.
 */
export function buildRoping2to1(mats, { elev, driveWorldPos, driveRadius, secWorldPos, secRadius, compSheavePos, compRadius }) {
  const root = new THREE.Group();
  root.name = 'HoistRoping_2to1_DoubleWrap';

  const ropeCount = MACHINE_72_SPEC.hoistRopeCount.value; // 6 ropes
  const ropeR = MACHINE_72_SPEC.hoistRopeDiameter.value / 2; // 1/4 in = 6.35 mm
  const pitch = MACHINE_72_SPEC.groovePitch.value; // 5/8 in = 15.875 mm
  const secAxialOffset = MACHINE_72_SPEC.secondarySheaveAxialOffset.value; // 5/16 in (1/2 groove = 7.94 mm)
  const halfSpan = ((ropeCount - 1) * pitch) / 2;

  const ropeTex = createWireRopeTexture();
  const ropeMat = new THREE.MeshStandardMaterial({
    map: ropeTex,
    metalness: 0.72,
    roughness: 0.42,
  });

  const unitCyl = new THREE.CylinderGeometry(ropeR, ropeR, 1, 8, 1, true);

  // Dead-end hitch beams beneath machine room slab (car side & CWT side)
  const hitchY = elev.machineRoomFloorY - 0.34;
  const carHitchZ = 0.24;
  const cwtHitchZ = -1.16;

  // Render overhead dead-end hitch plates + 6 spring shackles each
  for (const [hx, hz] of [[0.0, carHitchZ], [0.0, cwtHitchZ]]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.14), mats.darkSteel);
    plate.position.set(hx, hitchY + 0.04, hz);
    root.add(plate);
    for (let i = 0; i < ropeCount; i += 1) {
      const rx = hx - halfSpan + i * pitch;
      const shackle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), mats.brass);
      shackle.position.set(rx, hitchY - 0.06, hz);
      root.add(shackle);
    }
  }

  // Create 6 parallel rope sets: each rope has 4 dynamic vertical/angled legs
  // (Car Dead-End -> Car Sheave, Car Sheave -> #72 Drive, #72/Sec -> CWT Sheave, CWT Sheave -> CWT Dead-End)
  const dynamicLegs = [];
  for (let i = 0; i < ropeCount; i += 1) {
    const xOff = -halfSpan + i * pitch;
    const leg1 = new THREE.Mesh(unitCyl, ropeMat); // Car dead-end -> Car crosshead (+Z)
    const leg2 = new THREE.Mesh(unitCyl, ropeMat); // Car crosshead (-Z) -> #72 Drive front tangent
    const leg3 = new THREE.Mesh(unitCyl, ropeMat); // Secondary rear tangent -> CWT sheave (+Z)
    const leg4 = new THREE.Mesh(unitCyl, ropeMat); // CWT sheave (-Z) -> CWT dead-end
    root.add(leg1, leg2, leg3, leg4);
    dynamicLegs.push({ xOff, leg1, leg2, leg3, leg4 });

    // Static double-wrap transfer strands between #72 Drive Sheave & φ28" Secondary Sheave
    // Groove set A (first wrap) and Groove set B (second wrap, shifted by 1/2 pitch on secondary)
    for (const wrap of [0, 1]) {
      const gx = driveWorldPos.x - (5.5 * pitch) + (i * 2 + wrap) * pitch;
      const wrapMesh = new THREE.Mesh(unitCyl, ropeMat);
      const pTop = new THREE.Vector3(gx, driveWorldPos.y, driveWorldPos.z - driveRadius * 0.96);
      const pBot = new THREE.Vector3(gx + secAxialOffset, secWorldPos.y, secWorldPos.z + secRadius * 0.96);
      orientSegment(wrapMesh, pTop, pBot);
      root.add(wrapMesh);
    }
  }

  // --- Pit Compensating Ropes (3 x φ1/2" ropes under Car & CWT wrapping pit tension sheave) ---
  const compLegs = [];
  for (let i = -1; i <= 1; i += 1) {
    const cx = compSheavePos.x + i * 0.032;
    const carComp = new THREE.Mesh(unitCyl, ropeMat);
    const cwtComp = new THREE.Mesh(unitCyl, ropeMat);
    root.add(carComp, cwtComp);
    compLegs.push({ cx, carComp, cwtComp });
  }

  // --- 2-inch Perforated Steel Selector Tape (6850BJ Machine Room -> Car Top) ---
  const tapeW = POWER_CONTROL_SPEC.selector.steelTapeWidth.value;
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xbec8d2, metalness: 0.85, roughness: 0.25 });
  const tapeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.004, 1, tapeW), tapeMat);
  root.add(tapeMesh);

  // --- Mid-Century Black Neoprene Traveling Cable (mid-hoistway junction -> car underside) ---
  const tcMat = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.78, metalness: 0.05 });
  const tcWallLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 8), tcMat);
  const tcCarLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 8), tcMat);
  const tcLoop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 18, Math.PI), tcMat);
  tcLoop.rotation.z = Math.PI;
  root.add(tcWallLeg, tcCarLeg, tcLoop);
  const tcJunctionY = elev.bottomFloorY + elev.travel * 0.52;

  const carCrossYOffset = CAR_LANDING_SPEC.cab.interiorHeightYEst.value + 0.42;
  const carCrossR = CAR_LANDING_SPEC.cab.crossheadSheaveDiameterEst.value / 2;

  // Reusable vectors (zero GC per frame)
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();

  return {
    root,
    update(snap, { cwtSheaveLocalY, cwtSheaveRadius, cwtBottomLocalY }) {
      const m = snap.mechanics;

      // Scroll wire-rope lay texture proportionally to exact rope travel
      ropeTex.offset.y = -(m.ropeTravelM * 1.8) % 1;

      const carSheaveY = m.carY + carCrossYOffset;
      const cwtSheaveY = m.counterweightY + cwtSheaveLocalY;

      for (let i = 0; i < dynamicLegs.length; i += 1) {
        const { xOff, leg1, leg2, leg3, leg4 } = dynamicLegs[i];

        // 1. Car dead-end hitch -> Car crosshead sheave (+Z side)
        pA.set(xOff, hitchY - 0.12, carHitchZ);
        pB.set(xOff, carSheaveY, carCrossR * 0.92);
        orientSegment(leg1, pA, pB);

        // 2. Car crosshead sheave (-Z side) -> #72 Drive Sheave front tangent
        pA.set(xOff, carSheaveY, -carCrossR * 0.92);
        pB.set(driveWorldPos.x + xOff, driveWorldPos.y, driveWorldPos.z + driveRadius * 0.96);
        orientSegment(leg2, pA, pB);

        // 3. Secondary Sheave rear tangent -> CWT top 2:1 sheave (+Z side)
        pA.set(secWorldPos.x + xOff, secWorldPos.y, secWorldPos.z - secRadius * 0.96);
        pB.set(xOff, cwtSheaveY, -0.92 + cwtSheaveRadius * 0.92);
        orientSegment(leg3, pA, pB);

        // 4. CWT top 2:1 sheave (-Z side) -> CWT dead-end hitch
        pA.set(xOff, cwtSheaveY, -0.92 - cwtSheaveRadius * 0.92);
        pB.set(xOff, hitchY - 0.12, cwtHitchZ);
        orientSegment(leg4, pA, pB);
      }

      // Compensating ropes under Car safety plank & CWT bolster -> Pit tension sheave
      const carBotY = m.carY - 0.28;
      const cwtBotY = m.counterweightY + cwtBottomLocalY;
      for (let i = 0; i < compLegs.length; i += 1) {
        const { cx, carComp, cwtComp } = compLegs[i];
        pA.set(cx, carBotY, -0.18);
        pB.set(cx, compSheavePos.y, compSheavePos.z + compRadius * 0.95);
        orientSegment(carComp, pA, pB);

        pA.set(cx, cwtBotY, -0.82);
        pB.set(cx, compSheavePos.y, compSheavePos.z - compRadius * 0.95);
        orientSegment(cwtComp, pA, pB);
      }

      // Vertical 2" Selector Tape from Machine Room 6850BJ down to Car Top
      const tapeTopY = elev.machineRoomFloorY;
      const tapeBotY = m.carY + CAR_LANDING_SPEC.cab.interiorHeightYEst.value + 0.2;
      const tapeLen = Math.max(0.2, tapeTopY - tapeBotY);
      tapeMesh.position.set(1.06, tapeBotY + tapeLen / 2, -0.78);
      tapeMesh.scale.set(1, tapeLen, 1);

      // Traveling cable loop hangs naturally below min(car, mid-hoistway junction)
      const carCableY = m.carY - 0.24;
      const loopBottomY = Math.max(0.45, Math.min(carCableY, tcJunctionY) - 1.35);
      pA.set(-1.12, tcJunctionY, -0.35);
      pB.set(-1.12, loopBottomY, -0.35);
      orientSegment(tcWallLeg, pA, pB);
      pA.set(-0.76, carCableY, -0.35);
      pB.set(-0.76, loopBottomY, -0.35);
      orientSegment(tcCarLeg, pA, pB);
      tcLoop.position.set(-0.94, loopBottomY, -0.35);
    },
  };
}
