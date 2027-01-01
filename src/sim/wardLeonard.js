import { POWER_CONTROL_SPEC, MACHINE_72_SPEC, computeDerivedKinematics } from '../specs/index.js';

/**
 * Ward-Leonard Unit Multi-Voltage (UMV) DC Drive & Motor-Generator (MG) Set Model.
 * Includes Y-Delta starter contactors, auto idle shutdown, regenerative braking,
 * and rear cast-iron grid resistor thermal state.
 * Strictly Three.js-independent.
 */
export class WardLeonardDrive {
  constructor() {
    const mg = POWER_CONTROL_SPEC.mgSet;
    const kin = computeDerivedKinematics();

    this.syncRpm = mg.acSynchronousRpm.value; // 1800
    this.minLoadedRpm = mg.acMinLoadedRpm.value; // 1750
    this.rGenArm75 = mg.genArmatureResistance.value; // 0.054 ohm
    this.rGenSeries75 = mg.genSeriesFieldResistance.value; // 0.009 ohm
    this.rGenSeriesShunt75 = mg.genSeriesShuntResistance.value; // 0.027 ohm
    this.rGenShuntField75 = mg.genShuntFieldResistance.value; // 32.8 ohm
    this.rMotArm75 = mg.motorArmatureResistance.value; // 0.054 ohm
    this.rLoopWiring75 = mg.loopWiringResistance.value; // 0.070 ohm
    this.rLoop = mg.totalLoopResistance.value; // 0.187 ohm (75°C unshunted reference)

    // F-14: Parallel series-field compounding shunt strip division
    // R_eff = (R_ser * R_shunt) / (R_ser + R_shunt) = 0.00675 ohm
    this.rGenSeriesEff75 =
      (this.rGenSeries75 * this.rGenSeriesShunt75) / (this.rGenSeries75 + this.rGenSeriesShunt75);
    this.seriesFieldCurrentFraction =
      this.rGenSeriesShunt75 / (this.rGenSeries75 + this.rGenSeriesShunt75); // 0.75
    this.seriesShuntCurrentFraction =
      this.rGenSeries75 / (this.rGenSeries75 + this.rGenSeriesShunt75); // 0.25
    this.rLoopBase75 =
      this.rGenArm75 + this.rGenSeriesEff75 + this.rMotArm75 + this.rLoopWiring75; // 0.18475 ohm

    // F-14: Copper winding thermal drift (+0.393%/°C referenced to 75°C hot spec)
    this.copperTempCoeff = mg.copperTempCoeff.value;
    this.windingTempRefC = mg.windingTempRefC.value; // 75°C
    this.windingAmbientTempC = mg.windingAmbientTempC.value; // 25°C
    this.windingTempMaxC = mg.windingTempMaxC.value; // 115°C
    this.windingTauHeat = mg.windingThermalTimeConstHeat.value;
    this.windingTauCool = mg.windingThermalTimeConstCool.value;
    this.windingTempC = this.windingAmbientTempC; // Start at ambient room temperature

    // F-14 / F-15: 2nd-order S-curve field inductance damping & magnetic saturation speed hump
    this.fieldTauSec = mg.fieldInductanceTimeConst.value; // 0.65 s
    this.fieldDampingRatio = mg.fieldDampingRatio.value; // 0.85
    this.speedHumpGain = mg.fieldSpeedHumpGain.value; // 0.055
    this.residualPositiveFeedbackGain = mg.residualPositiveFeedbackGain.value; // 1.35
    this.softStopVoltageRatio = mg.softStopVoltageRatio.value; // 0.08

    // F-16: MG Set AC induction motor Kloss torque curve & Y-Delta starting
    this.mgWyeTorqueRatio = mg.mgWyeTorqueRatio.value; // 1/3 (~33.3%)
    this.mgKlossMaxTorqueRatio = mg.mgKlossMaxTorqueRatio.value; // 2.6
    this.mgKlossCriticalSlip = mg.mgKlossCriticalSlip.value; // 0.14
    this.mgRatedCurrentA = mg.mgRatedCurrentA.value; // 95 A
    this.mgLockedRotorMult = mg.mgLockedRotorCurrentMult.value; // 6.0
    this.mgRatedTorqueNm = 160.0; // ~40 HP at 1,750 RPM
    this.mgTorqueNm = 0;
    this.mgCurrentA = 0;
    this.mgSlip = 1.0;

    this.nominalV = mg.nominalLoopVoltage.value; // 240 V
    this.ratedArmatureA = MACHINE_72_SPEC.armatureCurrent.value; // 135 A
    this.maxLoopCurrent = this.ratedArmatureA * mg.peakLoopCurrentMultiplier.value; // 337.5 A
    this.suicideResidualV = mg.suicideResidualVoltageTarget.value; // 0.6 V
    this.residualFluxV = this.suicideResidualV;

    this.ratedOmegaDrive = (kin.driveSheaveRpm * 2 * Math.PI) / 60;
    this.ke = 236.0 / this.ratedOmegaDrive;
    this.kt = this.ke;

    this.mgState = 'OFF'; // 'OFF' | 'WYE_START' | 'DELTA_RUN'
    this.mgRpm = 0;
    this.mgShaftAngleRad = 0;
    this.wyeTimer = 0;
    this.idleTimer = 0;
    this.idleShutdownSec = mg.mgIdleShutdownSec.value;

    this.shuntFieldA = 0;
    this.shuntFieldRate = 0; // F-15: dI_f / dt for 2nd-order S-curve damping
    this.seriesFieldCurrentA = 0; // F-14: actual current through series field
    this.seriesShuntCurrentA = 0; // F-14: actual current diverted through 0.027 ohm shunt
    this.seriesCompV = 0;
    this.speedHumpV = 0;
    this.generatorVoltageV = 0;
    this.backEmfV = 0;
    this.armatureCurrentA = 0;
    this.isRegenerating = false;
    this.suicideActive = true;
    this.suicideFaultBuildUpActive = false;
    this.hoistFieldRatio = mg.standingHoistFieldRatio.value;

    // Rear cast-iron grid resistor normalized temperature (0 = ambient, 1 = glowing hot)
    this.gridResistorTempNorm = 0;
  }

  /**
   * Copper winding thermal drift factor relative to 75°C reference (alpha = +0.393%/°C).
   */
  getThermalDriftFactor(tempC = this.windingTempC) {
    return Math.max(0.75, 1 + this.copperTempCoeff * (tempC - this.windingTempRefC));
  }

  getEffectiveLoopResistance(tempC = this.windingTempC) {
    return this.rLoopBase75 * this.getThermalDriftFactor(tempC);
  }

  getEffectiveShuntFieldResistance(tempC = this.windingTempC) {
    return this.rGenShuntField75 * this.getThermalDriftFactor(tempC);
  }

  setWindingTemp(tempC) {
    this.windingTempC = Math.max(0, Math.min(180, tempC));
  }

  /**
   * Kloss formula torque & estimated AC line current for MG induction motor in Y or Delta.
   * @param {number} rpm - current rotor speed [RPM]
   * @param {'OFF'|'WYE_START'|'DELTA_RUN'} mode
   */
  computeMgKloss(rpm, mode) {
    if (mode === 'OFF') {
      return { torqueNm: 0, currentA: 0, slip: 1 };
    }
    const rawSlip = (this.syncRpm - rpm) / this.syncRpm;
    const slip = Math.max(-0.08, Math.min(1.0, rawSlip));
    const absS = Math.max(0.002, Math.abs(slip));
    const connTorqueScale = mode === 'WYE_START' ? this.mgWyeTorqueRatio : 1.0; // 1/3 in Y, 1.0 in Delta
    const klossFrac =
      (2 * this.mgKlossMaxTorqueRatio) /
      (absS / this.mgKlossCriticalSlip + this.mgKlossCriticalSlip / absS);
    const torqueNm = Math.sign(slip) * this.mgRatedTorqueNm * klossFrac * connTorqueScale;

    // Induction motor line current: Y-start draws ~1/3 of Delta locked-rotor inrush
    const connCurrentScale = mode === 'WYE_START' ? this.mgWyeTorqueRatio : 1.0;
    const inrushFrac = absS / Math.sqrt(absS * absS + this.mgKlossCriticalSlip * this.mgKlossCriticalSlip);
    const baseNoLoadA = this.mgRatedCurrentA * 0.28 * (mode === 'WYE_START' ? 0.58 : 1.0);
    const currentA =
      baseNoLoadA +
      this.mgRatedCurrentA * (this.mgLockedRotorMult - 0.28) * inrushFrac * connCurrentScale;

    return { torqueNm, currentA, slip };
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

    // F-16: MG Set Kloss torque dynamics & Y-Delta starting
    const kloss = this.computeMgKloss(this.mgRpm, this.mgState);
    this.mgTorqueNm = kloss.torqueNm;
    this.mgCurrentA = kloss.currentA;
    this.mgSlip = kloss.slip;

    const mgRotorInertiaKgM2 = 0.42;
    if (this.mgState === 'WYE_START') {
      this.wyeTimer += dt;
      // A-11: Integrate MG rotor speed directly from Y-start Kloss torque minus bearing drag
      const dragNm = 3.5 + 0.004 * this.mgRpm;
      const netTorqueNm = Math.max(0, this.mgTorqueNm - dragNm);
      const dRpm = ((netTorqueNm / mgRotorInertiaKgM2) * (60 / (2 * Math.PI))) * dt;
      this.mgRpm = Math.min(1720, this.mgRpm + dRpm);
      if (this.mgRpm >= 1650 && this.wyeTimer >= 1.2) {
        this.mgState = 'DELTA_RUN';
      }
    } else if (this.mgState === 'DELTA_RUN') {
      // A-11: Integrate MG rotor speed from Delta Kloss torque vs electrical generator shaft load
      const loadFrac = Math.min(1, Math.abs(this.armatureCurrentA) / this.maxLoopCurrent);
      const signedLoadTorqueNm = (this.isRegenerating ? -0.65 : 1.0) * this.mgRatedTorqueNm * loadFrac;
      const dragNm = 4.0;
      const netTorqueNm = this.mgTorqueNm - signedLoadTorqueNm - dragNm;
      const dRpm = ((netTorqueNm / mgRotorInertiaKgM2) * (60 / (2 * Math.PI))) * dt;
      this.mgRpm = Math.max(this.minLoadedRpm - 30, Math.min(this.syncRpm + 35, this.mgRpm + dRpm));
    } else {
      // Realistic heavy rotor coast-down inertia
      this.mgRpm = Math.max(0, this.mgRpm - 320 * dt);
    }

    this.mgShaftAngleRad += ((this.mgRpm * 2 * Math.PI) / 60) * dt;

    const targetHoistField = cmd.doorClosed || cmd.direction !== 0 || cmd.allowRelevel ? 1.0 : 0.5;
    this.hoistFieldRatio += (targetHoistField - this.hoistFieldRatio) * Math.min(1, dt * 6);

    const rLoopEff = this.getEffectiveLoopResistance();
    const suicideCircuitOpen = Boolean(cmd.suicideCircuitOpen);
    const rpmScale = this.mgRpm / this.syncRpm;

    // F-15: Normal suicide contact vs suicide-open residual positive-feedback fault
    this.suicideActive = (cmd.suicideClosed && !suicideCircuitOpen) || this.mgState !== 'DELTA_RUN';
    this.suicideFaultBuildUpActive = false;

    if (this.suicideActive) {
      // Smoothly collapse shunt field & rate via suicide killer loop
      this.shuntFieldA += (0 - this.shuntFieldA) * Math.min(1, dt * 14);
      this.shuntFieldRate += (0 - this.shuntFieldRate) * Math.min(1, dt * 18);
      this.seriesCompV += (0 - this.seriesCompV) * Math.min(1, dt * 14);
      this.speedHumpV += (0 - this.speedHumpV) * Math.min(1, dt * 12);
      this.generatorVoltageV = this.mgState === 'DELTA_RUN' ? this.residualFluxV * rpmScale : 0;
    } else {
      const clampedRatio = cmd.softStopActive
        ? Math.min(this.softStopVoltageRatio, Math.max(0, cmd.targetVoltageRatio))
        : Math.max(0, Math.min(1.3, cmd.targetVoltageRatio));
      const targetV = cmd.direction * clampedRatio * this.nominalV;
      const targetFieldA = Math.sign(targetV) * this.voltageToFieldCurrent(Math.abs(targetV));

      // F-15: 2nd-order damped S-curve shunt field response (eliminates relay step-switching shock)
      const wn = cmd.allowRelevel ? 14.0 : 1 / (this.fieldTauSec * 0.25);
      const zeta = cmd.allowRelevel ? 1.05 : this.fieldDampingRatio;
      const accelField = wn * wn * (targetFieldA - this.shuntFieldA) - 2 * zeta * wn * this.shuntFieldRate;
      this.shuntFieldRate += accelField * dt;
      this.shuntFieldA += this.shuntFieldRate * dt;

      // F-14: Parallel series-field shunt current division (0.009 || 0.027 ohm -> 75% / 25%)
      this.seriesFieldCurrentA = this.armatureCurrentA * this.seriesFieldCurrentFraction;
      this.seriesShuntCurrentA = this.armatureCurrentA * this.seriesShuntCurrentFraction;

      // Compounding compensation voltage driven by actual divided series-field current
      const targetCompV = 0.88 * rLoopEff * this.armatureCurrentA * (this.seriesFieldCurrentFraction / 0.75);
      this.seriesCompV += (targetCompV - this.seriesCompV) * Math.min(1, dt * 12);

      // F-14: Acceleration magnetic-saturation speed hump transient (suppressed during Micro-Drive)
      const accelTransient = cmd.allowRelevel ? 0 : Math.max(0, Math.abs(this.shuntFieldRate) / 4.5);
      const targetHumpV =
        Math.sign(this.shuntFieldA || cmd.direction) *
        this.speedHumpGain *
        this.nominalV *
        Math.min(1, accelTransient) *
        (clampedRatio > 0.15 ? 1 : 0);
      this.speedHumpV += (targetHumpV - this.speedHumpV) * Math.min(1, dt * 6);

      const shuntV = Math.sign(this.shuntFieldA) * this.fieldCurrentToVoltage(Math.abs(this.shuntFieldA)) * rpmScale;

      if (suicideCircuitOpen && cmd.direction === 0 && Math.abs(targetV) < 1.0 && this.mgState === 'DELTA_RUN') {
        // F-15: Suicide circuit open fault -> residual flux + series positive feedback self-excites loop
        this.suicideFaultBuildUpActive = true;
        const seedSign = this.seriesCompV >= 0 ? 1 : -1;
        const fbBoostV = seedSign * this.residualFluxV * rpmScale + this.seriesCompV * this.residualPositiveFeedbackGain;
        const clampedFbV = Math.max(-this.nominalV * 0.65, Math.min(this.nominalV * 0.65, fbBoostV));
        this.generatorVoltageV = shuntV + clampedFbV;
      } else {
        this.generatorVoltageV = shuntV + this.seriesCompV + this.speedHumpV;
      }
    }

    this.backEmfV = this.ke * this.hoistFieldRatio * cmd.driveOmegaRadS;

    if (this.suicideActive && Math.abs(cmd.driveOmegaRadS) < 0.01) {
      this.armatureCurrentA = 0;
      this.seriesFieldCurrentA = 0;
      this.seriesShuntCurrentA = 0;
      this.isRegenerating = false;
    } else {
      const rawI = (this.generatorVoltageV - this.backEmfV) / rLoopEff;
      this.armatureCurrentA = Math.max(-this.maxLoopCurrent, Math.min(this.maxLoopCurrent, rawI));
      this.seriesFieldCurrentA = this.armatureCurrentA * this.seriesFieldCurrentFraction;
      this.seriesShuntCurrentA = this.armatureCurrentA * this.seriesShuntCurrentFraction;
      this.isRegenerating = this.armatureCurrentA * this.backEmfV < -50;
    }

    // F-14: Copper winding I^2*R heating & ambient cooling thermal drift
    const currentRatio = Math.abs(this.armatureCurrentA) / this.ratedArmatureA;
    const tempTargetC = Math.min(
      this.windingTempMaxC,
      this.windingAmbientTempC + 68 * currentRatio * currentRatio + (this.mgState === 'DELTA_RUN' ? 12 : 0)
    );
    const tauWinding = tempTargetC > this.windingTempC ? this.windingTauHeat : this.windingTauCool;
    this.windingTempC += (tempTargetC - this.windingTempC) * Math.min(1, dt / tauWinding);

    // Cast-iron grid resistor thermal balance: heats during Wye start, acceleration/deceleration & regen
    const wyeHeat = this.mgState === 'WYE_START' ? 0.35 : 0;
    const fieldStepHeat = !this.suicideActive && cmd.targetVoltageRatio > 0.05 && cmd.targetVoltageRatio < 0.95 ? 0.25 : 0;
    const regenHeat = this.isRegenerating ? 0.3 : 0;
    const heatInput = Math.min(1, currentRatio * currentRatio * 0.42 + wyeHeat + fieldStepHeat + regenHeat);
    const tauThermal = heatInput > this.gridResistorTempNorm ? 5.5 : 14.0;
    this.gridResistorTempNorm += (heatInput - this.gridResistorTempNorm) * Math.min(1, dt / tauThermal);
    this.gridResistorTempNorm = Math.max(0, Math.min(1, this.gridResistorTempNorm));
  }

  getElectromagneticTorque() {
    return this.kt * this.hoistFieldRatio * this.armatureCurrentA;
  }

  getState() {
    const rLoopEff = this.getEffectiveLoopResistance();
    const rShuntFieldEff = this.getEffectiveShuntFieldResistance();
    return {
      mgState: this.mgState,
      mgRpm: this.mgRpm,
      mgShaftAngleRad: this.mgShaftAngleRad,
      mgTorqueNm: this.mgTorqueNm,
      mgCurrentA: this.mgCurrentA,
      mgSlip: this.mgSlip,
      wyeContactorClosed: this.mgState === 'WYE_START',
      deltaContactorClosed: this.mgState === 'DELTA_RUN',
      idleCountdownSec: this.mgState !== 'OFF' ? Math.max(0, this.idleShutdownSec - this.idleTimer) : 0,
      shuntFieldA: this.shuntFieldA,
      shuntFieldRate: this.shuntFieldRate,
      seriesFieldCurrentA: this.seriesFieldCurrentA,
      seriesShuntCurrentA: this.seriesShuntCurrentA,
      seriesCompV: this.seriesCompV,
      speedHumpV: this.speedHumpV,
      residualFluxV: this.residualFluxV,
      generatorVoltageV: this.generatorVoltageV,
      backEmfV: this.backEmfV,
      armatureCurrentA: this.armatureCurrentA,
      isRegenerating: this.isRegenerating,
      suicideActive: this.suicideActive,
      suicideFaultBuildUpActive: this.suicideFaultBuildUpActive,
      hoistFieldRatio: this.hoistFieldRatio,
      windingTempC: this.windingTempC,
      rLoopEff,
      rShuntFieldEff,
      thermalDriftFactor: this.getThermalDriftFactor(),
      gridResistorTempNorm: this.gridResistorTempNorm,
    };
  }
}
