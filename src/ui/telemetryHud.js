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
 * Interactive Otis 2040/TD74 COP & Live Engineering Telemetry HUD.
 */
export class TelemetryHud {
  constructor(sim, sceneView) {
    this.sim = sim;
    this.sceneView = sceneView;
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

    const camBtns = document.querySelectorAll('.cam-btn');
    camBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        camBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.sceneView.setCameraPreset(btn.dataset.cam, this.sim.getSnapshot().mechanics.carY);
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
    const label = document.getElementById('load-label');
    const updateLoad = () => {
      const kg = Number(slider.value);
      const lb = Math.round(kg / LB_TO_KG);
      this.sim.setPassengerLoad(kg);
      label.textContent = `${kg} kg (${lb.toLocaleString()} lb)`;
    };
    slider.addEventListener('input', updateLoad);
    updateLoad();
  }

  update(snap) {
    const { mechanics: m, drive: drv, selector: sel, controller: ctrl, door: d } = snap;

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
  }
}
