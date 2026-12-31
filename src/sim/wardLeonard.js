import { POWER_CONTROL_SPEC, MACHINE_72_SPEC, computeDerivedKinematics } from '../specs/index.js';

/**
 * Ward-Leonard Unit Multi-Voltage (UMV) DC Drive & Motor-Generator (MG) Set Model.
 * Strictly Three.js-independent.
 *
 * Calibrated from Elevator World (Apr 2007, EW0407.pdf):
 * - 4-pole 60 Hz AC induction motor: 1,800 RPM sync, >=1,750 RPM under peak load
 * - Y-Delta starting: 58% phase voltage during spin-up, transfers to Delta near sync
 * - Generator shunt field saturation: 0.1 A -> ~10 V, 2.8 A -> 225 V, 3.05 A -> 240 V
 * - Total armature loop resistance: 0.187 ohm (75C hot)
 * - Series-field compounding (shunted ~0.027 ohm) compensates ~85% of IR drop so
 *   full-load up vs. down leveling speed variation stays < 5% (typically 1–2%)
 * - Suicide circuit holds residual voltage to ~0.6 V (< 1.5 V) when stopped
 */
export class WardLeonardDrive {
  constructor() {
    const mg = POWER_CONTROL_SPEC.mgSet;
    const kin = computeDerivedKinematics();

    this.syncRpm = mg.acSynchronousRpm.value; // 1800
    this.minLoadedRpm = mg.acMinLoadedRpm.value; // 1750
    this.rLoop = mg.totalLoopResistance.value; // 0.187 ohm
    this.nominalV = mg.nominalLoopVoltage.value; // 240 V
    this.ratedArmatureA = MACHINE_72_SPEC.armatureCurrent.value; // 135 A
    this.maxLoopCurrent = this.ratedArmatureA * mg.peakLoopCurrentMultiplier.value; // 337.5 A
    this.suicideResidualV = mg.suicideResidualVoltageTarget.value; // 0.6 V

    // Back-EMF constant Ke [V / (rad/s)] of Otis #72 armature shaft
    this.ratedOmegaDrive = (kin.driveSheaveRpm * 2 * Math.PI) / 60;
    this.ke = 236.0 / this.ratedOmegaDrive; // ~17.7 V/(rad/s)
    this.kt = this.ke;

    // MG Set state
    this.mgState = 'OFF'; // 'OFF' | 'WYE_START' | 'DELTA_RUN'
    this.mgRpm = 0;
    this.mgShaftAngleRad = 0;
    this.wyeTimer = 0;
    this.idleTimer = 0;
    this.idleShutdownSec = 45;

    // Electrical state
    this.shuntFieldA = 0;
    this.seriesCompV = 0;
    this.generatorVoltageV = 0;
    this.backEmfV = 0;
    this.armatureCurrentA = 0;
    this.isRegenerating = false;
    this.suicideActive = true;
    this.hoistFieldRatio = mg.standingHoistFieldRatio.value; // 0.5 standing -> 1.0 running
  }

  /**
   * Nonlinear generator shunt field saturation curve passing through:
   *   0.1 A -> 10 V, 2.8 A -> 225 V
   */
  fieldCurrentToVoltage(absFieldA) {
    if (absFieldA <= 0) return 0;
    const a = absFieldA;
    if (a <= 0.1) {
      return 100.0 * a; // 0.1 A -> 10.0 V
    }
    const k = 0.42;
    const denom = 1 - Math.exp(-k * 2.7);
    const frac = (1 - Math.exp(-k * (a - 0.1))) / denom;
    return 10 + 215 * frac;
  }

  /**
   * Inverse mapping: desired generator voltage -> target shunt field current [A].
   */
  voltageToFieldCurrent(absTargetV) {
    if (absTargetV <= 0) return 0;
    if (absTargetV <= 10) return absTargetV / 100.0;
    const k = 0.42;
    const denom = 1 - Math.exp(-k * 2.7);
    const frac = Math.min(0.995 / denom, (absTargetV - 10) / 215);
    const inner = Math.max(0.001, 1 - frac * denom);
    return 0.1 - Math.log(inner) / k;
  }

  step(dt, cmd) {
    // 1. MG Set state machine (Y-Delta starting & idle shutdown)
    if (cmd.mgRunCmd) {
      this.idleTimer = 0;
      if (this.mgState === 'OFF') {
        this.mgState = 'WYE_START';
        this.wyeTimer = 0;
      }
    } else if (this.mgState !== 'OFF') {
      this.idleTimer += dt;
      if (this.idleTimer >= this.idleShutdownSec) {
        this.mgState = 'OFF';
      }
    }

    if (this.mgState === 'WYE_START') {
      this.wyeTimer += dt;
      this.mgRpm = Math.min(1680, this.mgRpm + 1250 * dt);
      if (this.mgRpm >= 1650 && this.wyeTimer >= 1.2) {
        this.mgState = 'DELTA_RUN';
      }
    } else if (this.mgState === 'DELTA_RUN') {
      const loadFrac = Math.min(1, Math.abs(this.armatureCurrentA) / this.maxLoopCurrent);
      const targetRpm = this.syncRpm - (this.syncRpm - this.minLoadedRpm) * loadFrac;
      this.mgRpm += (targetRpm - this.mgRpm) * Math.min(1, dt * 8);
    } else {
      this.mgRpm = Math.max(0, this.mgRpm - 320 * dt);
    }

    this.mgShaftAngleRad += ((this.mgRpm * 2 * Math.PI) / 60) * dt;

    // 2. Hoist motor shunt field (50% standing -> 100% when doors closed or running)
    const targetHoistField = cmd.doorClosed || cmd.direction !== 0 ? 1.0 : 0.5;
    this.hoistFieldRatio += (targetHoistField - this.hoistFieldRatio) * Math.min(1, dt * 6);

    // 3. Generator shunt field, series-field IR compounding & suicide circuit
    this.suicideActive = cmd.suicideClosed || this.mgState !== 'DELTA_RUN';
    if (this.suicideActive) {
      this.shuntFieldA += (0 - this.shuntFieldA) * Math.min(1, dt * 14);
      this.seriesCompV += (0 - this.seriesCompV) * Math.min(1, dt * 14);
      const rpmScale = this.mgRpm / this.syncRpm;
      this.generatorVoltageV = this.mgState === 'DELTA_RUN' ? this.suicideResidualV * rpmScale : 0;
    } else {
      const targetV = cmd.direction * Math.max(0, Math.min(1.04, cmd.targetVoltageRatio)) * this.nominalV;
      const targetFieldA = Math.sign(targetV) * this.voltageToFieldCurrent(Math.abs(targetV));
      const tauField = 0.16;
      this.shuntFieldA += ((targetFieldA - this.shuntFieldA) / tauField) * dt;

      // Series field compounding (EW0407.pdf): compensates ~88% of loop IR drop
      const targetCompV = 0.88 * this.rLoop * this.armatureCurrentA;
      this.seriesCompV += (targetCompV - this.seriesCompV) * Math.min(1, dt * 12);

      const rpmScale = this.mgRpm / this.syncRpm;
      const shuntV = Math.sign(this.shuntFieldA) * this.fieldCurrentToVoltage(Math.abs(this.shuntFieldA)) * rpmScale;
      this.generatorVoltageV = shuntV + this.seriesCompV;
    }

    // 4. Armature loop current & regenerative braking detection
    this.backEmfV = this.ke * this.hoistFieldRatio * cmd.driveOmegaRadS;

    if (this.suicideActive && Math.abs(cmd.driveOmegaRadS) < 0.01) {
      this.armatureCurrentA = 0;
      this.isRegenerating = false;
    } else {
      const rawI = (this.generatorVoltageV - this.backEmfV) / this.rLoop;
      this.armatureCurrentA = Math.max(-this.maxLoopCurrent, Math.min(this.maxLoopCurrent, rawI));
      // Regenerating when power flows from hoist motor back into MG generator (Ia * Eb < 0)
      this.isRegenerating = this.armatureCurrentA * this.backEmfV < -50;
    }
  }

  getElectromagneticTorque() {
    return this.kt * this.hoistFieldRatio * this.armatureCurrentA;
  }

  getState() {
    return {
      mgState: this.mgState,
      mgRpm: this.mgRpm,
      mgShaftAngleRad: this.mgShaftAngleRad,
      shuntFieldA: this.shuntFieldA,
      seriesCompV: this.seriesCompV,
      generatorVoltageV: this.generatorVoltageV,
      backEmfV: this.backEmfV,
      armatureCurrentA: this.armatureCurrentA,
      isRegenerating: this.isRegenerating,
      suicideActive: this.suicideActive,
      hoistFieldRatio: this.hoistFieldRatio,
    };
  }
}
