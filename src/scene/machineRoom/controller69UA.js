import * as THREE from 'three';
import { POWER_CONTROL_SPEC } from '../../specs/index.js';

const RELAY_LAYOUT = [
  { key: 'MG', label: 'MG' },
  { key: 'UP', label: 'UP' },
  { key: 'DOWN', label: 'DN' },
  { key: 'BK', label: 'BK' },
  { key: 'HS', label: 'HS' },
  { key: 'ACCEL_1', label: 'A1' },
  { key: 'ACCEL_2', label: 'A2' },
  { key: 'ACCEL_3', label: 'A3' },
  { key: 'ACCEL_4', label: 'A4' },
  { key: 'SUICIDE', label: 'SUI' },
];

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
 * High-detail L2/L3 3D Builder for the Otis 69UA / UCL Open-Frame Relay Controller
 * with articulated Otis 6830-series contactors (127 x 252 x 148 mm), rear cast-iron
 * grid resistors, and live DC switching arc flashes on contactor dropout.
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

  // Two dark slate / ebony-asbestos insulating panels aligned cleanly behind both contactor rows
  const upperSlate = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.96, panelW - 0.06), mats.slatePanel);
  upperSlate.position.set(-frameD / 2 + 0.03, 1.48, 0);
  root.add(upperSlate);

  const lowerSlate = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.72, panelW - 0.06), mats.slatePanel);
  lowerSlate.position.set(-frameD / 2 + 0.03, 0.58, 0);
  root.add(lowerSlate);

  // Rear cast-iron grid resistor banks (field-weakening & starting resistance)
  for (let row = 0; row < 3; row += 1) {
    const bankY = 0.55 + row * 0.45;
    for (let fin = 0; fin < 10; fin += 1) {
      const grid = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.014), mats.darkSteel);
      grid.position.set(0.08, bankY, -0.42 + fin * 0.092);
      root.add(grid);
    }
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, panelW - 0.14, 8), mats.machinedSteel);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(0.08, bankY, 0);
    root.add(rod);
  }

  const cw = ctrl.contactorWidth.value; // 0.127 m along Z
  const ch = ctrl.contactorHeight.value; // 0.252 m along Y
  const cd = ctrl.contactorDepth.value; // 0.148 m along X
  const contactLen = ctrl.movableContactLength.value; // 4.19 in (~0.106 m)

  const contactors = {};
  const prevState = {};
  const arcTimers = {};

  // Shared arc point light (physical candela scale for vivid blue-white DC arc)
  const arcLight = new THREE.PointLight(0x7dd3fc, 0, 2.8);
  arcLight.position.set(-frameD / 2 - 0.22, 1.3, 0);
  root.add(arcLight);

  RELAY_LAYOUT.forEach((item, i) => {
    const col = i % 5;
    const row = Math.floor(i / 5);
    const cz = -0.44 + col * 0.22;
    const cy = row === 0 ? 1.7 : 1.24;

    const unit = new THREE.Group();
    unit.position.set(-frameD / 2, cy, cz);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.02, ch, cw), mats.darkSteel);
    unit.add(base);

    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.08, 16), mats.coilCopperWrap);
    coil.rotation.z = Math.PI / 2;
    coil.position.set(-0.055, -0.055, 0);
    unit.add(coil);

    const chute = new THREE.Mesh(new THREE.BoxGeometry(cd * 0.72, 0.075, cw * 0.65), mats.bakelite);
    chute.position.set(-cd * 0.42, 0.072, 0);
    unit.add(chute);

    const clapperPivot = new THREE.Group();
    clapperPivot.position.set(-0.03, -0.095, 0);

    const clapperArm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.14, 0.048), mats.machinedSteel);
    clapperArm.position.set(-0.06, 0.07, 0);
    clapperPivot.add(clapperArm);

    const copperFinger = new THREE.Mesh(new THREE.BoxGeometry(0.014, contactLen, 0.028), mats.copper);
    copperFinger.position.set(-0.045, 0.125, 0);
    clapperPivot.add(copperFinger);

    unit.add(clapperPivot);

    const arcMat = new THREE.MeshBasicMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0,
    });
    const arcMesh = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), arcMat);
    arcMesh.position.set(-0.09, 0.072, 0);
    unit.add(arcMesh);

    const tagMat = new THREE.MeshBasicMaterial({ map: createLabelTexture(item.label) });
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.032), tagMat);
    tag.rotation.y = -Math.PI / 2;
    tag.position.set(-0.015, ch / 2 + 0.026, 0);
    unit.add(tag);

    const jewelMat = new THREE.MeshStandardMaterial({ color: 0x26323e, emissive: 0x000000 });
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), jewelMat);
    jewel.position.set(-0.02, ch / 2 + 0.026, 0.056);
    unit.add(jewel);

    root.add(unit);
    contactors[item.key] = { clapperPivot, arcMesh, arcMat, jewelMat, worldY: cy, worldZ: cz };
    prevState[item.key] = false;
    arcTimers[item.key] = 0;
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

      for (const item of RELAY_LAYOUT) {
        const key = item.key;
        const on = Boolean(relays[key]);
        const c = contactors[key];

        if (prevState[key] && !on) {
          arcTimers[key] = 0.13;
        }
        prevState[key] = on;

        if (arcTimers[key] > 0) {
          arcTimers[key] = Math.max(0, arcTimers[key] - dt);
        }

        c.clapperPivot.rotation.z = on ? -0.02 : 0.28;

        if (key === 'SUICIDE') {
          c.jewelMat.emissive.setHex(on ? 0xd97706 : 0x000000);
        } else {
          c.jewelMat.emissive.setHex(on ? 0x22c55e : 0x000000);
        }

        const arcIntensity = arcTimers[key] / 0.13;
        c.arcMat.opacity = arcIntensity * 0.95;
        c.arcMesh.scale.setScalar(0.6 + arcIntensity * 1.15);
        if (arcIntensity > strongestArc) {
          strongestArc = arcIntensity;
          arcY = c.worldY;
          arcZ = c.worldZ;
        }
      }

      arcLight.intensity = strongestArc * 12.0;
      arcLight.position.set(-frameD / 2 - 0.18, arcY, arcZ);
    },
  };
}
