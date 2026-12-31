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
];

/**
 * Interactive Otis 2040/TD74 COP, Phase 5 Safety Sandbox, Audio Toggle & Live Engineering Telemetry HUD.
 */
export class TelemetryHud {
  constructor(sim, sceneView, audioEngine = null) {
    this.sim = sim;
    this.sceneView = sceneView;
    this.audio = audioEngine;
    this.floorButtons = new Map();
    this.relayEls = new Map();
    this.shaftMode = 'cutaway';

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

  _selectCamera(camKey) {
    const camBtns = document.querySelectorAll('.cam-btn');
    camBtns.forEach((b) => b.classList.toggle('active', b.dataset.cam === camKey));
    this.sceneView.setCameraPreset(camKey, this.sim.getSnapshot().mechanics.carY);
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
      });
    }

    const overspeedBtn = document.getElementById('btn-test-overspeed');
    if (overspeedBtn) {
      overspeedBtn.addEventListener('click', () => {
        this.sim.startOverspeedTest();
        this._syncLoadUi(1588);
        this._selectCamera('follow');
      });
    }

    const bufferBtn = document.getElementById('btn-test-buffer');
    if (bufferBtn) {
      bufferBtn.addEventListener('click', () => {
        this.sim.startBufferTest();
        this._syncLoadUi(1588);
        this._selectCamera('pit');
      });
    }

    const insModeBtn = document.getElementById('btn-ins-mode');
    const insUpBtn = document.getElementById('btn-ins-up');
    const insDownBtn = document.getElementById('btn-ins-down');

    if (insModeBtn) {
      insModeBtn.addEventListener('click', () => {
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

    const camBtns = document.querySelectorAll('.cam-btn');
    camBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._selectCamera(btn.dataset.cam);
      });
    });

    const shaftBtn = document.getElementById('btn-shaft-mode');
    if (shaftBtn) {
      shaftBtn.addEventListener('click', () => {
        this.shaftMode = this.shaftMode === 'cutaway' ? 'wireframe' : 'cutaway';
        this.sceneView.setShaftMode(this.shaftMode);
        shaftBtn.textContent =
          this.shaftMode === 'cutaway' ? 'Shaft Walls: Cutaway (On)' : 'Shaft Walls: Wireframe Only';
      });
    }

    const slider = document.getElementById('load-slider');
    const updateLoad = () => {
      const kg = Number(slider.value);
      this.sim.setPassengerLoad(kg);
      this._syncLoadUi(kg);
    };
    slider.addEventListener('input', updateLoad);
    updateLoad();
  }

  update(snap) {
    const { mechanics: m, drive: drv, selector: sel, controller: ctrl, door: d, safety: saf } = snap;

    for (const [floor, btn] of this.floorButtons.entries()) {
      btn.classList.toggle('lit', ctrl.carCalls.includes(floor));
    }

    for (const [key, el] of this.relayEls.entries()) {
      el.classList.toggle('on', Boolean(ctrl.relays[key]));
    }

    document.getElementById('t-floor').textContent = `${sel.currentFloor}F • ${ctrl.phase}`;
    document.getElementById('t-speed').textContent = `${m.carSpeedFpm.toFixed(1)} fpm (${m.carV.toFixed(2)} m/s)`;
    document.getElementById('t-rpm').textContent = `${m.driveRpm.toFixed(1)} RPM`;
    document.getElementById('t-sec-rpm').textContent = `${m.secondaryRpm.toFixed(1)} RPM`;
    document.getElementById('t-roller-rpm').textContent = `${m.rollerGuideRpm.toFixed(1)} RPM`;
    document.getElementById('t-brake').textContent = m.brakeOpenRatio > 0.5 ? 'LIFTED' : 'CLAMPED';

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

    // --- Phase 5 Safety Telemetry & INS Button State ---
    if (saf) {
      const isIns = saf.testMode === 'INSPECTION';
      const insModeBtn = document.getElementById('btn-ins-mode');
      const insUpBtn = document.getElementById('btn-ins-up');
      const insDownBtn = document.getElementById('btn-ins-down');
      if (insModeBtn) insModeBtn.classList.toggle('active', isIns);
      if (insUpBtn) insUpBtn.disabled = !isIns;
      if (insDownBtn) insDownBtn.disabled = !isIns;

      const govStatus = saf.govMechanicalTripped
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
  }
}
