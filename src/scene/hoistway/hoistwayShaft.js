import * as THREE from 'three';
import { BUILDING_SPEC, CAR_LANDING_SPEC } from '../../specs/index.js';

function createFloorMarkerTexture(floorNum) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1e252d';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#60748a';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 122, 58);
  ctx.fillStyle = '#e2edf7';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${floorNum}F`, 64, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Architectural Cutaway Hoistway Shaft & 10-Story Landing Portals:
 * - Concrete pit floor + yellow safety clearance perimeter
 * - Rear (-Z) and Left (-X) cutaway concrete shaft walls with 1F–10F stencil plaques
 * - 10 Landing floor slabs with brushed aluminum door sills, steel entrance frames & side return walls
 * - Switchable between 'cutaway' (architectural translucent walls) and 'wireframe' (pure mechanical view)
 */
export function buildHoistwayShaft(mats, { elev }) {
  const root = new THREE.Group();
  root.name = 'HoistwayShaftArchitecture';

  const w = BUILDING_SPEC.hoistwayWidthX.value;
  const d = BUILDING_SPEC.hoistwayDepthZ.value;
  const shaftH = elev.machineRoomFloorY;

  // --- 1. Concrete Pit Floor (Y = 0) & Pit Wall Curb ---
  const pitFloor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.24, d + 0.8), mats.concrete);
  pitFloor.position.set(0, -0.12, 0);
  root.add(pitFloor);

  const pitStripe = new THREE.Mesh(new THREE.BoxGeometry(w, 0.01, 0.08), mats.hazardStripe);
  pitStripe.position.set(0, 0.005, d / 2 - 0.08);
  root.add(pitStripe);

  // --- 2. Wireframe Hoistway Envelope ---
  const shaftEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(w, shaftH, d)),
    new THREE.LineBasicMaterial({ color: 0x3b4d61, transparent: true, opacity: 0.45 })
  );
  shaftEdges.position.set(0, shaftH / 2, 0);
  root.add(shaftEdges);

  // --- 3. Architectural Cutaway Concrete Walls (Rear -Z and Left -X) ---
  const wallGroup = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x262f3a,
    roughness: 0.9,
    metalness: 0.05,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
  });

  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, shaftH, 0.14), wallMat);
  rearWall.position.set(0, shaftH / 2, -d / 2 - 0.07);
  wallGroup.add(rearWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, shaftH, d), wallMat);
  leftWall.position.set(-w / 2 - 0.07, shaftH / 2, 0);
  wallGroup.add(leftWall);

  root.add(wallGroup);

  // --- 4. 1F..10F Landing Slabs, Brushed Aluminum Sills, Entrance Frames & Hall Return Piers ---
  const slabMat = new THREE.MeshStandardMaterial({
    color: 0x25303c,
    roughness: 0.85,
    transparent: true,
    opacity: 0.62,
  });
  const pierMat = new THREE.MeshStandardMaterial({
    color: 0x2d3743,
    roughness: 0.78,
    metalness: 0.08,
    transparent: true,
    opacity: 0.78,
  });
  const doorW = CAR_LANDING_SPEC.doorOperator.clearOpeningWidth.value; // 1.067 m
  const doorH = CAR_LANDING_SPEC.doorOperator.clearOpeningHeight.value; // 2.134 m
  const jambW = 0.09;
  const pierW = 0.34;

  for (let i = 0; i < elev.floorElevations.length; i += 1) {
    const y = elev.floorElevations[i];
    const floorNum = i + 1;

    // Landing slab projecting forward (+Z)
    const landing = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.14, 1.15), slabMat);
    landing.position.set(0, y - 0.07, d / 2 + 0.575);
    root.add(landing);

    // Grooved brushed-aluminum landing door sill
    const sill = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.22, 0.025, 0.14), mats.machinedSteel);
    sill.position.set(0, y + 0.012, d / 2 + 0.04);
    root.add(sill);

    // Steel hoistway entrance frame (left jamb, right jamb, transom header)
    for (const sx of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, doorH + 0.1, 0.12), mats.darkSteel);
      jamb.position.set(sx * (doorW / 2 + jambW / 2), y + (doorH + 0.1) / 2, d / 2 + 0.04);
      root.add(jamb);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(doorW + jambW * 2, 0.14, 0.12), mats.darkSteel);
    header.position.set(0, y + doorH + 0.07, d / 2 + 0.04);
    root.add(header);

    // Right-side architectural hall pier (+X) so Otis 2040/TD74 Hall Touch Stations mount flush on wall
    const rightPier = new THREE.Mesh(new THREE.BoxGeometry(pierW, doorH + 0.32, 0.08), pierMat);
    rightPier.position.set(doorW / 2 + jambW + pierW / 2 - 0.01, y + (doorH + 0.32) / 2, d / 2 + 0.04);
    root.add(rightPier);

    // Stenciled Floor Plaque inside rear wall (-Z) and on front lintel (2F–10F; 1F hosts the brass Rotodial)
    const plaqueMat = new THREE.MeshBasicMaterial({ map: createFloorMarkerTexture(floorNum) });
    const rearPlaque = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.21), plaqueMat);
    rearPlaque.position.set(-w / 2 + 0.38, y + 1.5, -d / 2 + 0.02);
    wallGroup.add(rearPlaque);

    if (floorNum > 1) {
      const lintelPlaque = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.14), plaqueMat);
      lintelPlaque.position.set(0, y + doorH + 0.07, d / 2 + 0.105);
      root.add(lintelPlaque);
    }
  }

  // --- F-22: Vertical Hoistway Wireway & Toggleable Front Fascia Plates ---
  const wirewayGroup = new THREE.Group();
  wirewayGroup.name = 'HoistwayWireway_Vertical';
  const wireway = new THREE.Mesh(new THREE.BoxGeometry(0.11, shaftH - 0.6, 0.09), mats.galvanizedSteel);
  wireway.position.set(-w / 2 + 0.12, (shaftH - 0.6) / 2 + 0.3, -0.35);
  wirewayGroup.add(wireway);
  root.add(wirewayGroup);

  const fasciaGroup = new THREE.Group();
  fasciaGroup.name = 'FrontFasciaPlates';
  const fasciaMat = mats.galvanizedSteel.clone();
  fasciaMat.transparent = true;
  fasciaMat.opacity = 0.28;
  for (let i = 0; i < elev.floorElevations.length - 1; i += 1) {
    const yBot = elev.floorElevations[i] + doorH + 0.14;
    const yTop = elev.floorElevations[i + 1];
    const fH = Math.max(0.2, yTop - yBot);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.16, fH, 0.016), fasciaMat);
    plate.position.set(0, yBot + fH / 2, d / 2 - 0.01);
    fasciaGroup.add(plate);
  }
  fasciaGroup.visible = false; // Default off in cutaway so car/doors remain unobscured
  root.add(fasciaGroup);

  return {
    root,
    setShaftMode(mode) {
      wallGroup.visible = mode !== 'wireframe';
    },
    setFasciaVisible(visible) {
      fasciaGroup.visible = Boolean(visible);
    },
  };
}
