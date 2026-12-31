import { SAFETY_HOISTWAY_SPEC, BUILDING_SPEC, computeBuildingElevations } from '../specs/index.js';
import { G_STD, MPS_TO_FPM, IN_TO_M } from '../specs/units.js';

/**
 * Headless Safety Device & Sandbox Test Model (500 fpm / 2.54 m/s class):
 * - Otis Type F Overspeed Governor (563 fpm bidirectional electrical OS trip, 600 fpm downward mechanical jaw trip)
 * - Otis Type B Flexible Guide Clamp (30 Simplex FGC) — mechanical wedge clamp + sync shaft + rail friction sparks
 * - Otis 2220 Spring-Return Oil Buffer — 17 in stroke, <= 1.0 g avg retardation, 3 in switch
 * - Upper & Lower L7S Final Limit Switches (SSOT finalLimitOffset = 0.3 m) + 1LS / 2LS Normal Terminal Slowdown Switches
 * - Pit Stop Switch, 6850BJ Slack Tape Switch (TS), Compensating Sheave Switch & Governor Tension Sheave Switch
 * - Top-of-Car Inspection Mode (INS) at ~75–100 fpm (< 150 fpm statutory limit)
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

    // Exact geometric contact Y:
    // Otis 2220 plunger head top (0.34 pier + 0.03 base + 0.56 cyl + 0.4318 stroke + 0.045 head = 1.4068 m)
    // + Car striker plate bottom offset (0.3725 m below carY) = 1.7793 m -> 1.78 m
    this.bufferContactY = elev.pitFloorY + 1.78;
    this.bottomFloorY = elev.bottomFloorY;
    this.topFloorY = elev.topFloorY;

    // F-01: SSOT L7S final limit trip thresholds derived directly from SAFETY_HOISTWAY_SPEC (0.3 m / 12 in)
    this.finalLimitOffsetM = SAFETY_HOISTWAY_SPEC.limitsAndComp.finalLimitOffset.value;
    this.lowerFinalLimitY = elev.bottomFloorY - this.finalLimitOffsetM;
    this.upperFinalLimitY = elev.topFloorY + this.finalLimitOffsetM;

    this.reset();
  }

  reset() {
    this.testMode = 'NORMAL'; // 'NORMAL' | 'OVERSPEED_TEST' | 'BUFFER_TEST' | 'INSPECTION'
    this.insCmdDir = 0; // +1 UP, -1 DOWN, 0 STOP
    this.pitStopOpen = false;

    // F-05: Pit compensating sheave, governor tension sheave, and 6850BJ slack tape switches
    this.compSheaveSwitchOpen = false;
    this.govTensionSwitchOpen = false;
    this.slackTapeSwitchOpen = false;

    // Type F Governor & Type B FGC state
    this.govElectricalTripped = false;
    this.govOverspeedDir = 0; // +1 UP overspeed, -1 DOWN overspeed, 0 none
    this.govMechanicalTripped = false;
    this.fgcEngaged = false;
    this.fgcTripY = null;
    this.fgcStopDistanceM = 0;
    this.fgcClampProgress = 0; // 0 = retracted, 1 = wedges fully clamped on T140-1/B rail
    this.fgcSyncShaftAngleRad = 0;
    this.fgcSparkIntensity = 0;

    // L7S Final Limits & 1LS/2LS Normal Terminal Slowdown Switches
    this.lowerFinalLimitTripped = false;
    this.upperFinalLimitTripped = false;
    this.normalLimit1LS = false;
    this.normalLimit2LS = false;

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
   * Evaluate governor trip, Type B FGC clamping force, L7S limits, pit stop switch,
   * tension/slack switches, and Otis 2220 oil buffer dynamics. Returns retarding forces for TractionMechanics.
   */
  step(dt, { carY, carV, carA, totalCarMass, slackTapeSwitchOpen = false }) {
    const downSpeed = -carV; // positive when descending
    const absSpeed = Math.abs(carV); // bidirectional speed for electrical OS switch
    this.slackTapeSwitchOpen = Boolean(slackTapeSwitchOpen);

    // 1. Otis Type F Governor Overspeed Detection (active in NORMAL and OVERSPEED_TEST)
    if (this.testMode !== 'BUFFER_TEST') {
      // F-04: Electrical OS switch trips on overspeed in EITHER direction (upward empty-car or downward)
      if (!this.govElectricalTripped && absSpeed >= this.elecTripSpeedMps) {
        this.govElectricalTripped = true;
        this.govOverspeedDir = carV >= 0 ? 1 : -1;
      }
      // Mechanical rope-grip jaws & Type B FGC engage on downward overspeed
      if (!this.govMechanicalTripped && downSpeed >= this.mechTripSpeedMps) {
        this.govMechanicalTripped = true;
        this.fgcEngaged = true;
        this.fgcTripY = carY;
      }
    }

    // 2. Type B Flexible Guide Clamp (30 Simplex FGC) wedge mechanism & retarding force on T140-1/B rails
    let fgcForceUpN = 0;
    if (this.fgcEngaged) {
      if (this.fgcTripY !== null) {
        this.fgcStopDistanceM = Math.max(this.fgcStopDistanceM, Math.max(0, this.fgcTripY - carY));
      }
      // Governor rope pull rotates safety drum / sync shaft, driving wedges into rail blade within ~0.12 s
      this.fgcClampProgress = Math.min(1, this.fgcClampProgress + dt * 9.5);
      this.fgcSyncShaftAngleRad = this.fgcClampProgress * Math.PI * 1.35;
      if (downSpeed > 0.01) {
        fgcForceUpN = totalCarMass * G_STD * 0.85;
        this.fgcSparkIntensity = downSpeed > 0.15 ? this.fgcClampProgress * Math.min(1, downSpeed / 1.8) : 0;
      } else {
        this.fgcSparkIntensity = 0;
      }
    } else {
      this.fgcClampProgress = Math.max(0, this.fgcClampProgress - dt * 6.0);
      this.fgcSyncShaftAngleRad = this.fgcClampProgress * Math.PI * 1.35;
      this.fgcSparkIntensity = 0;
    }

    // 3. L7S Final Limit Switches (SSOT) & 1LS / 2LS Normal Terminal Slowdown Switches
    this.lowerFinalLimitTripped = carY <= this.lowerFinalLimitY;
    this.upperFinalLimitTripped = carY >= this.upperFinalLimitY;
    this.normalLimit1LS = carY <= this.bottomFloorY + 1.25;
    this.normalLimit2LS = carY >= this.topFloorY - 1.25;

    // 4. Otis 2220 Spring-Return Oil Buffer (17 in stroke)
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
      // Orifice hydraulic damping + internal return spring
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

    const safetyStringOpen = this._isSafetyStringOpen();

    return {
      fgcForceUpN,
      bufferForceUpN,
      safetyStringOpen,
    };
  }

  _isSafetyStringOpen() {
    return (
      this.pitStopOpen ||
      this.compSheaveSwitchOpen ||
      this.govTensionSwitchOpen ||
      this.slackTapeSwitchOpen ||
      this.govElectricalTripped ||
      this.fgcEngaged ||
      this.bufferSwitchTripped ||
      this.lowerFinalLimitTripped ||
      this.upperFinalLimitTripped
    );
  }

  getState() {
    const safetyStringOpen = this._isSafetyStringOpen();

    return {
      testMode: this.testMode,
      insCmdDir: this.insCmdDir,
      pitStopOpen: this.pitStopOpen,
      compSheaveSwitchOpen: this.compSheaveSwitchOpen,
      govTensionSwitchOpen: this.govTensionSwitchOpen,
      slackTapeSwitchOpen: this.slackTapeSwitchOpen,
      govElectricalTripped: this.govElectricalTripped,
      govOverspeedDir: this.govOverspeedDir,
      govMechanicalTripped: this.govMechanicalTripped,
      fgcEngaged: this.fgcEngaged,
      fgcClampProgress: this.fgcClampProgress,
      fgcSyncShaftAngleRad: this.fgcSyncShaftAngleRad,
      fgcSparkIntensity: this.fgcSparkIntensity,
      fgcStopDistanceM: this.fgcStopDistanceM,
      fgcStopDistanceIn: this.fgcStopDistanceM / IN_TO_M,
      finalLimitOffsetM: this.finalLimitOffsetM,
      lowerFinalLimitY: this.lowerFinalLimitY,
      upperFinalLimitY: this.upperFinalLimitY,
      lowerFinalLimitTripped: this.lowerFinalLimitTripped,
      upperFinalLimitTripped: this.upperFinalLimitTripped,
      normalLimit1LS: this.normalLimit1LS,
      normalLimit2LS: this.normalLimit2LS,
      bufferCompressionM: this.bufferCompressionM,
      bufferCompressionIn: this.bufferCompressionM / IN_TO_M,
      bufferSwitchTripped: this.bufferSwitchTripped,
      bufferPeakG: this.bufferPeakG,
      bufferStrikeFpm: this.bufferStrikeSpeedMps * MPS_TO_FPM,
      safetyStringOpen,
    };
  }
}
