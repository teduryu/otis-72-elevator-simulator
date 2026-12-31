import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BUILDING_SPEC, computeBuildingElevations } from '../specs/index.js';
import { buildMachineRoomAssembly } from './machineRoom/index.js';
import { buildHoistwayAssembly } from './hoistway/index.js';
import { buildCarAndLandingAssembly } from './carLanding/index.js';

/**
 * Otis #72 Machine Complete 3D Elevator Scene
 * (Phase 2 Machine Room + Phase 3 Hoistway/Pit/2:1 Roping + Phase 4 Car/6970A/6940A/2040/Rotodial).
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

    // Phase 2: High-Detail Machine Room (#72 Machine, MG Set, 69UA, 6850BJ, Type F)
    this.machineRoom = buildMachineRoomAssembly({ elev: this.elev });
    this.scene.add(this.machineRoom.root);

    // Phase 3: High-Detail Hoistway, Pit, ISO T-Rails, Counterweight & 6-Rope 2:1 Double-Wrap
    this.hoistway = buildHoistwayAssembly({
      elev: this.elev,
      mats: this.machineRoom.mats,
      driveWorldPos: this.machineRoom.driveWorldPos,
      driveRadius: this.machineRoom.driveRadius,
      secWorldPos: this.machineRoom.secWorldPos,
      secRadius: this.machineRoom.secRadius,
    });
    this.scene.add(this.hoistway.root);

    // Phase 4: High-Detail Car, 6261C Roller Guides, Type B FGC, 6970A/6940A Doors & 2040/Rotodial
    this.carLanding = buildCarAndLandingAssembly({
      elev: this.elev,
      mats: this.machineRoom.mats,
    });
    this.scene.add(this.carLanding.root);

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

    // Dedicated 1F Lobby architectural light for brass Rotodial & 2040/TD74 hall touch station
    const lobbyLight = new THREE.PointLight(0xfff1d6, 14.0, 9);
    lobbyLight.position.set(0.4, this.elev.bottomFloorY + 2.75, 2.5);
    this.scene.add(lobbyLight);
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
      this._lastFollowCarY = carY;
      this.camera.position.set(1.75, carY + 3.25, 2.35);
      this.controls.target.set(0, carY + 2.55, 0.45);
    } else if (mode === 'pit') {
      this.camera.position.set(2.6, 1.65, 2.9);
      this.controls.target.set(-0.1, 0.85, -0.45);
    } else if (mode === 'landing') {
      this.camera.position.set(0.65, this.elev.bottomFloorY + 1.65, 3.65);
      this.controls.target.set(0.1, this.elev.bottomFloorY + 1.55, 1.0);
    }
    this.controls.update();
  }

  /**
   * Apply headless simulation snapshot to all 3D transforms.
   */
  syncFromSnapshot(snap) {
    const m = snap.mechanics;

    this.machineRoom.update(snap);
    this.hoistway.update(snap);
    this.carLanding.update(snap);

    if (this.cameraMode === 'follow' || this.cameraMode === 'cartop') {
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
