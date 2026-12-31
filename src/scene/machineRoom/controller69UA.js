import * as THREE from 'three';
import { POWER_CONTROL_SPEC } from '../../specs/index.js';

const UPPER_RELAY_LAYOUT = [
  { key: 'MG', label: 'MG', row: 0, col: 0 },
  { key: 'UP', label: 'UP', row: 0, col: 1 },
  { key: 'DOWN', label: 'DN', row: 0, col: 2 },
  { key: 'BK', label: 'BK', row: 0, col: 3 },
  { key: 'HS', label: 'HS', row: 0, col: 4 },
  { key: 'ACCEL_1', label: 'A1', row: 1, col: 0 },
  { key: 'ACCEL_2', label: 'A2', row: 1, col: 1 },
  { key: 'ACCEL_3', label: 'A3', row: 1, col: 2 },
  { key: 'ACCEL_4', label: 'A4', row: 1, col: 3 },
  { key: 'SUICIDE', label: 'SUI', row: 1, col: 4 },
];

const LOWER_RELAY_LAYOUT = [
  { key: 'Y', label: 'Y', row: 2, col: 0 },
  { key: 'DELTA', label: 'Δ', row: 2, col: 1 },
  { key: 'DO', label: 'DO', row: 2, col: 2 },
  { key: 'DC', label: 'DC', row: 2, col: 3 },
  { key: 'LU', label: 'LU', row: 2, col: 4 },
  { key: 'LD', label: 'LD', row: 3, col: 0 },
  { key: 'SF', label: 'SF', row: 3, col: 1 },
  { key: 'DL', label: 'DL', row: 3, col: 2 },
  { key: 'OL', label: 'OL', row: 3, col: 3 },
];

const ALL_RELAYS = [...UPPER_RELAY_LAYOUT, ...LOWER_RELAY_LAYOUT];

function createLabelTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#15181c';
  ctx.fillRect(0, 0, 128, 48);
  ctx.strokeStyle = '#9aa8b8';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 124, 44);
  ctx.fillStyle = '#e5eef8';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 25);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-detail L2/L3 3D Builder for the Otis 69UA / UCL Open-Frame Relay Controller.
 *
 * Stage 1 Authentic Operation:
 * - Upper slate panel: 10 primary Otis 6830-series contactors (MG, UP, DN, BK, HS, A1–A4, SUI)
 * - Lower slate panel: 9 auxiliary relays (Y, Δ, DO, DC, LU, LD, SF, DL, OL)
 * - Realistic ~20 ms armature mechanical travel with contact bounce on closure
 * - Magnetic blowout chute upward DC arc stretch & extinction on dropout
 * - Rear cast-iron grid resistor banks glow subtly warm under heavy starting/regen load
 */
export function buildController69UA(mats, { mrY }) {
  const ctrl = POWER_CONTROL_SPEC.controller;
  const root = new THREE.Group();
  root.name = 'Otis69UA_Controller';
  root.position.set(1.78, mrY, 0.52);

  const panelH = ctrl.cabinetHeightEst.value;
  const panelW = ctrl.cabinetWidthEst.value; // along Z
  const frameD = ctrl.cabinetDepthEst.value; // along X

  const postGeo = new THREE.BoxGeometry(0.045, panelH, 0.045);
  for (const sx of [-frameD / 2, frameD / 2]) {
    for (const sz of [-panelW / 2, panelW / 2]) {
      const post = new THREE.Mesh(postGeo, mats.castIron);
      post.position.set(sx, panelH / 2, sz);
      root.add(post);
    }
  }

  // Two dark slate / ebony-asbestos insulating panels aligned behind upper & lower contactor rows
  const upperSlate = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.96, panelW - 0.06), mats.slatePanel);
  upperSlate.position.set(-frameD / 2 + 0.03, 1.48, 0);
  root.add(upperSlate);

  const lowerSlate = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.72, panelW - 0.06), mats.slatePanel);
  lowerSlate.position.set(-frameD / 2 + 0.03, 0.58, 0);
  root.add(lowerSlate);

  // Rear cast-iron grid resistor banks with dynamic thermal emissive material
  const resistorMat = mats.darkSteel.clone();
  resistorMat.emissive = new THREE.Color(0x000000);
  for (let row = 0; row < 3; row += 1) {
    const bankY = 0.55 + row * 0.45;
    for (let fin = 0; fin < 10; fin += 1) {
      const grid = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.014), resistorMat);
      grid.position.set(0.08, bankY, -0.42 + fin * 0.092);
      root.add(grid);
    }
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, panelW - 0.14, 8), mats.machinedSteel);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(0.08, bankY, 0);
    root.add(rod);
  }

  // --- F-21: Rear Cabinet L3 Electrical Details ---
  const rearL3 = new THREE.Group();
  rearL3.name = 'RearCabinetL3Details';
  const dummy = new THREE.Object3D();

  // Copper busbars (InstancedMesh: 3 vertical main buses + 4 horizontal feeder bars)
  const busGeo = new THREE.BoxGeometry(0.012, 1.48, 0.032);
  const vBus = new THREE.InstancedMesh(busGeo, mats.copper, 3);
  vBus.name = 'CopperBusbars_Instanced';
  for (let i = 0; i < 3; i += 1) {
    dummy.position.set(frameD / 2 - 0.055, 1.12, -0.34 + i * 0.34);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    vBus.setMatrixAt(i, dummy.matrix);
  }
  vBus.instanceMatrix.needsUpdate = true;
  rearL3.add(vBus);

  const hBusGeo = new THREE.BoxGeometry(0.01, 0.026, panelW - 0.14);
  const hBus = new THREE.InstancedMesh(hBusGeo, mats.copper, 4);
  hBus.name = 'CopperFeederBuses_Instanced';
  for (let i = 0; i < 4; i += 1) {
    dummy.position.set(frameD / 2 - 0.072, 0.48 + i * 0.4, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    hBus.setMatrixAt(i, dummy.matrix);
  }
  hBus.instanceMatrix.needsUpdate = true;
  rearL3.add(hBus);

  // Ceramic standoff insulators (InstancedMesh: 12 porcelain standoffs)
  const insGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.048, 10);
  const insulators = new THREE.InstancedMesh(insGeo, mats.ceramic, 12);
  insulators.name = 'CeramicInsulators_Instanced';
  let insIdx = 0;
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      dummy.position.set(frameD / 2 - 0.028, 0.48 + r * 0.4, -0.34 + c * 0.34);
      dummy.rotation.set(0, 0, Math.PI / 2);
      dummy.updateMatrix();
      insulators.setMatrixAt(insIdx++, dummy.matrix);
    }
  }
  insulators.instanceMatrix.needsUpdate = true;
  rearL3.add(insulators);

  // Bundled wiring harness (curved TubeGeometry looms along rear panel edge)
  const harnessMat = mats.carbonBrush;
  for (const hz of [-panelW * 0.4, panelW * 0.4]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-frameD / 2 + 0.08, 0.08, hz),
      new THREE.Vector3(0.0, 0.55, hz * 0.96),
      new THREE.Vector3(0.18, 1.15, hz * 0.92),
      new THREE.Vector3(0.18, 1.72, hz * 0.85),
    ]);
    const loom = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.018, 8, false), harnessMat);
    loom.name = 'WiringHarness_Rear';
    rearL3.add(loom);
  }

  // Phenolic terminal strips + instanced brass screw lugs
  const termStrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.06, panelW - 0.16), mats.bakelite);
  termStrip.name = 'TerminalStrips_Rear';
  termStrip.position.set(frameD / 2 - 0.03, 0.2, 0);
  rearL3.add(termStrip);

  const lugGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.018, 6);
  const termLugs = new THREE.InstancedMesh(lugGeo, mats.brass, 16);
  termLugs.name = 'TerminalLugs_Instanced';
  for (let i = 0; i < 16; i += 1) {
    dummy.position.set(frameD / 2 - 0.012, 0.2, -0.45 + i * 0.06);
    dummy.rotation.set(0, 0, Math.PI / 2);
    dummy.updateMatrix();
    termLugs.setMatrixAt(i, dummy.matrix);
  }
  termLugs.instanceMatrix.needsUpdate = true;
  rearL3.add(termLugs);

  // Cartridge fuses (3-phase main control fuses with brass end caps)
  const fuseGroup = new THREE.Group();
  fuseGroup.name = 'CartridgeFuses_Rear';
  fuseGroup.position.set(frameD / 2 - 0.035, 1.9, -0.22);
  for (let f = 0; f < 3; f += 1) {
    const fz = f * 0.11;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.11, 10), mats.ceramic);
    body.position.set(0, 0, fz);
    fuseGroup.add(body);
    for (const sy of [-0.055, 0.055]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 10), mats.brass);
      cap.position.set(0, sy, fz);
      fuseGroup.add(cap);
    }
  }
  rearL3.add(fuseGroup);

  // Selenium / dry-disc finned rectifier stack (DC control & brake excitation)
  const rectGroup = new THREE.Group();
  rectGroup.name = 'SeleniumRectifierStack';
  rectGroup.position.set(frameD / 2 - 0.08, 0.34, 0.32);
  const rectRod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 8), mats.machinedSteel);
  rectRod.rotation.z = Math.PI / 2;
  rectGroup.add(rectRod);
  const plateGeo = new THREE.BoxGeometry(0.005, 0.095, 0.095);
  const rectPlates = new THREE.InstancedMesh(plateGeo, mats.galvanizedSteel, 14);
  rectPlates.name = 'SeleniumPlates_Instanced';
  for (let p = 0; p < 14; p += 1) {
    dummy.position.set(-0.11 + p * 0.017, 0, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    rectPlates.setMatrixAt(p, dummy.matrix);
  }
  rectPlates.instanceMatrix.needsUpdate = true;
  rectGroup.add(rectPlates);
  rearL3.add(rectGroup);

  root.add(rearL3);

  const cw = ctrl.contactorWidth.value; // 0.127 m along Z
  const ch = ctrl.contactorHeight.value; // 0.252 m along Y
  const cd = ctrl.contactorDepth.value; // 0.148 m along X
  const contactLen = ctrl.movableContactLength.value; // 4.19 in (~0.106 m)

  const contactors = {};
  const prevState = {};
  const arcTimers = {};
  const armaturePos = {}; // 0 = open, 1 = closed (smooth mechanical stroke)
  const bounceTimers = {}; // damped contact bounce after pick

  // Shared arc point light (physical candela scale for vivid blue-white DC arc)
  const arcLight = new THREE.PointLight(0x7dd3fc, 0, 2.8);
  arcLight.position.set(-frameD / 2 - 0.22, 1.3, 0);
  root.add(arcLight);

  const rowYMap = [1.7, 1.24, 0.74, 0.42];

  ALL_RELAYS.forEach((item) => {
    const isLower = item.row >= 2;
    const scaleY = isLower ? 0.68 : 1.0;
    const scaleZ = isLower ? 0.85 : 1.0;
    const unitCh = ch * scaleY;
    const unitCw = cw * scaleZ;
    const cz = item.row === 3 ? -0.33 + item.col * 0.22 : -0.44 + item.col * 0.22;
    const cy = rowYMap[item.row];

    const unit = new THREE.Group();
    unit.position.set(-frameD / 2, cy, cz);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.02, unitCh, unitCw), mats.darkSteel);
    unit.add(base);

    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * scaleZ, 0.032 * scaleZ, 0.072, 14), mats.coilCopperWrap);
    coil.rotation.z = Math.PI / 2;
    coil.position.set(-0.05, -0.048 * scaleY, 0);
    unit.add(coil);

    const chute = new THREE.Mesh(new THREE.BoxGeometry(cd * 0.7, 0.068 * scaleY, unitCw * 0.65), mats.bakelite);
    chute.position.set(-cd * 0.4, 0.065 * scaleY, 0);
    unit.add(chute);

    const clapperPivot = new THREE.Group();
    clapperPivot.position.set(-0.03, -0.085 * scaleY, 0);

    const clapperArm = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.13 * scaleY, 0.044 * scaleZ), mats.machinedSteel);
    clapperArm.position.set(-0.055, 0.065 * scaleY, 0);
    clapperPivot.add(clapperArm);

    const copperFinger = new THREE.Mesh(new THREE.BoxGeometry(0.013, contactLen * scaleY, 0.025 * scaleZ), mats.copper);
    copperFinger.position.set(-0.042, 0.115 * scaleY, 0);
    clapperPivot.add(copperFinger);

    unit.add(clapperPivot);

    const arcMat = new THREE.MeshBasicMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0,
    });
    const arcBaseY = 0.065 * scaleY;
    const arcMesh = new THREE.Mesh(new THREE.SphereGeometry(0.025 * scaleZ, 10, 10), arcMat);
    arcMesh.position.set(-0.09, arcBaseY, 0);
    unit.add(arcMesh);

    const tagMat = new THREE.MeshBasicMaterial({ map: createLabelTexture(item.label) });
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.082 * scaleZ, 0.03), tagMat);
    tag.rotation.y = -Math.PI / 2;
    tag.position.set(-0.015, unitCh / 2 + 0.022, 0);
    unit.add(tag);

    const jewelMat = new THREE.MeshStandardMaterial({ color: 0x26323e, emissive: 0x000000 });
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), jewelMat);
    jewel.position.set(-0.02, unitCh / 2 + 0.022, 0.052 * scaleZ);
    unit.add(jewel);

    root.add(unit);
    contactors[item.key] = {
      clapperPivot,
      arcMesh,
      arcMat,
      arcBaseY,
      jewelMat,
      worldY: cy,
      worldZ: cz,
    };
    prevState[item.key] = false;
    arcTimers[item.key] = 0;
    armaturePos[item.key] = 0;
    bounceTimers[item.key] = 0;
  });

  let lastSimTime = 0;

  return {
    root,
    update(snap) {
      const dt = Math.max(0, Math.min(0.1, snap.simTime - lastSimTime));
      lastSimTime = snap.simTime;
      const relays = snap.controller.relays;

      let strongestArc = 0;
      let arcY = 1.3;
      let arcZ = 0;

      for (let i = 0; i < ALL_RELAYS.length; i += 1) {
        const key = ALL_RELAYS[i].key;
        const on = Boolean(relays[key]);
        const c = contactors[key];

        // Trigger DC blowout arc on inductive power contactor dropout (dry pilot contacts do not arc)
        const isPowerContactor = key !== 'SUICIDE' && key !== 'SF' && key !== 'DL' && key !== 'OL';
        if (prevState[key] && !on && isPowerContactor) {
          arcTimers[key] = 0.14;
        } else if (!prevState[key] && on) {
          bounceTimers[key] = 0.055;
        }
        prevState[key] = on;

        if (arcTimers[key] > 0) {
          arcTimers[key] = Math.max(0, arcTimers[key] - dt);
        }
        if (bounceTimers[key] > 0) {
          bounceTimers[key] = Math.max(0, bounceTimers[key] - dt);
        }

        // Smooth ~20 ms mechanical armature travel with damped contact bounce
        const targetPos = on ? 1 : 0;
        const strokeRate = on ? 55.0 : 42.0;
        armaturePos[key] += (targetPos - armaturePos[key]) * Math.min(1, dt * strokeRate);
        const bounce =
          bounceTimers[key] > 0
            ? Math.sin((0.055 - bounceTimers[key]) * 240.0) * (bounceTimers[key] / 0.055) * 0.06
            : 0;
        const effPos = Math.max(0, Math.min(1.05, armaturePos[key] - bounce));
        c.clapperPivot.rotation.z = 0.28 - effPos * 0.3;

        // Color-coded pilot jewels
        if (key === 'SUICIDE' || key === 'Y') {
          c.jewelMat.emissive.setHex(on ? 0xd97706 : 0x000000);
        } else if (key === 'OL') {
          c.jewelMat.emissive.setHex(on ? 0xef4444 : 0x000000);
        } else if (key === 'SF' || key === 'DL') {
          c.jewelMat.emissive.setHex(on ? 0x10b981 : 0x991b1b);
        } else if (key === 'DO' || key === 'DC' || key === 'LU' || key === 'LD') {
          c.jewelMat.emissive.setHex(on ? 0x38bdf8 : 0x000000);
        } else {
          c.jewelMat.emissive.setHex(on ? 0x22c55e : 0x000000);
        }

        // Magnetic blowout chute: arc rises vertically and stretches before extinguishing
        const arcFrac = arcTimers[key] / 0.14;
        c.arcMat.opacity = arcFrac * 0.95;
        c.arcMesh.position.y = c.arcBaseY + (1 - arcFrac) * 0.048;
        c.arcMesh.scale.set(0.65 + arcFrac * 0.9, 0.7 + arcFrac * 1.65, 0.65 + arcFrac * 0.9);
        if (arcFrac > strongestArc) {
          strongestArc = arcFrac;
          arcY = c.worldY;
          arcZ = c.worldZ;
        }
      }

      arcLight.intensity = strongestArc * 12.0;
      arcLight.position.set(-frameD / 2 - 0.18, arcY, arcZ);

      // Rear cast-iron grid resistor thermal glow
      const temp = snap.drive.gridResistorTempNorm ?? 0;
      if (temp > 0.15) {
        const g = Math.min(1, (temp - 0.15) / 0.85);
        resistorMat.emissive.setRGB(g * 0.62, g * 0.14, g * 0.02);
      } else {
        resistorMat.emissive.setHex(0x000000);
      }
    },
  };
}
