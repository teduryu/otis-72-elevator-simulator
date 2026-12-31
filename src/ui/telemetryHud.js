import { BUILDING_SPEC } from '../specs/index.js';
import { LB_TO_KG } from '../specs/units.js';

const RELAY_LABELS = [
  ['MG', 'MG'],
  ['UP', 'UP'],
  ['DOWN', 'DN'],
  ['BK', 'BK'],
  ['HS', 'HS'],
  ['ACCEL_1', '1A'],
  ['ACCEL_2', '2A'],
  ['ACCEL_3', '3A'],
  ['ACCEL_4', '4A'],
  ['SUICIDE', 'SUI'],
  ['Y', 'Y'],
  ['DELTA', 'Δ'],
  ['DO', 'DO'],
  ['DC', 'DC'],
  ['LU', 'LU'],
  ['LD', 'LD'],
  ['SF', 'SF'],
  ['DL', 'DL'],
  ['OL', 'OL'],
];

const CAM_HOTKEYS = ['machine', 'brakeComm', 'controller', 'cutaway', 'follow', 'cartop', 'pit', 'landing'];
const QUALITY_MODES = [
  ['auto', 'Quality: Auto DPR'],
  ['high', 'Quality: High (2× DPR)'],
  ['eco', 'Quality: Eco (1× DPR)'],
];

/**
 * Interactive Otis 2040/TD74 COP, Phase 5 Safety Sandbox & Audio,
 * and Phase 6 Guided Tour, glTF Export, Spec Ledger & Performance HUD.
 */
export class TelemetryHud {
  constructor(sim, sceneView, audioEngine = null, tour = null, specModal = null) {
    this.sim = sim;
    this.sceneView = sceneView;
    this.audio = audioEngine;
    this.tour = tour;
    this.specModal = specModal;
    this.floorButtons = new Map();
    this.relayEls = new Map();
    this.shaftMode = 'cutaway';
    this.qualityIdx = 0;
    this.hudHidden = false;
    this.activeMobileSheet = null;
    this.camCycleIdx = 0;
    this._lastPerfUi = 0;

    this._buildCopButtons();
    this._buildRelayStrip();
    this._bindControls();
  }

  _buildCopButtons() {
    const grid = document.getElementById('cop-grid');
    const floors = BUILDING_SPEC.floors.value;
    for (let f = floors; f >= 1; f -= 1) {
      const btn = document.createElement('button');
      btn.className = 'touch-btn';
      btn.textContent = `${f}F`;
      btn.addEventListener('click', () => this.sim.pressCarCall(f));
      grid.appendChild(btn);
      this.floorButtons.set(f, btn);
    }
  }

  _buildRelayStrip() {
    const strip = document.getElementById('relay-strip');
    for (const [key, label] of RELAY_LABELS) {
      const el = document.createElement('div');
      el.className = `relay-led${key === 'SUICIDE' ? ' suicide' : ''}`;
      el.textContent = label;
      strip.appendChild(el);
      this.relayEls.set(key, el);
    }
  }

  highlightCameraButton(camKey) {
    const camBtns = document.querySelectorAll('.cam-btn');
    camBtns.forEach((b) => b.classList.toggle('active', b.dataset.cam === camKey));
    const idx = CAM_HOTKEYS.indexOf(camKey);
    if (idx >= 0) this.camCycleIdx = idx;
  }

  _setMobileSheet(which) {
    this.activeMobileSheet = this.activeMobileSheet === which ? null : which;
    const left = document.getElementById('hud-left');
    const right = document.getElementById('hud-right');
    const btnCtrl = document.getElementById('btn-mob-controls');
    const btnTel = document.getElementById('btn-mob-telemetry');
    if (left) left.classList.toggle('sheet-open', this.activeMobileSheet === 'left');
    if (right) right.classList.toggle('sheet-open', this.activeMobileSheet === 'right');
    if (btnCtrl) btnCtrl.classList.toggle('active', this.activeMobileSheet === 'left');
    if (btnTel) btnTel.classList.toggle('active', this.activeMobileSheet === 'right');
  }

  _closeMobileSheets() {
    if (this.activeMobileSheet) this._setMobileSheet(this.activeMobileSheet);
  }

  _selectCamera(camKey) {
    this.highlightCameraButton(camKey);
    this.sceneView.setCameraPreset(camKey, this.sim.getSnapshot().mechanics.carY, true);
  }

  _syncLoadUi(kg) {
    const slider = document.getElementById('load-slider');
    const label = document.getElementById('load-label');
    if (slider) slider.value = String(kg);
    if (label) {
      const lb = Math.round(kg / LB_TO_KG);
      label.textContent = `${kg} kg (${lb.toLocaleString()} lb)`;
    }
  }

  _setHudHidden(hidden) {
    this.hudHidden = Boolean(hidden);
    const left = document.getElementById('hud-left');
    const right = document.getElementById('hud-right');
    const showBtn = document.getElementById('btn-show-hud');
    if (left) left.classList.toggle('hidden', this.hudHidden);
    if (right) right.classList.toggle('hidden', this.hudHidden);
    if (showBtn) showBtn.classList.toggle('hidden', !this.hudHidden);
  }

  updateTourBanner(stop, active) {
    const banner = document.getElementById('tour-banner');
    const titleEl = document.getElementById('tour-title');
    const detailEl = document.getElementById('tour-detail');
    const toggleBtn = document.getElementById('btn-tour-toggle');

    if (toggleBtn) {
      toggleBtn.textContent = active ? '⏸ Stop' : '▶ Tour';
      toggleBtn.classList.toggle('active', active);
    }
    const mobTourBtn = document.getElementById('btn-mob-tour');
    if (mobTourBtn) {
      mobTourBtn.textContent = active ? '⏸ Stop' : '▶ Tour';
      mobTourBtn.classList.toggle('active', active);
    }
    if (!banner) return;
    if (!active || !stop) {
      banner.classList.add('hidden');
      return;
    }
    if (titleEl) titleEl.textContent = stop.title;
    if (detailEl) detailEl.textContent = stop.detail;
    banner.classList.remove('hidden');
  }

  _bindControls() {
    document.getElementById('btn-door-open').addEventListener('click', () => this.sim.requestDoorOpen());
    document.getElementById('btn-door-close').addEventListener('click', () => this.sim.requestDoorClose());

    const hall1fBtn = document.getElementById('btn-hall-1f');
    if (hall1fBtn) {
      hall1fBtn.addEventListener('click', () => this.sim.pressHallCall(1, 1));
    }

    const estopBtn = document.getElementById('btn-estop');
    estopBtn.addEventListener('click', () => {
      const next = !this.sim.getSnapshot().controller.eStop;
      this.sim.setEmergencyStop(next);
      estopBtn.classList.toggle('active', next);
    });

    // --- Phase 5 Audio & Safety Test Sandbox Controls ---
    const audioBtn = document.getElementById('btn-audio');
    if (audioBtn && this.audio) {
      audioBtn.addEventListener('click', () => {
        const on = this.audio.toggle();
        audioBtn.textContent = on ? '🔊 Audio: ON (Physical-Sync)' : '🔊 Audio: OFF (Click to Enable)';
        audioBtn.classList.toggle('active', on);
        const mb = document.getElementById('btn-mob-audio');
        if (mb) mb.classList.toggle('active', on);
      });
    }

    const overspeedBtn = document.getElementById('btn-test-overspeed');
    if (overspeedBtn) {
      overspeedBtn.addEventListener('click', () => {
        if (this.tour && this.tour.active) this.tour.stop();
        this.sim.startOverspeedTest();
        this._syncLoadUi(1588);
        this._selectCamera('follow');
        this._closeMobileSheets();
      });
    }

    const bufferBtn = document.getElementById('btn-test-buffer');
    if (bufferBtn) {
      bufferBtn.addEventListener('click', () => {
        if (this.tour && this.tour.active) this.tour.stop();
        this.sim.startBufferTest();
        this._syncLoadUi(1588);
        this._selectCamera('pit');
        this._closeMobileSheets();
      });
    }

    const insModeBtn = document.getElementById('btn-ins-mode');
    const insUpBtn = document.getElementById('btn-ins-up');
    const insDownBtn = document.getElementById('btn-ins-down');

    if (insModeBtn) {
      insModeBtn.addEventListener('click', () => {
        if (this.tour && this.tour.active) this.tour.stop();
        const isIns = this.sim.getSnapshot().safety.testMode === 'INSPECTION';
        this.sim.setInspectionMode(!isIns);
        if (!isIns) {
          this._selectCamera('cartop');
        }
      });
    }

    const bindHold = (btn, dir) => {
      if (!btn) return;
      const start = (e) => {
        e.preventDefault();
        this.sim.setInspectionCommand(dir);
      };
      const stop = () => this.sim.setInspectionCommand(0);
      btn.addEventListener('pointerdown', start);
      btn.addEventListener('pointerup', stop);
      btn.addEventListener('pointerleave', stop);
      btn.addEventListener('pointercancel', stop);
    };
    bindHold(insUpBtn, 1);
    bindHold(insDownBtn, -1);

    const resetBtn = document.getElementById('btn-safety-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        this.sim.resetSafety();
        estopBtn.classList.remove('active');
      });
    }

    // --- Camera Presets & Phase 6 Guided Tour ---
    const camBtns = document.querySelectorAll('.cam-btn');
    camBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.tour && this.tour.active) this.tour.stop();
        this._selectCamera(btn.dataset.cam);
      });
    });

    const bindTourBtn = (id, fn) => {
      const el = document.getElementById(id);
      if (el && this.tour) el.addEventListener('click', fn);
    };
    bindTourBtn('btn-tour-toggle', () => {
      const started = this.tour.toggle();
      // Trigger a lively demo trip to 10F if idle at 1F when tour begins
      if (started && this.sim.getSnapshot().controller.phase === 'IDLE') {
        this.sim.pressCarCall(10);
      }
    });
    bindTourBtn('btn-tour-prev', () => {
      if (!this.tour.active) this.tour.start();
      else this.tour.prev();
    });
    bindTourBtn('btn-tour-next', () => {
      if (!this.tour.active) this.tour.start();
      else this.tour.next();
    });
    bindTourBtn('btn-tour-prev-bar', () => this.tour.prev());
    bindTourBtn('btn-tour-next-bar', () => this.tour.next());
    bindTourBtn('btn-tour-stop-bar', () => this.tour.stop());

    const shaftBtn = document.getElementById('btn-shaft-mode');
    if (shaftBtn) {
      shaftBtn.addEventListener('click', () => {
        this.shaftMode = this.shaftMode === 'cutaway' ? 'wireframe' : 'cutaway';
        this.sceneView.setShaftMode(this.shaftMode);
        shaftBtn.textContent =
          this.shaftMode === 'cutaway' ? 'Shaft Walls: Cutaway (On)' : 'Shaft Walls: Wireframe Only';
      });
    }

    // --- Phase 6 glTF 2.0 (.glb) Export & Spec Ledger Modal ---
    const bindExport = (id, scope, defaultLabel) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        btn.textContent = 'Exporting...';
        try {
          await this.sceneView.exportGlb(scope);
        } finally {
          btn.disabled = false;
          btn.textContent = defaultLabel;
        }
      });
    };
    bindExport('btn-export-machine', 'machine', 'Export #72 .GLB');
    bindExport('btn-export-full', 'all', 'Export Full .GLB');

    const specBtn = document.getElementById('btn-spec-ledger');
    if (specBtn && this.specModal) {
      specBtn.addEventListener('click', () => this.specModal.open());
    }

    // --- Phase 6 Quality Toggle & HUD Hide/Show + Keyboard Shortcuts ---
    const qualityBtn = document.getElementById('btn-quality');
    if (qualityBtn) {
      qualityBtn.addEventListener('click', () => {
        this.qualityIdx = (this.qualityIdx + 1) % QUALITY_MODES.length;
        const [mode, text] = QUALITY_MODES[this.qualityIdx];
        this.sceneView.setQualityMode(mode);
        qualityBtn.textContent = text;
      });
    }

    const hideBtn = document.getElementById('btn-hide-hud');
    const showBtn = document.getElementById('btn-show-hud');
    if (hideBtn) hideBtn.addEventListener('click', () => this._setHudHidden(true));
    if (showBtn) showBtn.addEventListener('click', () => this._setHudHidden(false));

    window.addEventListener('keydown', (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.key === 'h' || e.key === 'H') {
        this._setHudHidden(!this.hudHidden);
      } else if (e.key === 'Escape' && this.specModal) {
        this.specModal.close();
      } else if (e.key === ' ' && this.tour && (!e.target || e.target.tagName !== 'BUTTON')) {
        e.preventDefault();
        this.tour.toggle();
      } else if (e.key >= '1' && e.key <= '8') {
        const cam = CAM_HOTKEYS[Number(e.key) - 1];
        if (cam) {
          if (this.tour && this.tour.active) this.tour.stop();
          this._selectCamera(cam);
        }
      }
    });

    const slider = document.getElementById('load-slider');
    const updateLoad = () => {
      const kg = Number(slider.value);
      this.sim.setPassengerLoad(kg);
      this._syncLoadUi(kg);
    };
    slider.addEventListener('input', updateLoad);
    updateLoad();

    // --- Mobile Bottom Nav & Top Bar Bindings (registered once) ---
    const mobCtrlBtn = document.getElementById('btn-mob-controls');
    const mobTelBtn = document.getElementById('btn-mob-telemetry');
    const mobCamBtn = document.getElementById('btn-mob-cam');
    const mobAudioBtn = document.getElementById('btn-mob-audio');
    const mobTourBtn = document.getElementById('btn-mob-tour');
    const closeLeftBtn = document.getElementById('btn-close-left');
    const closeRightBtn = document.getElementById('btn-close-right');

    if (mobCtrlBtn) mobCtrlBtn.addEventListener('click', () => this._setMobileSheet('left'));
    if (mobTelBtn) mobTelBtn.addEventListener('click', () => this._setMobileSheet('right'));
    if (closeLeftBtn) closeLeftBtn.addEventListener('click', () => this._closeMobileSheets());
    if (closeRightBtn) closeRightBtn.addEventListener('click', () => this._closeMobileSheets());
    if (mobCamBtn) {
      mobCamBtn.addEventListener('click', () => {
        if (this.tour && this.tour.active) this.tour.stop();
        this.camCycleIdx = (this.camCycleIdx + 1) % CAM_HOTKEYS.length;
        this._selectCamera(CAM_HOTKEYS[this.camCycleIdx]);
      });
    }
    if (mobAudioBtn && this.audio) {
      mobAudioBtn.addEventListener('click', () => {
        const on = this.audio.toggle();
        mobAudioBtn.classList.toggle('active', on);
        if (audioBtn) {
          audioBtn.textContent = on ? '🔊 Audio: ON (Physical-Sync)' : '🔊 Audio: OFF (Click to Enable)';
          audioBtn.classList.toggle('active', on);
        }
      });
    }
    if (mobTourBtn && this.tour) {
      mobTourBtn.addEventListener('click', () => {
        const started = this.tour.toggle();
        if (started) {
          this._closeMobileSheets();
          if (this.sim.getSnapshot().controller.phase === 'IDLE') this.sim.pressCarCall(10);
        }
      });
    }
  }

  update(snap) {
    const { mechanics: m, drive: drv, selector: sel, controller: ctrl, door: d, safety: saf } = snap;

    for (const [floor, btn] of this.floorButtons.entries()) {
      btn.classList.toggle('lit', ctrl.carCalls.includes(floor));
    }

    for (const [key, el] of this.relayEls.entries()) {
      el.classList.toggle('on', Boolean(ctrl.relays[key]));
    }

    const floorText = `${sel.currentFloor}F • ${ctrl.phase}`;
    document.getElementById('t-floor').textContent = floorText;
    const mFloor = document.getElementById('m-floor');
    const mSpeed = document.getElementById('m-speed');
    if (mFloor) mFloor.textContent = floorText;
    if (mSpeed) mSpeed.textContent = `${Math.abs(m.carSpeedFpm).toFixed(0)} fpm`;
    document.getElementById('t-speed').textContent = `${m.carSpeedFpm.toFixed(1)} fpm (${m.carV.toFixed(2)} m/s)`;
    document.getElementById('t-rpm').textContent = `${m.driveRpm.toFixed(1)} RPM`;
    document.getElementById('t-sec-rpm').textContent = `${m.secondaryRpm.toFixed(1)} RPM`;
    document.getElementById('t-roller-rpm').textContent = `${m.rollerGuideRpm.toFixed(1)} RPM`;
    const bStage = m.brakeStage || (m.brakeOpenRatio > 0.5 ? 'HOLDING' : 'SET');
    const bAmp = (m.brakeCoilCurrentA ?? 0).toFixed(1);
    document.getElementById('t-brake').textContent = bStage === 'SET' ? 'SET (0.0 A)' : `${bStage} (${bAmp} A)`;

    document.getElementById('t-mg').textContent = `${drv.mgState} (${drv.mgRpm.toFixed(0)} RPM)`;
    document.getElementById('t-volts').textContent = `${drv.generatorVoltageV.toFixed(1)} V`;
    document.getElementById('t-amps').textContent = `${drv.armatureCurrentA.toFixed(1)} A`;
    document.getElementById('t-field').textContent = `${drv.shuntFieldA.toFixed(2)} A`;

    const modeEl = document.getElementById('t-mode');
    if (drv.isRegenerating) {
      modeEl.textContent = 'REGEN BRAKING';
      modeEl.className = 'badge-regen';
    } else if (drv.suicideActive) {
      modeEl.textContent = `SUICIDE (${drv.generatorVoltageV.toFixed(2)} V)`;
      modeEl.className = 'badge-warn';
    } else {
      modeEl.textContent = 'MOTORING (UMV)';
      modeEl.className = '';
    }

    const crankDeg = ((d.crankAngleRad * 180) / Math.PI).toFixed(0);
    document.getElementById('t-door').textContent = `${d.state} (${crankDeg}°)`;
    document.getElementById('t-lock').textContent = d.interlockClosed ? 'LOCKED (SAFE)' : 'UNLOCKED';

    const estopBtn = document.getElementById('btn-estop');
    if (estopBtn) estopBtn.classList.toggle('active', Boolean(ctrl.eStop));

    if (saf) {
      const isIns = saf.testMode === 'INSPECTION';
      const insModeBtn = document.getElementById('btn-ins-mode');
      const insUpBtn = document.getElementById('btn-ins-up');
      const insDownBtn = document.getElementById('btn-ins-down');
      if (insModeBtn) insModeBtn.classList.toggle('active', isIns);
      if (insUpBtn) insUpBtn.disabled = !isIns;
      if (insDownBtn) insDownBtn.disabled = !isIns;

      const govStatus = saf.pitStopOpen
        ? 'PIT STOP'
        : saf.l7sTripped
          ? 'L7S LIMIT'
          : saf.govMechanicalTripped
            ? 'MECH TRIP'
            : saf.govElectricalTripped
              ? 'ELEC TRIP'
              : 'OK';
      const safEl = document.getElementById('t-safety-mode');
      if (safEl) {
        safEl.textContent = `${saf.testMode} • ${govStatus}`;
        safEl.className = saf.safetyStringOpen ? 'badge-warn' : '';
      }

      const fgcEl = document.getElementById('t-fgc');
      if (fgcEl) {
        fgcEl.textContent = saf.fgcEngaged
          ? `CLAMPED (${saf.fgcStopDistanceIn.toFixed(1)} in)`
          : 'CLEAR (0.0 in)';
        fgcEl.className = saf.fgcEngaged ? 'badge-warn' : '';
      }

      const bufEl = document.getElementById('t-buffer');
      if (bufEl) {
        const sw = saf.bufferSwitchTripped ? ' • SW TRIP' : '';
        bufEl.textContent = `${saf.bufferCompressionIn.toFixed(1)} in / 17.0 in${sw}`;
        bufEl.className = saf.bufferSwitchTripped ? 'badge-warn' : '';
      }
    }

    // Update 60 fps Performance telemetry at 2 Hz
    const now = performance.now();
    if (now - this._lastPerfUi >= 500 && this.sceneView.getPerformanceStats) {
      this._lastPerfUi = now;
      const perf = this.sceneView.getPerformanceStats();
      const perfEl = document.getElementById('t-perf');
      const trisEl = document.getElementById('t-tris');
      if (perfEl) perfEl.textContent = `${perf.fps} fps • ${perf.drawCalls} calls`;
      if (trisEl) trisEl.textContent = `${perf.triangles.toLocaleString()} tris (${perf.dpr.toFixed(1)}×)`;
    }
  }
}
