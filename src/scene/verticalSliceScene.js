import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BUILDING_SPEC, computeBuildingElevations } from '../specs/index.js';
import { buildMachineRoomAssembly } from './machineRoom/index.js';
import { buildHoistwayAssembly } from './hoistway/index.js';
import { buildCarAndLandingAssembly } from './carLanding/index.js';
import { exportObjectToGlb } from './gltfExporter.js';

/**
 * Otis #72 Machine Complete 3D Elevator Scene (Phases 2–6):
 * - Smooth cubic-eased camera tweening + live delta-Y tracking for follow & cartop modes
 * - Dynamic DPR quality selector + live FPS / draw-call / triangle telemetry
 * - Browser-native glTF 2.0 (.glb) export for Machine Room or Complete 10-Story System
 * Reads simulation snapshots only — zero physics/control logic lives here.
 */
export class VerticalSliceScene {
  constructor(container) {
    this.container = container;
    this.elev = computeBuildingElevations(BUILDING_SPEC);
    this.cameraMode = 'machine';
    this._lastFollowCarY = this.elev.bottomFloorY;
    this._tween = null;
    this._lastRenderTs = performance.now();
    this._fpsFrames = 0;
    this._fpsLastSample = performance.now();
    this._fps = 60;
    this.dprMode = 'auto';

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1015);

    const initW = Math.max(1, container.clientWidth || window.innerWidth || 1280);
    const initH = Math.max(1, container.clientHeight || window.innerHeight || 720);
    const initAspect = initW / initH;
    this.camera = new THREE.PerspectiveCamera(initAspect < 1 ? 58 : 45, initAspect, 0.05, 250);
    this.renderer = this._createRenderer();
    this._applyPixelRatio();
    this.renderer.setSize(initW, initH);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this._onResize();
    });

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    } catch (err) {
      console.warn('[Otis #72] RoomEnvironment IBL skipped; falling back to direct scene lighting:', err);
    }

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enableRotate = true;
    this.controls.enableZoom = true;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.zoomToCursor = true;
    this.controls.rotateSpeed = 0.78;
    this.controls.zoomSpeed = 1.25;
    this.controls.panSpeed = 0.9;
    this.controls.minDistance = 0.45;
    this.controls.maxDistance = 85;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    // Immediately cancel camera tween when the user grabs OrbitControls
    this.controls.addEventListener('start', () => {
      this._tween = null;
      const hint = document.getElementById('gesture-hint');
      if (hint) hint.classList.add('fade-out');
    });

    this._interactiveMeshes = [];
    this._onInteract = null;
    this._onHover = null;
    this._activeHoldPayload = null;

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

    // Stage 4: Pre-index all interactive 3D controls once (zero per-frame traversal)
    this._collectInteractiveMeshes();
    this._setupTouchGestures();

    this.setCameraPreset('machine', this.elev.bottomFloorY, false);
    window.addEventListener('resize', () => this._onResize());
  }

  _createRenderer() {
    const attempts = [
      { antialias: true, powerPreference: 'high-performance' },
      { antialias: false, powerPreference: 'default' },
      { antialias: false },
    ];
    let lastErr = null;
    for (const opts of attempts) {
      try {
        return new THREE.WebGLRenderer(opts);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('WebGLRenderer could not be initialized');
  }

  _setupLights() {
    this.scene.add(new THREE.AmbientLight(0xdbe8f5, 0.45));
    const dir = new THREE.DirectionalLight(0xffffff, 1.1);
    dir.position.set(14, 52, 22);
    dir.target.position.set(0, this.elev.travel * 0.5, 0);
    dir.shadow.mapSize.width = 2048;
    dir.shadow.mapSize.height = 2048;
    dir.shadow.camera.near = 2;
    dir.shadow.camera.far = 110;
    dir.shadow.camera.left = -16;
    dir.shadow.camera.right = 16;
    dir.shadow.camera.top = 34;
    dir.shadow.camera.bottom = -34;
    dir.shadow.bias = -0.0005;
    this.scene.add(dir);
    this.scene.add(dir.target);

    const fill = new THREE.DirectionalLight(0x9ec5e8, 0.42);
    fill.position.set(-12, 30, -16);
    this.scene.add(fill);

    const pitLight = new THREE.PointLight(0xffe7c2, 12.0, 10);
    pitLight.position.set(0.8, 1.9, 0.6);
    this.scene.add(pitLight);

    const lobbyLight = new THREE.PointLight(0xfff1d6, 14.0, 9);
    lobbyLight.position.set(0.4, this.elev.bottomFloorY + 2.75, 2.5);
    this.scene.add(lobbyLight);

    const mrLight = new THREE.PointLight(0xf1f5f9, 18.0, 14);
    mrLight.name = 'MachineRoomOverheadLight';
    mrLight.position.set(0, this.elev.machineRoomFloorY + 3.2, 0.4);
    this.scene.add(mrLight);
    this._keyDirLight = dir;
  }

  _applyPixelRatio() {
    const nativeDpr = window.devicePixelRatio || 1;
    const isMobile = window.innerWidth <= 900;
    let target = Math.min(nativeDpr, isMobile ? 1.5 : 1.75);
    if (this.dprMode === 'high') target = Math.min(nativeDpr, 2.0);
    if (this.dprMode === 'eco') target = 1.0;
    this.renderer.setPixelRatio(target);
  }

  _applyShadowFlags(enabled) {
    const roots = [this.machineRoom?.root, this.hoistway?.root, this.carLanding?.root];
    for (const root of roots) {
      if (!root) continue;
      root.traverse((obj) => {
        if (!obj.isMesh) return;
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const isTransparent = Boolean(mat && mat.transparent);
        obj.castShadow = enabled && !isTransparent;
        obj.receiveShadow = enabled;
      });
    }
  }

  setQualityMode(mode) {
    this.dprMode = mode;
    this._applyPixelRatio();
    if (this.renderer && this.renderer.shadowMap) {
      const enableShadows = mode === 'high';
      this.renderer.shadowMap.enabled = enableShadows;
      if (this._keyDirLight) {
        this._keyDirLight.castShadow = enableShadows;
        if (this._keyDirLight.shadow?.camera?.updateProjectionMatrix) {
          this._keyDirLight.shadow.camera.updateProjectionMatrix();
        }
      }
      this._applyShadowFlags(enableShadows);
    }
  }

  setShaftMode(mode) {
    this.hoistway.setShaftMode(mode);
  }

  setFasciaVisible(visible) {
    if (this.hoistway && typeof this.hoistway.setFasciaVisible === 'function') {
      this.hoistway.setFasciaVisible(Boolean(visible));
    }
  }

  _computePresetPose(mode, carY) {
    const mrY = this.elev.machineRoomFloorY;
    const pos = new THREE.Vector3();
    const target = new THREE.Vector3();

    if (mode === 'cutaway') {
      pos.set(22, this.elev.travel * 0.62, 28);
      target.set(0, this.elev.travel * 0.55, 0);
    } else if (mode === 'follow') {
      pos.set(4.8, carY + 2.3, 6.2);
      target.set(0, carY + 1.4, 0);
    } else if (mode === 'machine') {
      pos.set(2.9, mrY + 2.35, 3.55);
      target.set(0, mrY + 0.88, -0.15);
    } else if (mode === 'brakeComm') {
      pos.set(0.65, mrY + 1.38, 1.55);
      target.set(0.22, mrY + 0.94, -0.2);
    } else if (mode === 'controller') {
      pos.set(-0.35, mrY + 1.55, 0.95);
      target.set(1.55, mrY + 1.18, -0.12);
    } else if (mode === 'cartop') {
      pos.set(2.45, carY + 3.25, 2.05);
      target.set(0, carY + 2.55, 0.35);
    } else if (mode === 'pit') {
      pos.set(2.6, 1.65, 2.9);
      target.set(-0.1, 0.85, -0.45);
    } else if (mode === 'landing') {
      pos.set(0.65, this.elev.bottomFloorY + 1.65, 3.65);
      target.set(0.1, this.elev.bottomFloorY + 1.55, 1.0);
    } else {
      pos.set(2.9, mrY + 2.35, 3.55);
      target.set(0, mrY + 0.88, -0.15);
    }
    return { pos, target };
  }

  setCameraPreset(mode, carY = this.elev.bottomFloorY, animate = true) {
    this.cameraMode = mode;
    if (mode === 'follow' || mode === 'cartop') {
      this._lastFollowCarY = carY;
    }
    const { pos, target } = this._computePresetPose(mode, carY);

    if (!animate) {
      this._tween = null;
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
      return;
    }

    this._tween = {
      startPos: this.camera.position.clone(),
      endPos: pos,
      startTarget: this.controls.target.clone(),
      endTarget: target,
      elapsed: 0,
      duration: 0.75,
    };
  }

  async exportGlb(scope = 'machine') {
    if (scope === 'machine') {
      return exportObjectToGlb(this.machineRoom.root, 'otis-72-machine-room.glb');
    }
    return exportObjectToGlb([this.machineRoom.root, this.hoistway.root, this.carLanding.root], 'otis-72-complete-system.glb');
  }

  getPerformanceStats() {
    const info = this.renderer.info.render;
    return {
      fps: this._fps,
      drawCalls: info.calls,
      triangles: info.triangles,
      dpr: this.renderer.getPixelRatio(),
    };
  }

  /**
   * Expose active camera world position & forward vector for F-10 Spatial Audio.
   * Reuses internal scratch objects to avoid per-frame GC allocations.
   */
  getAudioListener() {
    if (!this._audioFwd) {
      this._audioFwd = new THREE.Vector3(0, 0, -1);
      this._audioListener = {
        position: { x: 0, y: 0, z: 0 },
        forward: { x: 0, y: 0, z: -1 },
        cameraMode: this.cameraMode,
      };
    }
    this.camera.getWorldDirection(this._audioFwd);
    const p = this.camera.position;
    this._audioListener.position.x = p.x;
    this._audioListener.position.y = p.y;
    this._audioListener.position.z = p.z;
    this._audioListener.forward.x = this._audioFwd.x;
    this._audioListener.forward.y = this._audioFwd.y;
    this._audioListener.forward.z = this._audioFwd.z;
    this._audioListener.cameraMode = this.cameraMode;
    return this._audioListener;
  }

  /**
   * Apply headless simulation snapshot to all 3D transforms.
   */
  syncFromSnapshot(snap) {
    const now = performance.now();
    const frameDt = Math.min(0.1, Math.max(0.001, (now - this._lastRenderTs) / 1000));
    this._lastRenderTs = now;

    this._fpsFrames += 1;
    if (now - this._fpsLastSample >= 500) {
      this._fps = Math.round((this._fpsFrames * 1000) / (now - this._fpsLastSample));
      this._fpsFrames = 0;
      this._fpsLastSample = now;
    }

    const m = snap.mechanics;

    this.machineRoom.update(snap);
    this.hoistway.update(snap);
    this.carLanding.update(snap);

    if (this._tween) {
      if (this.cameraMode === 'follow' || this.cameraMode === 'cartop') {
        const deltaY = m.carY - this._lastFollowCarY;
        this._tween.endPos.y += deltaY;
        this._tween.endTarget.y += deltaY;
        this._lastFollowCarY = m.carY;
      }
      this._tween.elapsed += frameDt;
      const t = Math.min(1, this._tween.elapsed / this._tween.duration);
      // Smooth cubic ease-in-out
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.camera.position.lerpVectors(this._tween.startPos, this._tween.endPos, ease);
      this.controls.target.lerpVectors(this._tween.startTarget, this._tween.endTarget, ease);
      if (t >= 1) {
        this._tween = null;
        this._lastFollowCarY = m.carY;
      }
    } else if (this.cameraMode === 'follow' || this.cameraMode === 'cartop') {
      const deltaY = m.carY - this._lastFollowCarY;
      this.camera.position.y += deltaY;
      this.controls.target.y += deltaY;
      this._lastFollowCarY = m.carY;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  _collectInteractiveMeshes() {
    this._interactiveMeshes.length = 0;
    const roots = [this.machineRoom.root, this.hoistway.root, this.carLanding.root];
    for (const root of roots) {
      root.traverse((obj) => {
        if (!obj.isMesh) return;
        // A-13: Inherit interactiveType from ancestor THREE.Group when not directly on child mesh
        let carrier = obj;
        while (carrier && !(carrier.userData && carrier.userData.interactiveType)) {
          carrier = carrier.parent;
        }
        if (carrier && carrier.userData && carrier.userData.interactiveType) {
          if (!obj.userData || !obj.userData.interactiveType) {
            obj.userData = { ...(obj.userData || {}), ...carrier.userData };
          }
          this._interactiveMeshes.push(obj);
        }
      });
    }
  }

  /**
   * Register Stage 4 3D raycast interaction & hover callbacks.
   * Keeps src/scene/ strictly decoupled from src/sim/.
   */
  setInteractionCallbacks({ onInteract = null, onHover = null } = {}) {
    this._onInteract = onInteract;
    this._onHover = onHover;
  }

  _isObjectWorldVisible(obj) {
    let cur = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  _isOpaqueBlocker(obj) {
    if (!obj || !obj.isMesh || !this._isObjectWorldVisible(obj)) return false;
    const mat = obj.material;
    if (Array.isArray(mat)) {
      return mat.some((m) => m && (!m.transparent || m.opacity >= 0.85));
    }
    return Boolean(mat && (!mat.transparent || mat.opacity >= 0.85));
  }

  _setupTouchGestures() {
    const dom = this.renderer.domElement;
    // Prevent iOS Safari native page pinch-zoom from hijacking 3D OrbitControls pinch
    const blockSafariGesture = (e) => e.preventDefault();
    dom.addEventListener('gesturestart', blockSafariGesture, { passive: false });
    dom.addEventListener('gesturechange', blockSafariGesture, { passive: false });
    dom.addEventListener('gestureend', blockSafariGesture, { passive: false });

    // Reusable Raycaster & NDC vector (zero per-event heap allocations)
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const sceneRoots = [this.machineRoom.root, this.hoistway.root, this.carLanding.root];
    let downX = 0;
    let downY = 0;
    let downTime = 0;
    let lastTapTime = 0;
    let lastTapX = 0;
    let lastTapY = 0;
    let activePointers = 0;
    let hadMultiTouch = false;
    let hoveredPayload = null;

    const pickInteractiveAt = (clientX, clientY) => {
      if (this._interactiveMeshes.length === 0) return null;
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, this.camera);

      // Fast pre-check against cached interactive meshes
      const hits = raycaster.intersectObjects(this._interactiveMeshes, false);
      let candidate = null;
      for (let i = 0; i < hits.length; i += 1) {
        const obj = hits[i].object;
        if (this._isObjectWorldVisible(obj) && obj.userData && obj.userData.interactiveType) {
          candidate = hits[i];
          break;
        }
      }
      if (!candidate) return null;

      // Occlusion check: ensure no opaque solid wall/door stands in front of the control
      const allHits = raycaster.intersectObjects(sceneRoots, true);
      const maxAllowedDist = candidate.distance - 0.025;
      for (let i = 0; i < allHits.length; i += 1) {
        const h = allHits[i];
        if (h.distance >= maxAllowedDist) break;
        if (h.object === candidate.object) break;
        if (this._isOpaqueBlocker(h.object)) {
          return null;
        }
      }
      return candidate.object.userData;
    };

    const focusAtClientPoint = (clientX, clientY) => {
      const rect = dom.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, this.camera);
      const hits = raycaster.intersectObjects(sceneRoots, true);
      if (hits.length > 0) {
        const hitPt = hits[0].point.clone();
        const viewDir = this.camera.position.clone().sub(this.controls.target).normalize();
        const curDist = this.camera.position.distanceTo(this.controls.target);
        const nextDist = Math.max(1.15, Math.min(7.5, curDist * 0.58));
        const endPos = hitPt.clone().addScaledVector(viewDir, nextDist);
        this._tween = {
          startPos: this.camera.position.clone(),
          endPos,
          startTarget: this.controls.target.clone(),
          endTarget: hitPt,
          elapsed: 0,
          duration: 0.55,
        };
      } else {
        this.setCameraPreset(this.cameraMode, this._lastFollowCarY, true);
      }
    };

    const releaseActiveHold = (phase) => {
      if (!this._activeHoldPayload) return;
      const payload = this._activeHoldPayload;
      this._activeHoldPayload = null;
      this.controls.enabled = true;
      if (this._onInteract) this._onInteract(payload, phase);
    };

    // Capture-phase pointerdown intercepts momentary hold buttons BEFORE OrbitControls starts a drag
    dom.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      activePointers += 1;
      if (activePointers > 1) {
        hadMultiTouch = true;
        if (this._activeHoldPayload) releaseActiveHold('cancel');
        return;
      }
      hadMultiTouch = false;
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();

      const hit = pickInteractiveAt(e.clientX, e.clientY);
      if (hit && (hit.interactiveType === 'insUp' || hit.interactiveType === 'insDown')) {
        e.stopImmediatePropagation();
        e.preventDefault();
        this._activeHoldPayload = hit;
        this.controls.enabled = false;
        if (this._onInteract) this._onInteract(hit, 'down');
      }
    }, { capture: true });

    dom.addEventListener('pointerup', (e) => {
      const wasSingle = activePointers === 1 && !hadMultiTouch;
      activePointers = Math.max(0, activePointers - 1);
      if (activePointers === 0) hadMultiTouch = false;

      if (this._activeHoldPayload) {
        releaseActiveHold('up');
        lastTapTime = 0;
        return;
      }

      if (!wasSingle) return;
      const moveDist = Math.hypot(e.clientX - downX, e.clientY - downY);
      const elapsed = performance.now() - downTime;
      const tapThreshold = e.pointerType === 'touch' ? 14 : 9;

      if (moveDist <= tapThreshold && elapsed < 450) {
        const hit = pickInteractiveAt(e.clientX, e.clientY);
        if (hit) {
          lastTapTime = 0;
          if (this._onInteract) this._onInteract(hit, 'click');
          return;
        }
      }

      // Double-tap on touch (non-interactive area) -> smooth raycast focus
      if (e.pointerType !== 'touch' || moveDist > 16) return;
      const now = performance.now();
      if (now - lastTapTime < 320 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 32) {
        lastTapTime = 0;
        focusAtClientPoint(e.clientX, e.clientY);
      } else {
        lastTapTime = now;
        lastTapX = e.clientX;
        lastTapY = e.clientY;
      }
    });

    // Global release safety net so momentary INS jog never sticks if released outside canvas
    window.addEventListener('pointerup', () => {
      if (this._activeHoldPayload) {
        activePointers = 0;
        hadMultiTouch = false;
        releaseActiveHold('up');
      }
    });

    dom.addEventListener('pointercancel', () => {
      activePointers = Math.max(0, activePointers - 1);
      if (activePointers === 0) hadMultiTouch = false;
      releaseActiveHold('cancel');
    });

    dom.addEventListener('pointerleave', () => {
      if (hoveredPayload !== null) {
        hoveredPayload = null;
        dom.style.cursor = '';
        if (this._onHover) this._onHover(null, 0, 0);
      }
    });

    dom.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || e.buttons !== 0) return;
      const hit = pickInteractiveAt(e.clientX, e.clientY);
      if (hit) {
        dom.style.cursor = 'pointer';
        hoveredPayload = hit;
        if (this._onHover) this._onHover(hit, e.clientX, e.clientY);
      } else if (hoveredPayload !== null) {
        dom.style.cursor = '';
        hoveredPayload = null;
        if (this._onHover) this._onHover(null, 0, 0);
      }
    });

    dom.addEventListener('dblclick', (e) => {
      if (pickInteractiveAt(e.clientX, e.clientY)) return;
      focusAtClientPoint(e.clientX, e.clientY);
    });
  }
  _onResize() {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth || 1280);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight || 720);
    const aspect = w / h;
    this.camera.fov = aspect < 1 ? 58 : 45;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this._applyPixelRatio();
    this.renderer.setSize(w, h);
  }
}
