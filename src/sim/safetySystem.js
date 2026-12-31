import { SAFETY_HOISTWAY_SPEC, BUILDING_SPEC, computeBuildingElevations } from '../specs/index.js';
import { G_STD, MPS_TO_FPM, IN_TO_M } from '../specs/units.js';

/**
 * Headless Safety Device & Sandbox Test Model (500 fpm / 2.54 m/s class):
 * - Otis Type F Overspeed Governor (563 fpm electrical trip, 600 fpm mechanical jaw trip)
 * - Otis Type B Flexible Guide Clamp (30 Simplex FGC) — stops within ASME A17.1 20–68 in
 * - Otis 2220 Spring-Return Oil Buffer — 17 in stroke, <= 1.0 g avg retardation, 3 in switch
 * - Top-of-Car Inspection Mode (INS) at ~75 fpm (0.38 m/s)
 *
 * Strictly Three.js-independent.
 */
export class SafetySystem {
  constructor() {
    const gov = SAFETY_HOISTWAY_SPEC.governor;
    const buf = SAFETY_HOISTWAY_SPEC.oilBuffer;
    const elev = computeBuildingElevations(BUILDING_SPEC);

    this.elecTripSpeedMps = gov.electricalTripSpeedMax.value; // 563 fpm (2.86 m/s)
    this.mechTripSpeedMps = gov.nominalTripSpeedSet.value; // 600 fpm (3.048 m/s)
    this.bufferStrokeM = buf.minStroke500fpm.value; // 17 in (0.4318 m)
    this.bufferSwitchThresholdM = buf.bufferSwitchTriggerCompression.value; // 3 in (0.0762 m)

    // Elevation where car striker plate contacts the 17 in Otis 2220 oil buffer plunger head
    this.bufferContactY = elev.pitFloorY + 1.36;
    this.bottomFloorY = elev.bottomFloorY;

    this.reset();
  }

  reset() {
    this.testMode = 'NORMAL'; // 'NORMAL' | 'OVERSPEED_TEST' | 'BUFFER_TEST' | 'INSPECTION'
    this.insCmdDir = 0; // +1 UP, -1 DOWN, 0 STOP

    // Type F Governor & Type B FGC state
    this.govElectricalTripped = false;
    this.govMechanicalTripped = false;
    this.fgcEngaged = false;
    this.fgcTripY = null;
    this.fgcStopDistanceM = 0;

    // Otis 2220 Oil Buffer state
    this.bufferCompressionM = 0;
    this.bufferSwitchTripped = false;
    this.bufferPeakG = 0;
    this.bufferStrikeSpeedMps = 0;
  }

  setTestMode(mode) {
    this.reset();
    this.testMode = mode;
  }

  /**
   * Evaluate governor trip, Type B FGC clamping force, and Otis 2220 oil buffer dynamics.
   * Returns retarding forces to apply in TractionMechanics.
   */
  step(dt, { carY, carV, carA, totalCarMass }) {
    const downSpeed = -carV; // positive when descending

    // 1. Otis Type F Governor Overspeed Detection (active in NORMAL and OVERSPEED_TEST)
    if (this.testMode !== 'BUFFER_TEST') {
      if (!this.govElectricalTripped && downSpeed >= this.elecTripSpeedMps) {
        this.govElectricalTripped = true;
      }
      if (!this.govMechanicalTripped && downSpeed >= this.mechTripSpeedMps) {
        this.govMechanicalTripped = true;
        this.fgcEngaged = true;
        this.fgcTripY = carY;
      }
    }

    // 2. Type B Flexible Guide Clamp (30 Simplex FGC) retarding force on T140-1/B rails
    // Calibrated with CWT balance so stopping distance from 600 fpm (3.048 m/s) is ~36–44 in
    // (squarely inside ASME A17.1 statutory 20–68 in window, avg deceleration ~0.48 g).
    let fgcForceUpN = 0;
    if (this.fgcEngaged) {
      if (this.fgcTripY !== null) {
        this.fgcStopDistanceM = Math.max(this.fgcStopDistanceM, Math.max(0, this.fgcTripY - carY));
      }
      if (downSpeed > 0.01) {
        fgcForceUpN = totalCarMass * G_STD * 0.85;
      }
    }

    // 3. Otis 2220 Spring-Return Oil Buffer (17 in stroke)
    let bufferForceUpN = 0;
    const rawComp = this.bufferContactY - carY;
    if (rawComp > 0) {
      if (this.bufferCompressionM === 0 && downSpeed > 0.1) {
        this.bufferStrikeSpeedMps = downSpeed;
      }
      this.bufferCompressionM = Math.min(this.bufferStrokeM, rawComp);
      if (this.bufferCompressionM >= this.bufferSwitchThresholdM) {
        this.bufferSwitchTripped = true;
      }
      // Orifice hydraulic damping (~0.85 g deceleration at 500–575 fpm) + internal return spring
      const springForce = totalCarMass * G_STD * (0.35 + 0.65 * (this.bufferCompressionM / this.bufferStrokeM));
      const orificeForce = downSpeed > 0 ? totalCarMass * 3.1 * downSpeed * downSpeed : 0;
      bufferForceUpN = springForce + orificeForce;

      const decelG = Math.max(0, carA / G_STD);
      if (decelG > this.bufferPeakG) {
        this.bufferPeakG = decelG;
      }
    } else if (this.bufferCompressionM > 0) {
      // Spring return smoothly extends plunger once car lifts off
      this.bufferCompressionM = Math.max(0, this.bufferCompressionM - 0.12 * dt);
      if (this.bufferCompressionM < this.bufferSwitchThresholdM * 0.5) {
        this.bufferSwitchTripped = false;
      }
    }

    return {
      fgcForceUpN,
      bufferForceUpN,
      safetyStringOpen: this.govElectricalTripped || this.fgcEngaged || this.bufferSwitchTripped,
    };
  }

  getState() {
    return {
      testMode: this.testMode,
      insCmdDir: this.insCmdDir,
      govElectricalTripped: this.govElectricalTripped,
      govMechanicalTripped: this.govMechanicalTripped,
      fgcEngaged: this.fgcEngaged,
      fgcStopDistanceM: this.fgcStopDistanceM,
      fgcStopDistanceIn: this.fgcStopDistanceM / IN_TO_M,
      bufferCompressionM: this.bufferCompressionM,
      bufferCompressionIn: this.bufferCompressionM / IN_TO_M,
      bufferSwitchTripped: this.bufferSwitchTripped,
      bufferPeakG: this.bufferPeakG,
      bufferStrikeFpm: this.bufferStrikeSpeedMps * MPS_TO_FPM,
      safetyStringOpen: this.govElectricalTripped || this.fgcEngaged || this.bufferSwitchTripped,
    };
  }
}
