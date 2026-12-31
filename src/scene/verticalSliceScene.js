import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BUILDING_SPEC,
  computeBuildingElevations,
  SAFETY_HOISTWAY_SPEC,
  CAR_LANDING_SPEC,
} from '../specs/index.js';
import { buildMachineRoomAssembly } from './machineRoom/index.js';

/**
 * Otis #72 Machine 3D Scene (Phase 2: High-Detail Machine Room + Cutaway Hoistway).
 * Reads simulation snapshots only — zero physics/control logic lives here.
 */
export class VerticalSliceScene {
  constructor(container) {
    this.container = container;
    this.elev = computeBuildingElevations(BUILDING_SPEC);
    this.cameraMode = 'machine';
    this._lastFollowCarY = this.elev.bottomFloorY;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1015);

    this.camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.05, 250);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    // Procedural studio/industrial IBL for metallic sheaves, copper commutator, and brass
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;

    this._setupLights();
    this._buildHoistway();
    this.machineRoom = buildMachineRoomAssembly({ elev: this.elev });
    this.scene.add(this.machineRoom.root);
    this._buildCarAndCounterweight();
    this._buildDynamicRopes();
    this.setCameraPreset('machine', this.elev.bottomFloorY);

    window.addEventListener('resize', () => this._onResize());
  }

  _setupLights() {
    this.scene.add(new THREE.AmbientLight(0xdbe8f5, 0.45));
    const dir = new THREE.DirectionalLight(0xffffff, 1.1);
    dir.position.set(14, 52, 22);
    this.scene.add(dir);

    const fill = new THREE.DirectionalLight(0x9ec5e8, 0.4);
    fill.position.set(-12, 30, -16);
    this.scene.add(fill);
  }

  _buildHoistway() {
    const w = BUILDING_SPEC.hoistwayWidthX.value;
    const d = BUILDING_SPEC.hoistwayDepthZ.value;

    const pitFloor = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.6, 0.2, d + 0.6),
      new THREE.MeshStandardMaterial({ color: 0x2a313a, roughness: 0.9 })
    );
    pitFloor.position.set(0, -0.1, 0);
    this.scene.add(pitFloor);

    const shaftBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(w, this.elev.machineRoomFloorY, d)),
      new THREE.LineBasicMaterial({ color: 0x3b4d61, transparent: true, opacity: 0.5 })
    );
    shaftBox.position.set(0, this.elev.machineRoomFloorY / 2, 0);
    this.scene.add(shaftBox);

    const slabMat = new THREE.MeshStandardMaterial({ color: 0x232c36, transparent: true, opacity: 0.45 });
    for (let i = 0; i < this.elev.floorElevations.length; i += 1) {
      const y = this.elev.floorElevations[i];
      const landing = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.14, 1.1), slabMat);
      landing.position.set(0, y - 0.07, d / 2 + 0.55);
      this.scene.add(landing);
    }

    const railMat = new THREE.MeshStandardMaterial({ color: 0x8ea0b2, metalness: 0.75, roughness: 0.35 });
    const railH = this.elev.machineRoomFloorY - 0.2;
    const carRailX = CAR_LANDING_SPEC.cab.interiorWidthXEst.value / 2 + 0.14;
    for (const sign of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, railH, 0.14), railMat);
      rail.position.set(sign * carRailX, railH / 2, 0);
      this.scene.add(rail);
    }

    const bufH = SAFETY_HOISTWAY_SPEC.oilBuffer.minStroke500fpm.value + 0.65;
    const bufMat = new THREE.MeshStandardMaterial({ color: 0x2f5a45, metalness: 0.3, roughness: 0.6 });
    const carBuf = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, bufH, 16), bufMat);
    carBuf.position.set(0, bufH / 2, 0);
    this.scene.add(carBuf);

    const cwtBuf = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, bufH, 16), bufMat);
    cwtBuf.position.set(0, bufH / 2, -0.92);
    this.scene.add(cwtBuf);
  }

  _buildCarAndCounterweight() {
    const cab = CAR_LANDING_SPEC.cab;
    const w = cab.interiorWidthXEst.value;
    const h = cab.interiorHeightYEst.value;
    const d = cab.interiorDepthZEst.value;

    this.carGroup = new THREE.Group();
    this.carGroup.position.set(0, this.elev.bottomFloorY, 0);

    const cabMat = new THREE.MeshStandardMaterial({
      color: 0xc2b28f,
      transparent: true,
      opacity: 0.48,
      roughness: 0.6,
    });
    const cabMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cabMat);
    cabMesh.position.y = h / 2;
    this.carGroup.add(cabMesh);

    const slingMat = new THREE.MeshStandardMaterial({ color: 0x4b5c6e, metalness: 0.6, roughness: 0.45 });
    const crosshead = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.18, 0.28), slingMat);
    crosshead.position.y = h + 0.15;
    this.carGroup.add(crosshead);

    const safetyPlank = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.22, 0.34), slingMat);
    safetyPlank.position.y = -0.18;
    this.carGroup.add(safetyPlank);

    const rCross = cab.crossheadSheaveDiameterEst.value / 2;
    this.crossheadSheave = new THREE.Mesh(new THREE.CylinderGeometry(rCross, rCross, 0.18, 24), slingMat);
    this.crossheadSheave.rotation.z = Math.PI / 2;
    this.crossheadSheave.position.set(0, h + 0.42, 0);
    this.carGroup.add(this.crossheadSheave);

    const doorW = CAR_LANDING_SPEC.doorOperator.clearOpeningWidth.value / 2;
    const doorH = CAR_LANDING_SPEC.doorOperator.clearOpeningHeight.value;
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x8c9aa8, metalness: 0.65, roughness: 0.35 });
    this.doorLeft = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.05), doorMat);
    this.doorRight = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.05), doorMat);
    this.doorLeft.position.set(-doorW / 2, doorH / 2, d / 2 + 0.04);
    this.doorRight.position.set(doorW / 2, doorH / 2, d / 2 + 0.04);
    this.carGroup.add(this.doorLeft, this.doorRight);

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
    // 9 control points wrapping tangentially over #72 Drive Sheave & Secondary Sheave rims
    const positions = new Float32Array(9 * 3);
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
    } else if (mode === 'follow') {
      this._lastFollowCarY = carY;
      this.controls.target.set(0, carY + 1.4, 0);
      this.camera.position.set(4.8, carY + 2.3, 6.2);
    } else if (mode === 'machine') {
      this.camera.position.set(2.9, mrY + 2.35, 3.55);
      this.controls.target.set(0, mrY + 0.88, -0.15);
    } else if (mode === 'brakeComm') {
      this.camera.position.set(0.65, mrY + 1.38, 1.55);
      this.controls.target.set(0.22, mrY + 0.94, -0.2);
    } else if (mode === 'controller') {
      this.camera.position.set(-0.35, mrY + 1.55, 0.95);
      this.controls.target.set(1.55, mrY + 1.18, -0.12);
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

    this.carGroup.position.y = m.carY;
    this.cwtGroup.position.y = m.counterweightY;
    this.crossheadSheave.rotation.x = m.crossheadSheaveAngleRad;

    const halfW = CAR_LANDING_SPEC.doorOperator.clearOpeningWidth.value / 4;
    this.doorLeft.position.x = -halfW - d.panelOffsetM;
    this.doorRight.position.x = halfW + d.panelOffsetM;
    this.doorCrankPivot.rotation.z = -d.crankAngleRad;

    this.machineRoom.update(snap);

    // Dynamic 2:1 Hoist Rope wrapping tangentially over #72 Drive & Secondary Sheave rims
    const drvP = this.machineRoom.driveWorldPos;
    const rD = this.machineRoom.driveRadius;
    const secP = this.machineRoom.secWorldPos;
    const rS = this.machineRoom.secRadius;
    const carTopY = m.carY + CAR_LANDING_SPEC.cab.interiorHeightYEst.value + 0.42;
    const cwtTopY = m.counterweightY + 1.55;
    const pos = this.ropeGeo.attributes.position.array;
    const pts = [
      [0.25, this.elev.machineRoomFloorY - 0.3, 0.18],
      [0.0, carTopY, 0.12],
      [drvP.x, drvP.y, drvP.z + rD],
      [drvP.x, drvP.y + rD, drvP.z],
      [drvP.x, drvP.y, drvP.z - rD],
      [secP.x, secP.y - rS, secP.z],
      [secP.x, secP.y, secP.z - rS],
      [0.0, cwtTopY, -0.92],
      [0.25, this.elev.machineRoomFloorY - 0.3, -0.92],
    ];
    for (let i = 0; i < pts.length; i += 1) {
      pos[i * 3] = pts[i][0];
      pos[i * 3 + 1] = pts[i][1];
      pos[i * 3 + 2] = pts[i][2];
    }
    this.ropeGeo.attributes.position.needsUpdate = true;

    // Delta-Y follow tracking preserves user OrbitControls rotation & zoom around the moving car
    if (this.cameraMode === 'follow') {
      const deltaY = m.carY - this._lastFollowCarY;
      this.camera.position.y += deltaY;
      this.controls.target.y += deltaY;
      this._lastFollowCarY = m.carY;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  _onResize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }
}
