import { BUILDING_SPEC } from '../specs/index.js';
import { LB_TO_KG } from '../specs/units.js';

export const RELAY_LABELS = [
  ['MG', 'MG', 'MGセット主電源'],
  ['UP', 'UP', '上昇方向接触器'],
  ['DOWN', 'DN', '下降方向接触器'],
  ['BK', 'BK', '2段階電磁ブレーキ'],
  ['B1', 'B1', 'ブレーキ開放保持継電器'],
  ['HS', 'HS', '高速運転継電器'],
  ['ACCEL_1', '1A', '1段加速継電器'],
  ['ACCEL_2', '2A', '2段加速継電器'],
  ['ACCEL_3', '3A', '3段加速継電器'],
  ['ACCEL_4', '4A', '4段加速継電器'],
  ['SUICIDE', 'SUI', '残留電圧消去 (スイサイド)'],
  ['Y', 'Y', 'MGスター始動接触器'],
  ['DELTA', 'Δ', 'MGデルタ運転接触器'],
  ['DO', 'DO', '6970A 開扉継電器'],
  ['DC', 'DC', '6970A 閉扉継電器'],
  ['LU', 'LU', '着床微調整 (上昇)'],
  ['LD', 'LD', '着床微調整 (下降)'],
  ['GS', 'GS', 'かご扉ゲートスイッチ'],
  ['DL', 'DL', '6940A ドア施錠確認'],
  ['SF', 'SF', '安全回路継電器'],
  ['P', 'P', 'ポテンシャル保護継電器'],
  ['PR', 'PR', '逆相・欠相保護継電器'],
  ['TS', 'TS', '6850BJ テープ断線検知'],
  ['OL', 'OL', '過負荷保護継電器'],
];

export const PHASE_LABELS = {
  IDLE: '待機',
  WAIT_MG: 'MG起動待ち',
  MG_STARTING: 'MG起動中',
  CLOSE_DOOR: '閉扉待ち',
  ACCEL: '加速中',
  ACCELERATING: '加速中',
  CRUISE: '定速走行',
  CRUISING: '定速走行',
  DECEL: '減速中',
  DECELERATING: '減速中',
  LEVELING: '着床調整',
  STOPPED_DOOR: 'ドア開閉',
  SAFETY_TRIP: '安全遮断',
  INSPECTION: '点検運転',
  INS_IDLE: '点検待機',
  INS_UP: '点検上昇',
  INS_DOWN: '点検下降',
  OVERSPEED_TEST: '過速度試験',
  OVERSPEED_RUNAWAY: '過速度暴走',
  FGC_CLAMPED: '非常止め把持',
  BUFFER_TEST: '緩衝器試験',
  BUFFER_APPROACH: '緩衝器接近',
  BUFFER_STRUCK: '緩衝器衝突',
  CWT_BUFFER_TEST: 'CWT緩衝器試験',
  CWT_BUFFER_APPROACH: 'CWT緩衝器接近',
  CWT_BUFFER_STRUCK: 'CWT緩衝器衝突',
};

export const BRAKE_STAGE_LABELS = {
  SET: '制動',
  PICKING: '吸引中',
  HOLDING: '開放保持',
  SETTING: '制動移行',
};

export const DOOR_STATE_LABELS = {
  CLOSED: '全閉',
  UNLOCKING: '解錠中',
  OPENING: '開扉中',
  OPEN: '全開',
  CLOSING: '閉扉中',
  LOCKING: '施錠中',
};

export const MG_STATE_LABELS = {
  OFF: '停止',
  WYE_START: 'Y始動',
  DELTA_RUN: 'Δ運転',
  COASTING: '惰性減速',
};

export const TEST_MODE_LABELS = {
  NORMAL: '通常',
  INSPECTION: '点検',
  OVERSPEED_TEST: '過速度試験',
  BUFFER_TEST: '緩衝器試験',
  CWT_BUFFER_TEST: 'CWT緩衝器試験',
};

const CAM_HOTKEYS = ['machine', 'brakeComm', 'controller', 'cutaway', 'follow', 'cartop', 'pit', 'landing'];
const QUALITY_MODES = [
  ['auto', '描画品質: 自動 (Auto DPR)'],
  ['high', '描画品質: 高画質 (2× DPR)'],
  ['eco', '描画品質: 省電力 (1× DPR)'],
];

/**
 * Interactive Otis 2040/TD74 COP, Phase 5 Safety Sandbox & Audio,
 * and Phase 6 Guided Tour, glTF Export, Spec Ledger & Performance HUD (Japanese UI).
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
    this.fasciaVisible = false;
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
    for (const [key, label, tooltip] of RELAY_LABELS) {
      const el = document.createElement('div');
      el.className = `relay-led${key === 'SUICIDE' ? ' suicide' : ''}`;
      el.textContent = label;
      el.title = tooltip;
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

  _setLeftTab(tabKey) {
    const tabs = document.querySelectorAll('[data-left-tab]');
    const panes = document.querySelectorAll('[data-left-pane]');
    tabs.forEach((t) => {
      const active = t.dataset.leftTab === tabKey;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    panes.forEach((p) => {
      p.classList.toggle('active', p.dataset.leftPane === tabKey);
    });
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
    if (this.sceneView) this.sceneView.setCameraPreset(camKey, this.sim.getSnapshot().mechanics.carY, true);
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

  _syncAudioUi(on) {
    const audioBtn = document.getElementById('btn-audio');
    if (audioBtn) {
      audioBtn.textContent = on ? '🔊 音ON' : '🔇 音OFF';
      audioBtn.classList.toggle('active', on);
    }
    const mobAudioBtn = document.getElementById('btn-mob-audio');
    if (mobAudioBtn) mobAudioBtn.classList.toggle('active', on);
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
      toggleBtn.textContent = active ? '⏸ 停止' : '▶ 開始';
      toggleBtn.classList.toggle('active', active);
    }
    const mobTourBtn = document.getElementById('btn-mob-tour');
    if (mobTourBtn) {
      mobTourBtn.textContent = active ? '⏸ 停止' : '▶ ツアー';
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
    // Left panel segmented tabs
    document.querySelectorAll('[data-left-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => this._setLeftTab(tabBtn.dataset.leftTab));
    });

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
        this._syncAudioUi(on);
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

    const cwtBufferBtn = document.getElementById('btn-test-cwt-buffer');
    if (cwtBufferBtn) {
      cwtBufferBtn.addEventListener('click', () => {
        if (this.tour && this.tour.active) this.tour.stop();
        this.sim.startCwtBufferTest();
        this._syncLoadUi(0);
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

    const bindClick = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };
    bindClick('btn-mode-normal', () => this.sim.setServiceMode('NORMAL'));
    bindClick('btn-mode-indep', () => this.sim.setServiceMode('INDEPENDENT'));
    bindClick('btn-mode-fire1', () => this.sim.setServiceMode('FIRE_PHASE_1'));
    bindClick('btn-mode-fire2', () => this.sim.setServiceMode('FIRE_PHASE_2'));
    bindClick('btn-fault-suicide', () => this.sim.setSuicideCircuitOpen(!this.sim.suicideCircuitOpen));
    bindClick('btn-fault-1ls', () => this.sim.setLimits1LS2LSFault(!this.sim.safety.limits1LS2LSFault));
    bindClick('btn-fault-dropkey', () => this.sim.setLandingDoorLock(4, !this.sim.door.landingLocks[3]));
    bindClick('btn-fault-tape', () => this.sim.setSelectorTapeBroken(!this.sim.selector.tapeBroken));
    bindClick('btn-fault-ol', () => this.sim.triggerOverloadFault());
    bindClick('btn-fgc-recover', () => this.sim.startAuthenticFgcRecovery());
    bindClick('btn-gov-reset', () => this.sim.resetGovernorManual());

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
        if (this.sceneView) this.sceneView.setShaftMode(this.shaftMode);
        shaftBtn.textContent =
          this.shaftMode === 'cutaway' ? '昇降路壁: カット表示 (ON)' : '昇降路壁: ワイヤーフレームのみ';
      });
    }

    const fasciaBtn = document.getElementById('btn-fascia-mode');
    if (fasciaBtn) {
      fasciaBtn.addEventListener('click', () => {
        this.fasciaVisible = !this.fasciaVisible;
        if (this.sceneView && typeof this.sceneView.setFasciaVisible === 'function') {
          this.sceneView.setFasciaVisible(this.fasciaVisible);
        }
        fasciaBtn.textContent = this.fasciaVisible ? '乗場幕板 (ファシア): ON' : '乗場幕板 (ファシア): OFF';
        fasciaBtn.classList.toggle('active', this.fasciaVisible);
      });
    }

    // --- Phase 6 glTF 2.0 (.glb) Export & Spec Ledger Modal ---
    const bindExport = (id, scope, defaultLabel) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        btn.textContent = '書き出し中...';
        try {
          if (this.sceneView) await this.sceneView.exportGlb(scope);
        } catch (err) {
          console.error('[Otis #72] GLB export failed:', err);
          if (typeof window !== 'undefined' && typeof window.alert === 'function') {
            window.alert(err?.message || '.GLB 書き出しに失敗しました。');
          }
        } finally {
          btn.disabled = false;
          btn.textContent = defaultLabel;
        }
      });
    };
    bindExport('btn-export-machine', 'machine', '#72 機械室 .GLB');
    bindExport('btn-export-full', 'all', '全体モデル .GLB');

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
        if (this.sceneView) this.sceneView.setQualityMode(mode);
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
        this._syncAudioUi(on);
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

    const phaseLabel = PHASE_LABELS[ctrl.phase] || ctrl.phase;
    const floorText = `${sel.currentFloor}F • ${phaseLabel}`;
    document.getElementById('t-floor').textContent = floorText;
    const mFloor = document.getElementById('m-floor');
    const mSpeed = document.getElementById('m-speed');
    if (mFloor) mFloor.textContent = floorText;
    if (mSpeed) mSpeed.textContent = `${Math.abs(m.carSpeedFpm).toFixed(0)} fpm`;

    document.getElementById('t-speed').textContent = `${m.carSpeedFpm.toFixed(1)} fpm (${m.carV.toFixed(2)} m/s)`;
    document.getElementById('t-rpm').textContent = `${m.driveRpm.toFixed(1)} RPM`;
    document.getElementById('t-sec-rpm').textContent = `${m.secondaryRpm.toFixed(1)} RPM`;
    document.getElementById('t-roller-rpm').textContent = `${m.rollerGuideRpm.toFixed(1)} RPM`;

    const bStageRaw = m.brakeStage || (m.brakeOpenRatio > 0.5 ? 'HOLDING' : 'SET');
    const bStageLabel = BRAKE_STAGE_LABELS[bStageRaw] || bStageRaw;
    const bAmp = (m.brakeCoilCurrentA ?? 0).toFixed(1);
    document.getElementById('t-brake').textContent = `${bStageLabel} (${bStageRaw === 'SET' ? '0.0' : bAmp} A)`;

    const mgLabel = MG_STATE_LABELS[drv.mgState] || drv.mgState;
    document.getElementById('t-mg').textContent = `${mgLabel} (${drv.mgRpm.toFixed(0)} RPM)`;
    document.getElementById('t-volts').textContent = `${drv.generatorVoltageV.toFixed(1)} V`;
    document.getElementById('t-amps').textContent = `${drv.armatureCurrentA.toFixed(1)} A`;
    document.getElementById('t-field').textContent = `${drv.shuntFieldA.toFixed(2)} A`;

    const modeEl = document.getElementById('t-mode');
    if (drv.isRegenerating) {
      modeEl.textContent = '回生制動';
      modeEl.className = 'badge-regen';
    } else if (drv.suicideActive) {
      modeEl.textContent = `残留電圧消去 (${drv.generatorVoltageV.toFixed(2)} V)`;
      modeEl.className = 'badge-warn';
    } else {
      modeEl.textContent = '力行運転 (UMV)';
      modeEl.className = '';
    }

    const crankDeg = ((d.crankAngleRad * 180) / Math.PI).toFixed(0);
    const doorLabel = DOOR_STATE_LABELS[d.state] || d.state;
    const keVal = (d.kineticEnergyFtLbf ?? 0).toFixed(1);
    const nudgeTag = d.nudging ? ' • ナッジング' : '';
    document.getElementById('t-door').textContent = `${doorLabel} (${crankDeg}° • ${keVal} ft-lbf${nudgeTag})`;
    document.getElementById('t-lock').textContent = d.interlockClosed ? '施錠 (安全)' : '解錠中';

    const tractionEl = document.getElementById('t-traction');
    if (tractionEl) {
      if (m.tractionSlipActive) {
        tractionEl.textContent = `スリップ中 (${(m.ropeSlipVelMps ?? 0).toFixed(2)} m/s)`;
        tractionEl.className = 'badge-warn';
      } else {
        tractionEl.textContent = `正常 (T1/T2 ${(m.tractionRatio ?? 1).toFixed(2)})`;
        tractionEl.className = '';
      }
    }

    const estopBtn = document.getElementById('btn-estop');
    if (estopBtn) estopBtn.classList.toggle('active', Boolean(ctrl.eStop));

    // A-16: Sync active state on service mode & fault injection toggle buttons
    const modeMap = [
      ['btn-mode-normal', 'NORMAL'],
      ['btn-mode-indep', 'INDEPENDENT'],
      ['btn-mode-fire1', 'FIRE_PHASE_1'],
      ['btn-mode-fire2', 'FIRE_PHASE_2'],
    ];
    for (const [btnId, modeKey] of modeMap) {
      const btn = document.getElementById(btnId);
      if (btn) btn.classList.toggle('active', ctrl.serviceMode === modeKey);
    }
    const faultSync = [
      ['btn-fault-suicide', Boolean(snap.ops && snap.ops.suicideCircuitOpen)],
      ['btn-fault-1ls', Boolean(saf && saf.limits1LS2LSFault)],
      ['btn-fault-dropkey', Boolean(d.landingLocks && d.landingLocks[3] === false)],
      ['btn-fault-tape', Boolean(sel && sel.slackTapeSwitchOpen)],
      ['btn-fault-ol', Boolean(ctrl.overloadTripped)],
    ];
    for (const [btnId, active] of faultSync) {
      const btn = document.getElementById(btnId);
      if (btn) btn.classList.toggle('active', active);
    }

    if (saf) {
      const isIns = saf.testMode === 'INSPECTION';
      const insModeBtn = document.getElementById('btn-ins-mode');
      const insUpBtn = document.getElementById('btn-ins-up');
      const insDownBtn = document.getElementById('btn-ins-down');
      if (insModeBtn) insModeBtn.classList.toggle('active', isIns);
      if (insUpBtn) insUpBtn.disabled = !isIns;
      if (insDownBtn) insDownBtn.disabled = !isIns;

      const modeName = TEST_MODE_LABELS[saf.testMode] || saf.testMode;
      const l7sTripped = Boolean(saf.lowerFinalLimitTripped || saf.upperFinalLimitTripped);
      const govStatus = saf.pitStopOpen
        ? 'ピット停止'
        : l7sTripped
          ? 'L7S作動'
          : saf.govMechanicalTripped
            ? '機械トリップ'
            : saf.govElectricalTripped
              ? '電気トリップ'
              : '正常';
      const safEl = document.getElementById('t-safety-mode');
      if (safEl) {
        safEl.textContent = `${modeName} • ${govStatus}`;
        safEl.className = saf.safetyStringOpen ? 'badge-warn' : '';
      }

      const fgcEl = document.getElementById('t-fgc');
      if (fgcEl) {
        const fgcStage = saf.fgcStage || 'RETRACTED';
        fgcEl.textContent = saf.fgcEngaged
          ? `把持停止 (${fgcStage} • ${saf.fgcStopDistanceIn.toFixed(1)} in)`
          : `解除 (${fgcStage})`;
        fgcEl.className = saf.fgcEngaged ? 'badge-warn' : '';
      }

      const bufEl = document.getElementById('t-buffer');
      if (bufEl) {
        const sw = saf.bufferSwitchTripped ? ' • SW作動' : '';
        bufEl.textContent = `${saf.bufferCompressionIn.toFixed(1)} in / 17.0 in${sw}`;
        bufEl.className = saf.bufferSwitchTripped ? 'badge-warn' : '';
      }
    }

    // Update 60 fps Performance telemetry at 2 Hz
    const now = performance.now();
    if (now - this._lastPerfUi >= 500 && this.sceneView && this.sceneView.getPerformanceStats) {
      this._lastPerfUi = now;
      const perf = this.sceneView.getPerformanceStats();
      const perfEl = document.getElementById('t-perf');
      const trisEl = document.getElementById('t-tris');
      if (perfEl) perfEl.textContent = `${perf.fps} fps • ${perf.drawCalls} calls`;
      if (trisEl) trisEl.textContent = `${perf.triangles.toLocaleString()} tris (${perf.dpr.toFixed(1)}×)`;
    }
  }
}
