import * as THREE from 'three';

/**
 * High-detail 3D Counterweight Assembly (42.5% Overbalance):
 * - Structural steel channel frame (stiles, header, bolster, buffer striker plate)
 * - 22 stacked cast-iron filler sub-weights (InstancedMesh)
 * - Top 2:1 Counterweight Sheave (610 mm) with guard shroud
 * - 4 Corner Guide Shoes riding on ISO T127-2/B counterweight rails
 */
export function buildCounterweight(mats, { elev }) {
  const root = new THREE.Group();
  root.name = 'CounterweightAssembly';
  root.position.set(0, elev.topFloorY + 1.2, -0.92);

  const frameW = 1.44;
  const frameH = 3.2;
  const frameD = 0.24;

  // Vertical steel channel stiles (±X)
  for (const sx of [-frameW / 2, frameW / 2]) {
    const stile = new THREE.Mesh(new THREE.BoxGeometry(0.075, frameH, frameD), mats.otisGreenDark);
    stile.position.set(sx, 0, 0);
    root.add(stile);
  }

  // Top Header Beam & Bottom Bolster + Buffer Striker Plate
  const header = new THREE.Mesh(new THREE.BoxGeometry(frameW + 0.08, 0.16, frameD + 0.04), mats.otisGreen);
  header.position.y = frameH / 2 - 0.08;
  root.add(header);

  const bolster = new THREE.Mesh(new THREE.BoxGeometry(frameW + 0.08, 0.16, frameD + 0.04), mats.otisGreen);
  bolster.position.y = -frameH / 2 + 0.08;
  root.add(bolster);

  const striker = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.28), mats.castIron);
  striker.position.y = -frameH / 2 - 0.025;
  root.add(striker);

  // 22 Stacked Cast-Iron Sub-Weights (InstancedMesh)
  const subCount = 22;
  const subH = 0.108;
  const subGeo = new THREE.BoxGeometry(frameW - 0.12, subH, frameD - 0.05);
  const subWeights = new THREE.InstancedMesh(subGeo, mats.castIron, subCount);
  const dummy = new THREE.Object3D();
  const startY = -frameH / 2 + 0.24;
  for (let i = 0; i < subCount; i += 1) {
    dummy.position.set(0, startY + i * (subH + 0.012), 0);
    dummy.updateMatrix();
    subWeights.setMatrixAt(i, dummy.matrix);
  }
  subWeights.instanceMatrix.needsUpdate = true;
  root.add(subWeights);

  // Tie rods clamping filler weights
  for (const sx of [-0.45, 0.45]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, frameH - 0.2, 8), mats.machinedSteel);
    rod.position.set(sx, 0, frameD / 2 - 0.02);
    root.add(rod);
  }

  // 4 Guide Shoes riding on ISO T127-2/B rails at ±0.74 m
  for (const sx of [-1, 1]) {
    for (const sy of [-frameH / 2 + 0.12, frameH / 2 - 0.12]) {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.12), mats.darkSteel);
      shoe.position.set(sx * (frameW / 2 + 0.04), sy, 0);
      root.add(shoe);
    }
  }

  // Top 2:1 Counterweight Traction Sheave (φ24 in = 0.61 m) + Guard Shroud
  const sheaveR = 0.305;
  const sheaveY = frameH / 2 + sheaveR + 0.04;
  const sheaveGroup = new THREE.Group();
  sheaveGroup.position.set(0, sheaveY, 0);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(sheaveR, sheaveR, 0.19, 28), mats.castIron);
  rim.rotation.z = Math.PI / 2;
  sheaveGroup.add(rim);

  for (let s = 0; s < 6; s += 1) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.21, sheaveR * 1.75, 0.04), mats.otisGreen);
    sp.rotation.x = (s / 6) * Math.PI;
    sheaveGroup.add(sp);
  }
  root.add(sheaveGroup);

  // Sheave axle mounting brackets rising from header
  for (const sx of [-0.14, 0.14]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.035, sheaveR + 0.14, 0.22), mats.otisGreenDark);
    cheek.position.set(sx, frameH / 2 + (sheaveR + 0.08) / 2, 0);
    root.add(cheek);
  }

  // F-22: Top 2:1 CWT Sheave Rope Guard Shroud
  const cwtGuard = new THREE.Mesh(
    new THREE.TorusGeometry(sheaveR + 0.03, 0.008, 6, 24, Math.PI),
    mats.redSafety
  );
  cwtGuard.name = 'SheaveRopeGuard_CWT';
  cwtGuard.rotation.y = Math.PI / 2;
  cwtGuard.position.set(0, sheaveY, 0);
  root.add(cwtGuard);

  return {
    root,
    sheaveLocalY: sheaveY,
    sheaveRadius: sheaveR,
    bottomLocalY: -frameH / 2,
    update(snap) {
      const m = snap.mechanics;
      root.position.y = m.counterweightY;
      sheaveGroup.rotation.x = -m.crossheadSheaveAngleRad;
    },
  };
}
