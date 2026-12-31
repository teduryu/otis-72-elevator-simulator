import { POWER_CONTROL_SPEC, MACHINE_72_SPEC, computeDerivedKinematics } from '../specs/index.js';

/**
 * Ward-Leonard Unit Multi-Voltage (UMV) DC Drive & Motor-Generator (MG) Set Model.
 * Strictly Three.js-independent.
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

    this.ratedOmegaDrive = (kin.driveSheaveRpm * 2 * Math.PI) / 60;
    this.ke = 236.0 / this.ratedOmegaDrive;
    this.kt = this.ke;

    this.mgState = 'OFF'; // 'OFF' | 'WYE_START' | 'DELTA_RUN'
    this.mgRpm = 0;
    this.mgShaftAngleRad = 0;
    this.wyeTimer = 0;
    this.idleTimer = 0;
    this.idleShutdownSec = 45;

    this.shuntFieldA = 0;
    this.seriesCompV = 0;
    this.generatorVoltageV = 0;
    this.backEmfV = 0;
    this.armatureCurrentA = 0;
    this.isRegenerating = false;
    this.suicideActive = true;
    this.hoistFieldRatio = mg.standingHoistFieldRatio.value;
  }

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

    const targetHoistField = cmd.doorClosed || cmd.direction !== 0 ? 1.0 : 0.5;
    this.hoistFieldRatio += (targetHoistField - this.hoistFieldRatio) * Math.min(1, dt * 6);

    this.suicideActive = cmd.suicideClosed || this.mgState !== 'DELTA_RUN';
    if (this.suicideActive) {
      this.shuntFieldA += (0 - this.shuntFieldA) * Math.min(1, dt * 14);
      this.seriesCompV += (0 - this.seriesCompV) * Math.min(1, dt * 14);
      const rpmScale = this.mgRpm / this.syncRpm;
      this.generatorVoltageV = this.mgState === 'DELTA_RUN' ? this.suicideResidualV * rpmScale : 0;
    } else {
      const clampedRatio = Math.max(0, Math.min(1.3, cmd.targetVoltageRatio));
      const targetV = cmd.direction * clampedRatio * this.nominalV;
      const targetFieldA = Math.sign(targetV) * this.voltageToFieldCurrent(Math.abs(targetV));
      const tauField = 0.16;
      this.shuntFieldA += ((targetFieldA - this.shuntFieldA) / tauField) * dt;

      const targetCompV = 0.88 * this.rLoop * this.armatureCurrentA;
      this.seriesCompV += (targetCompV - this.seriesCompV) * Math.min(1, dt * 12);

      const rpmScale = this.mgRpm / this.syncRpm;
      const shuntV = Math.sign(this.shuntFieldA) * this.fieldCurrentToVoltage(Math.abs(this.shuntFieldA)) * rpmScale;
      this.generatorVoltageV = shuntV + this.seriesCompV;
    }

    this.backEmfV = this.ke * this.hoistFieldRatio * cmd.driveOmegaRadS;

    if (this.suicideActive && Math.abs(cmd.driveOmegaRadS) < 0.01) {
      this.armatureCurrentA = 0;
      this.isRegenerating = false;
    } else {
      const rawI = (this.generatorVoltageV - this.backEmfV) / this.rLoop;
      this.armatureCurrentA = Math.max(-this.maxLoopCurrent, Math.min(this.maxLoopCurrent, rawI));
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
