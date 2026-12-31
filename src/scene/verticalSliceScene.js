import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BUILDING_SPEC,
  computeBuildingElevations,
  CAR_LANDING_SPEC,
} from '../specs/index.js';
import { buildMachineRoomAssembly } from './machineRoom/index.js';
import { buildHoistwayAssembly } from './hoistway/index.js';

/**
 * Otis #72 Machine 3D Scene (Phase 3: High-Detail Machine Room + Hoistway, Pit & 2:1 Roping).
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

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;

    this._setupLights();

    // Phase 2 High-Detail Machine Room
    this.machineRoom = buildMachineRoomAssembly({ elev: this.elev });
    this.scene.add(this.machineRoom.root);

    // Phase 3 High-Detail Hoistway, Pit, ISO T-Rails, Counterweight & 6-Rope 2:1 Double-Wrap
    this.hoistway = buildHoistwayAssembly({
      elev: this.elev,
      mats: this.machineRoom.mats,
      driveWorldPos: this.machineRoom.driveWorldPos,
      driveRadius: this.machineRoom.driveRadius,
      secWorldPos: this.machineRoom.secWorldPos,
      secRadius: this.machineRoom.secRadius,
    });
    this.scene.add(this.hoistway.root);

    // Car Assembly (Phase 4 will upgrade cab, 6261C roller guides, FGC, 6970A/6940A)
    this._buildCar();

    this.setCameraPreset('machine', this.elev.bottomFloorY);
    window.addEventListener('resize', () => this._onResize());
  }

  _setupLights() {
    this.scene.add(new THREE.AmbientLight(0xdbe8f5, 0.45));
    const dir = new THREE.DirectionalLight(0xffffff, 1.1);
    dir.position.set(14, 52, 22);
    this.scene.add(dir);

    const fill = new THREE.DirectionalLight(0x9ec5e8, 0.42);
    fill.position.set(-12, 30, -16);
    this.scene.add(fill);

    // Dedicated warm pit work light for inspecting Otis 2220 oil buffers & tension sheaves
    const pitLight = new THREE.PointLight(0xffe7c2, 12.0, 10);
    pitLight.position.set(0.8, 1.9, 0.6);
    this.scene.add(pitLight);
  }

  _buildCar() {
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
  }

  setShaftMode(mode) {
    this.hoistway.setShaftMode(mode);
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
      this.camera.position.set(2.6, 1.65, 2.9);
      this.controls.target.set(-0.1, 0.85, -0.45);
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
    this.crossheadSheave.rotation.x = m.crossheadSheaveAngleRad;

    const halfW = CAR_LANDING_SPEC.doorOperator.clearOpeningWidth.value / 4;
    this.doorLeft.position.x = -halfW - d.panelOffsetM;
    this.doorRight.position.x = halfW + d.panelOffsetM;
    this.doorCrankPivot.rotation.z = -d.crankAngleRad;

    this.machineRoom.update(snap);
    this.hoistway.update(snap);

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
