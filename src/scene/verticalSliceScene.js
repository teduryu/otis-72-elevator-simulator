import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  BUILDING_SPEC,
  computeBuildingElevations,
  MACHINE_72_SPEC,
  POWER_CONTROL_SPEC,
  SAFETY_HOISTWAY_SPEC,
  CAR_LANDING_SPEC,
} from '../specs/index.js';

/**
 * Phase 1 L1 (Blockout + Functional Motion) 3D Vertical Slice Scene.
 * Reads simulation snapshots only — zero physics/control logic lives here.
 */
export class VerticalSliceScene {
  constructor(container) {
    this.container = container;
    this.elev = computeBuildingElevations(BUILDING_SPEC);
    this.cameraMode = 'cutaway';

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1015);

    this.camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.05, 250);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;

    this._setupLights();
    this._buildHoistway();
    this._buildMachineRoom();
    this._buildCarAndCounterweight();
    this._buildDynamicRopes();
    this.setCameraPreset('cutaway', this.elev.bottomFloorY);

    window.addEventListener('resize', () => this._onResize());
  }

  _setupLights() {
    this.scene.add(new THREE.AmbientLight(0xdbe8f5, 0.65));
    const dir = new THREE.DirectionalLight(0xffffff, 1.15);
    dir.position.set(14, 48, 22);
    this.scene.add(dir);

    const mrLight = new THREE.PointLight(0xffe9c7, 2.2, 16);
    mrLight.position.set(0, this.elev.machineRoomFloorY + 2.8, 1.2);
    this.scene.add(mrLight);
  }

  _buildHoistway() {
    const w = BUILDING_SPEC.hoistwayWidthX.value;
    const d = BUILDING_SPEC.hoistwayDepthZ.value;
    const totalH = this.elev.machineRoomCeilingY;

    // Pit floor (Y = 0)
    const pitFloor = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.6, 0.2, d + 0.6),
      new THREE.MeshStandardMaterial({ color: 0x2a313a, roughness: 0.9 })
    );
    pitFloor.position.set(0, -0.1, 0);
    this.scene.add(pitFloor);

    // Cutaway hoistway shaft outline
    const shaftBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(w, this.elev.machineRoomFloorY, d)),
      new THREE.LineBasicMaterial({ color: 0x3b4d61, transparent: true, opacity: 0.5 })
    );
    shaftBox.position.set(0, this.elev.machineRoomFloorY / 2, 0);
    this.scene.add(shaftBox);

    // Floor slabs (1F..10F)
    const slabMat = new THREE.MeshStandardMaterial({ color: 0x232c36, transparent: true, opacity: 0.45 });
    for (let i = 0; i < this.elev.floorElevations.length; i += 1) {
      const y = this.elev.floorElevations[i];
      const landing = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.14, 1.1), slabMat);
      landing.position.set(0, y - 0.07, d / 2 + 0.55);
      this.scene.add(landing);
    }

    // Secondary sheave slab & Machine room slab
    const mrSlab = new THREE.Mesh(
      new THREE.BoxGeometry(w + 2.6, BUILDING_SPEC.machineRoomFloorThickness.value, d + 2.6),
      new THREE.MeshStandardMaterial({ color: 0x2e3742, roughness: 0.85 })
    );
    mrSlab.position.set(0, this.elev.machineRoomFloorY - 0.15, 0);
    this.scene.add(mrSlab);

    // Car T-section guide rails (±X) & CWT guide rails (-Z)
    const railMat = new THREE.MeshStandardMaterial({ color: 0x8ea0b2, metalness: 0.75, roughness: 0.35 });
    const railH = this.elev.machineRoomFloorY - 0.2;
    const carRailX = CAR_LANDING_SPEC.cab.interiorWidthXEst.value / 2 + 0.14;
    for (const sign of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, railH, 0.14), railMat);
      rail.position.set(sign * carRailX, railH / 2, 0);
      this.scene.add(rail);
    }

    // Pit Otis 2220 Oil Buffers (Car & Counterweight)
    const bufH = SAFETY_HOISTWAY_SPEC.oilBuffer.minStroke500fpm.value + 0.65;
    const bufMat = new THREE.MeshStandardMaterial({ color: 0x2f5a45, metalness: 0.3, roughness: 0.6 });
    const carBuf = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, bufH, 16), bufMat);
    carBuf.position.set(0, bufH / 2, 0);
    this.scene.add(carBuf);

    const cwtBuf = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, bufH, 16), bufMat);
    cwtBuf.position.set(0, bufH / 2, -0.92);
    this.scene.add(cwtBuf);

    void totalH;
  }

  _buildMachineRoom() {
    const mrY = this.elev.machineRoomFloorY;
    const secY = this.elev.secondarySlabY;
    const otisGreen = new THREE.MeshStandardMaterial({
      color: MACHINE_72_SPEC.paintColorHex.value,
      metalness: 0.35,
      roughness: 0.5,
    });
    const castBlack = new THREE.MeshStandardMaterial({ color: 0x1e2226, metalness: 0.4, roughness: 0.7 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xaab6c2, metalness: 0.8, roughness: 0.3 });

    // --- 1. Otis #72 Machine (L1) ---
    const m72 = new THREE.Group();
    m72.position.set(0, mrY, -0.2);

    const bed = new THREE.Mesh(
      new THREE.BoxGeometry(
        MACHINE_72_SPEC.bedplateLengthX.value,
        MACHINE_72_SPEC.bedplateHeightY.value,
        MACHINE_72_SPEC.bedplateWidthZ.value
      ),
      castBlack
    );
    bed.position.y = MACHINE_72_SPEC.bedplateHeightY.value / 2;
    m72.add(bed);

    const shaftY = MACHINE_72_SPEC.bedplateHeightY.value + MACHINE_72_SPEC.shaftCenterHeightAboveBedplate.value;
    const statorR = MACHINE_72_SPEC.statorOuterDiameter.value / 2;
    const stator = new THREE.Mesh(new THREE.CylinderGeometry(statorR, statorR, 0.65, 28), otisGreen);
    stator.rotation.z = Math.PI / 2;
    stator.position.set(0.35, shaftY, 0);
    m72.add(stator);

    // Rotating φ30 in Drive Sheave + spoke markers
    const rDrive = MACHINE_72_SPEC.driveSheaveDiameter.value / 2;
    this.driveSheaveGroup = new THREE.Group();
    this.driveSheaveGroup.position.set(-0.28, shaftY, 0);
    const sheaveMesh = new THREE.Mesh(new THREE.CylinderGeometry(rDrive, rDrive, 0.24, 32), castBlack);
    sheaveMesh.rotation.z = Math.PI / 2;
    this.driveSheaveGroup.add(sheaveMesh);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.26, rDrive * 1.9, 0.04), steelMat);
    this.driveSheaveGroup.add(spoke);
    m72.add(this.driveSheaveGroup);

    // Animated Brake Arms (A-34-TM / 6912D)
    this.brakeLeftArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.1), otisGreen);
    this.brakeLeftArm.position.set(-0.04, shaftY + 0.05, 0.36);
    m72.add(this.brakeLeftArm);
    this.brakeRightArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.1), otisGreen);
    this.brakeRightArm.position.set(-0.04, shaftY + 0.05, -0.36);
    m72.add(this.brakeRightArm);

    this.scene.add(m72);

    // Secondary Sheave (φ28 in, 1/2 groove pitch axial offset)
    const rSec = MACHINE_72_SPEC.secondarySheaveDiameter.value / 2;
    this.secSheaveGroup = new THREE.Group();
    this.secSheaveGroup.position.set(-0.28 + MACHINE_72_SPEC.secondarySheaveAxialOffset.value, secY, -0.58);
    const secMesh = new THREE.Mesh(new THREE.CylinderGeometry(rSec, rSec, 0.24, 28), castBlack);
    secMesh.rotation.z = Math.PI / 2;
    this.secSheaveGroup.add(secMesh);
    const secSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.26, rSec * 1.9, 0.04), steelMat);
    this.secSheaveGroup.add(secSpoke);
    this.scene.add(this.secSheaveGroup);

    // --- 2. Otis DC MG Set (L1) ---
    const mgGroup = new THREE.Group();
    mgGroup.position.set(-1.65, mrY, 0.85);
    const mgBed = new THREE.Mesh(
      new THREE.BoxGeometry(POWER_CONTROL_SPEC.mgSet.bedplateWidthEst.value, 0.16, POWER_CONTROL_SPEC.mgSet.bedplateLengthEst.value),
      castBlack
    );
    mgBed.position.y = 0.08;
    mgGroup.add(mgBed);

    this.mgRotorGroup = new THREE.Group();
    this.mgRotorGroup.position.set(0, 0.44, 0);
    const mgBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.55, 20), otisGreen);
    mgBody.rotation.x = Math.PI / 2;
    this.mgRotorGroup.add(mgBody);
    const mgFlag = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.04, 0.08), steelMat);
    mgFlag.position.z = 0.82;
    this.mgRotorGroup.add(mgFlag);
    mgGroup.add(this.mgRotorGroup);
    this.scene.add(mgGroup);

    // --- 3. Otis 69UA Relay Controller Panel (L1) ---
    const ctrl = POWER_CONTROL_SPEC.controller;
    const panelGroup = new THREE.Group();
    panelGroup.position.set(1.75, mrY, 0.5);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, ctrl.cabinetHeightEst.value, ctrl.cabinetWidthEst.value),
      castBlack
    );
    frame.position.y = ctrl.cabinetHeightEst.value / 2;
    panelGroup.add(frame);

    this.relayMeshes = {};
    const relayKeys = ['MG', 'UP', 'DOWN', 'BK', 'ACCEL_1', 'ACCEL_2', 'ACCEL_3', 'ACCEL_4', 'HS', 'SUICIDE'];
    relayKeys.forEach((key, i) => {
      const mat = new THREE.MeshStandardMaterial({ color: 0x33404f, emissive: 0x000000 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.14), mat);
      const col = i % 5;
      const row = Math.floor(i / 5);
      mesh.position.set(-0.12, 1.45 - row * 0.32, -0.4 + col * 0.2);
      panelGroup.add(mesh);
      this.relayMeshes[key] = mesh;
    });
    this.scene.add(panelGroup);

    // --- 4. Otis 6850BJ "Pie Plate" Selector (L1) ---
    const selGroup = new THREE.Group();
    selGroup.position.set(1.65, mrY, -0.95);
    const selFrame = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.9, 0.55), castBlack);
    selFrame.position.y = 0.95;
    selGroup.add(selFrame);

    this.piePlateGroup = new THREE.Group();
    this.piePlateGroup.position.set(-0.26, 1.25, 0);
    const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 24), steelMat);
    pie.rotation.z = Math.PI / 2;
    this.piePlateGroup.add(pie);
    const pieMarker = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.2, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xff5e1a, emissive: 0x551800 })
    );
    pieMarker.position.y = 0.09;
    this.piePlateGroup.add(pieMarker);
    selGroup.add(this.piePlateGroup);

    this.selectorCarriage = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.12, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xd9a74a, metalness: 0.7, roughness: 0.3 })
    );
    this.selectorCarriage.position.set(-0.25, 0.3, 0);
    selGroup.add(this.selectorCarriage);
    this.scene.add(selGroup);

    // --- 5. Otis Type F Flyball Governor (L1) ---
    const govGroup = new THREE.Group();
    govGroup.position.set(-1.3, mrY, -1.1);
    const govBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.55, 16), otisGreen);
    govBase.position.y = 0.275;
    govGroup.add(govBase);

    const rGov = SAFETY_HOISTWAY_SPEC.governor.minSheavePitchDiameter6Strand.value / 2;
    this.govSheave = new THREE.Mesh(new THREE.CylinderGeometry(rGov, rGov, 0.08, 24), castBlack);
    this.govSheave.rotation.x = Math.PI / 2;
    this.govSheave.position.set(0, 0.55, 0.14);
    govGroup.add(this.govSheave);

    this.flyballGroup = new THREE.Group();
    this.flyballGroup.position.set(0, 0.92, 0);
    this.flyballLeft = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), steelMat);
    this.flyballRight = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), steelMat);
    this.flyballGroup.add(this.flyballLeft, this.flyballRight);
    govGroup.add(this.flyballGroup);
    this.scene.add(govGroup);
  }

  _buildCarAndCounterweight() {
    const cab = CAR_LANDING_SPEC.cab;
    const w = cab.interiorWidthXEst.value;
    const h = cab.interiorHeightYEst.value;
    const d = cab.interiorDepthZEst.value;

    // Car Group (origin at car floor sill Y)
    this.carGroup = new THREE.Group();
    this.carGroup.position.set(0, this.elev.bottomFloorY, 0);

    // Translucent cab shell
    const cabMat = new THREE.MeshStandardMaterial({
      color: 0xc2b28f,
      transparent: true,
      opacity: 0.48,
      roughness: 0.6,
    });
    const cabMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cabMat);
    cabMesh.position.y = h / 2;
    this.carGroup.add(cabMesh);

    // Car Sling (Crosshead, Stiles, Safety Plank)
    const slingMat = new THREE.MeshStandardMaterial({ color: 0x4b5c6e, metalness: 0.6, roughness: 0.45 });
    const crosshead = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.18, 0.28), slingMat);
    crosshead.position.y = h + 0.15;
    this.carGroup.add(crosshead);

    const safetyPlank = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.22, 0.34), slingMat);
    safetyPlank.position.y = -0.18;
    this.carGroup.add(safetyPlank);

    // 2:1 Crosshead Sheave
    const rCross = cab.crossheadSheaveDiameterEst.value / 2;
    this.crossheadSheave = new THREE.Mesh(new THREE.CylinderGeometry(rCross, rCross, 0.18, 24), slingMat);
    this.crossheadSheave.rotation.z = Math.PI / 2;
    this.crossheadSheave.position.set(0, h + 0.42, 0);
    this.carGroup.add(this.crossheadSheave);

    // Center-opening 6970A Car Doors (+Z face)
    const doorW = CAR_LANDING_SPEC.doorOperator.clearOpeningWidth.value / 2;
    const doorH = CAR_LANDING_SPEC.doorOperator.clearOpeningHeight.value;
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x8c9aa8, metalness: 0.65, roughness: 0.35 });
    this.doorLeft = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.05), doorMat);
    this.doorRight = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.05), doorMat);
    this.doorLeft.position.set(-doorW / 2, doorH / 2, d / 2 + 0.04);
    this.doorRight.position.set(doorW / 2, doorH / 2, d / 2 + 0.04);
    this.carGroup.add(this.doorLeft, this.doorRight);

    // 6970A Harmonic Crank Arm on car top
    this.doorCrankPivot = new THREE.Group();
    this.doorCrankPivot.position.set(0, h + 0.18, d / 2 - 0.12);
    const crankArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.36, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xff5e1a, metalness: 0.4, roughness: 0.4 })
    );
    crankArm.position.y = 0.18;
    this.doorCrankPivot.add(crankArm);
    this.carGroup.add(this.doorCrankPivot);

    this.scene.add(this.carGroup);

    // Counterweight (-Z rear of shaft)
    this.cwtGroup = new THREE.Group();
    const cwtMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 3.1, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x3b444f, metalness: 0.5, roughness: 0.65 })
    );
    this.cwtGroup.add(cwtMesh);
    this.cwtGroup.position.set(0, this.elev.topFloorY, -0.92);
    this.scene.add(this.cwtGroup);
  }

  _buildDynamicRopes() {
    const ropeMat = new THREE.LineBasicMaterial({ color: 0xcbd5e1 });
    this.ropeGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(6 * 3);
    this.ropeGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.ropeLine = new THREE.Line(this.ropeGeo, ropeMat);
    this.scene.add(this.ropeLine);
  }

  setCameraPreset(mode, carY = this.elev.bottomFloorY) {
    this.cameraMode = mode;
    const mrY = this.elev.machineRoomFloorY;

    if (mode === 'cutaway') {
      this.camera.position.set(22, this.elev.travel * 0.62, 28);
      this.controls.target.set(0, this.elev.travel * 0.55, 0);
    } else if (mode === 'machine') {
      this.camera.position.set(3.4, mrY + 2.6, 3.8);
      this.controls.target.set(0, mrY + 0.9, -0.2);
    } else if (mode === 'cartop') {
      this.camera.position.set(2.2, carY + 3.4, 2.6);
      this.controls.target.set(0, carY + 2.6, 0.4);
    } else if (mode === 'pit') {
      this.camera.position.set(3.0, 2.2, 3.6);
      this.controls.target.set(0, 1.0, -0.2);
    } else if (mode === 'landing') {
      this.camera.position.set(0.4, this.elev.bottomFloorY + 1.5, 4.4);
      this.controls.target.set(0, this.elev.bottomFloorY + 1.2, 0.6);
    }
    this.controls.update();
  }

  /**
   * Apply headless simulation snapshot to all 3D transforms.
   */
  syncFromSnapshot(snap) {
    const m = snap.mechanics;
    const d = snap.door;
    const drv = snap.drive;
    const sel = snap.selector;
    const ctrl = snap.controller;

    // Car & Counterweight
    this.carGroup.position.y = m.carY;
    this.cwtGroup.position.y = m.counterweightY;

    // 6970A Center-Opening Doors & Harmonic Crank
    const halfW = CAR_LANDING_SPEC.doorOperator.clearOpeningWidth.value / 4;
    this.doorLeft.position.x = -halfW - d.panelOffsetM;
    this.doorRight.position.x = halfW + d.panelOffsetM;
    this.doorCrankPivot.rotation.z = -d.crankAngleRad;

    // Otis #72 Machine Sheaves & Brake Arms
    this.driveSheaveGroup.rotation.x = m.driveSheaveAngleRad;
    this.secSheaveGroup.rotation.x = m.secondarySheaveAngleRad;
    this.crossheadSheave.rotation.x = m.crossheadSheaveAngleRad;

    const brakeSpread = m.brakeOpenRatio * 0.045;
    this.brakeLeftArm.position.z = 0.36 + brakeSpread;
    this.brakeRightArm.position.z = -0.36 - brakeSpread;

    // MG Set Rotor
    this.mgRotorGroup.rotation.z = drv.mgShaftAngleRad;

    // 6850BJ Selector Pie Plate & Carriage
    this.piePlateGroup.rotation.x = sel.piePlateAngleRad;
    this.selectorCarriage.position.y = 0.25 + sel.carriageRatio * 1.45;

    // Type F Flyball Governor
    this.govSheave.rotation.z = m.governorSheaveAngleRad;
    this.flyballGroup.rotation.y += Math.abs(m.carV) * 0.08 + 0.005;
    const spreadX = 0.08 + Math.sin(m.flyballAngleRad) * 0.16;
    const dropY = -Math.cos(m.flyballAngleRad) * 0.16;
    this.flyballLeft.position.set(-spreadX, dropY, 0);
    this.flyballRight.position.set(spreadX, dropY, 0);

    // 69UA Relay LEDs in 3D Machine Room
    for (const [key, mesh] of Object.entries(this.relayMeshes)) {
      const on = Boolean(ctrl.relays[key]);
      if (key === 'SUICIDE') {
        mesh.material.emissive.setHex(on ? 0xaa6c10 : 0x000000);
      } else {
        mesh.material.emissive.setHex(on ? 0x1ea870 : 0x000000);
      }
    }

    // Dynamic 2:1 Hoist Rope Path (Dead-end -> Car Crosshead -> #72 Sheave -> Sec Sheave -> CWT -> Dead-end)
    const mrY = this.elev.machineRoomFloorY + 0.92;
    const secY = this.elev.secondarySlabY;
    const carTopY = m.carY + CAR_LANDING_SPEC.cab.interiorHeightYEst.value + 0.42;
    const cwtTopY = m.counterweightY + 1.55;
    const pos = this.ropeGeo.attributes.position.array;
    const pts = [
      [0.3, this.elev.machineRoomFloorY - 0.3, 0.2],
      [0.0, carTopY, 0.0],
      [-0.28, mrY, 0.0],
      [-0.28, secY, -0.58],
      [0.0, cwtTopY, -0.92],
      [0.3, this.elev.machineRoomFloorY - 0.3, -0.92],
    ];
    for (let i = 0; i < pts.length; i += 1) {
      pos[i * 3] = pts[i][0];
      pos[i * 3 + 1] = pts[i][1];
      pos[i * 3 + 2] = pts[i][2];
    }
    this.ropeGeo.attributes.position.needsUpdate = true;

    // Follow-car camera tracking
    if (this.cameraMode === 'follow') {
      const targetY = m.carY + 1.3;
      this.controls.target.y += (targetY - this.controls.target.y) * 0.12;
      this.camera.position.set(4.5, this.controls.target.y + 1.8, 6.2);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  _onResize() {
    this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
  }
}
