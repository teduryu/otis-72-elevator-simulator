import { SAFETY_HOISTWAY_SPEC, BUILDING_SPEC, computeBuildingElevations } from '../specs/index.js';
import { G_STD, MPS_TO_FPM, IN_TO_M } from '../specs/units.js';

/**
 * Headless Safety Device & Sandbox Test Model (500 fpm / 2.54 m/s class):
 * - Otis Type F Overspeed Governor (563 fpm bidirectional electrical OS trip, 600 fpm downward mechanical jaw trip)
 * - Otis Type B Flexible Guide Clamp (30 Simplex FGC) — releasing carrier (300 lb) -> lift rod ->
 *   independent Safety Operated Switch (SOS) -> wedge clamp + sync shaft + rail friction sparks
 * - Twin Otis 2220 Spring-Return Oil Buffers (Car & Counterweight) — dynamic contact height,
 *   17 in stroke, viscous orifice return (<= 90 s), latched 3 in safety switches, ASME 24 in runby check
 * - Upper & Lower L7S Final Limit Switches (SSOT 0.3 m) + 1LS / 2LS Normal Terminal Slowdown Switches (SSOT 3.5 m)
 * - Pit Stop Switch, 6850BJ Slack Tape Switch (TS), Compensating Sheave Switch & Governor Tension Sheave Switch
 * - Top-of-Car Inspection Mode (INS) at ~75–100 fpm (< 150 fpm statutory limit)
 *
 * Strictly Three.js-independent.
 */
export class SafetySystem {
  constructor() {
    const gov = SAFETY_HOISTWAY_SPEC.governor;
    const fgc = SAFETY_HOISTWAY_SPEC.carSafety;
    const buf = SAFETY_HOISTWAY_SPEC.oilBuffer;
    const lim = SAFETY_HOISTWAY_SPEC.limitsAndComp;
    const elev = computeBuildingElevations(BUILDING_SPEC);

    this.elecTripSpeedMps = gov.electricalTripSpeedMax.value; // 563 fpm (2.86 m/s)
    this.mechTripSpeedMps = gov.nominalTripSpeedSet.value; // 600 fpm (3.048 m/s)
    this.releasingCarrierMaxForceN = fgc.releasingCarrierMaxForce.value; // 300 lb (~1334.5 N)

    this.bufferStrokeM = buf.minStroke500fpm.value; // 17 in (0.4318 m)
    this.bufferSwitchThresholdM = buf.bufferSwitchTriggerCompression.value; // 3 in (0.0762 m)
    this.bufferReturnTauS = 6.5; // Viscous orifice return time constant (full return << 90 s statutory max)
    this.bottomRunbyMaxM = buf.bottomRunbyMax.value; // 24 in (0.6096 m)

    // F-08: Dynamic geometric contact Y derived directly from SSOT pit buffer dimensions
    const carPlungerTopY =
      buf.pedestalHeightEst.value +
      buf.basePlateThicknessEst.value +
      buf.cylinderHeightEst.value +
      this.bufferStrokeM +
      buf.headThicknessEst.value;
    this.bufferContactY = elev.pitFloorY + carPlungerTopY + buf.carStrikerBottomOffsetEst.value;

    // F-07: Dynamic Counterweight buffer contact Y (in counterweightY coordinates)
    const cwtPlungerTopY =
      buf.pedestalHeightEst.value +
      buf.basePlateThicknessEst.value +
      buf.cylinderHeightEst.value * buf.cwtBufferScaleEst.value +
      this.bufferStrokeM +
      buf.headThicknessEst.value;
    this.cwtBufferContactY = elev.pitFloorY + cwtPlungerTopY + buf.cwtStrikerBottomOffsetEst.value;

    this.bottomFloorY = elev.bottomFloorY;
    this.topFloorY = elev.topFloorY;

    // F-01 / F-06: SSOT L7S final limit & 1LS/2LS normal terminal slowdown thresholds
    this.finalLimitOffsetM = lim.finalLimitOffset.value; // 0.3 m
    this.normalSlowdownDistM = lim.normalSlowdownDistance.value; // 3.5 m
    this.lowerFinalLimitY = elev.bottomFloorY - this.finalLimitOffsetM;
    this.upperFinalLimitY = elev.topFloorY + this.finalLimitOffsetM;

    this.reset();
  }

  reset() {
    this.testMode = 'NORMAL'; // 'NORMAL' | 'OVERSPEED_TEST' | 'BUFFER_TEST' | 'CWT_BUFFER_TEST' | 'INSPECTION'
    this.insCmdDir = 0; // +1 UP, -1 DOWN, 0 STOP
    this.pitStopOpen = false;

    // F-05: Pit compensating sheave, governor tension sheave, and 6850BJ slack tape switches
    this.compSheaveSwitchOpen = false;
    this.govTensionSwitchOpen = false;
    this.slackTapeSwitchOpen = false;
    this.limits1LS2LSFault = false; // F-27: fault injection disabling 1LS/2LS normal terminal slowdown
    this.recoveryStage = 'NONE'; // F-28: 'NONE' | 'WEDGE_RELEASE_NEEDED' | 'GOV_RESET_NEEDED'
    this._fgcLockY = null;

    // Type F Governor & Type B FGC actuation chain state (F-09)
    this.govElectricalTripped = false;
    this.govOverspeedDir = 0; // +1 UP overspeed, -1 DOWN overspeed, 0 none
    this.govMechanicalTripped = false;
    this.fgcStage = 'RETRACTED'; // 'RETRACTED' | 'CARRIER_RELEASE' | 'LIFT_ROD' | 'WEDGE_CLAMPED'
    this.fgcCarrierForceN = 0;
    this.fgcLiftRodProgress = 0;
    this.sosTripped = false; // Independent Safety Operated Switch (SOS)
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

    // Car Otis 2220 Oil Buffer state (F-08)
    this.bufferCompressionM = 0;
    this.bufferSwitchTripped = false;
    this.bufferPeakG = 0;
    this.bufferStrikeSpeedMps = 0;

    // Counterweight Otis 2220 Oil Buffer state (F-07)
    this.cwtBufferCompressionM = 0;
    this.cwtBufferSwitchTripped = false;
    this.cwtBufferPeakG = 0;
    this.cwtBufferStrikeSpeedMps = 0;
    this.cwtBottomRunbyM = 0;
  }

  startAuthenticFgcRecovery(carY) {
    this.testMode = 'INSPECTION';
    this.insCmdDir = 0;
    this._fgcLockY = carY;
    this.recoveryStage = this.fgcEngaged ? 'WEDGE_RELEASE_NEEDED' : (this.govMechanicalTripped ? 'GOV_RESET_NEEDED' : 'NONE');
  }

  resetGovernorManual() {
    if (this.fgcEngaged) return false; // Must lift car upward on INS to release FGC wedges first
    this.govMechanicalTripped = false;
    this.govElectricalTripped = false;
    this.govOverspeedDir = 0;
    this.fgcTripY = null;
    this.fgcStopDistanceM = 0;
    this.recoveryStage = 'NONE';
    this._fgcLockY = null;
    return true;
  }

    setTestMode(mode) {
    this.reset();
    this.testMode = mode;
  }

  /**
   * Evaluate governor trip, Type B FGC actuation chain & clamping force, L7S/1LS/2LS limits,
   * pit/tension/TS switches, and Car + Counterweight Otis 2220 oil buffer dynamics.
   */
  step(dt, { carY, carV, carA, totalCarMass, counterweightY = null, counterweightMass = 0, slackTapeSwitchOpen = false }) {
    const downSpeed = -carV; // positive when car descending
    const upSpeed = carV; // positive when car ascending (CWT descending)
    const absSpeed = Math.abs(carV);
    this.slackTapeSwitchOpen = Boolean(slackTapeSwitchOpen);

    // 1. Otis Type F Governor Overspeed Detection (inactive only during intentional buffer strike tests)
    const isBufferSandbox = this.testMode === 'BUFFER_TEST' || this.testMode === 'CWT_BUFFER_TEST';
    if (!isBufferSandbox) {
      if (!this.govElectricalTripped && absSpeed >= this.elecTripSpeedMps) {
        this.govElectricalTripped = true;
        this.govOverspeedDir = carV >= 0 ? 1 : -1;
      }
      if (!this.govMechanicalTripped && downSpeed >= this.mechTripSpeedMps) {
        this.govMechanicalTripped = true;
        this.fgcTripY = carY;
        this.fgcStage = 'CARRIER_RELEASE';
      }
    }

    // 2. F-09: Type B FGC (30 Simplex) Actuation Chain:
    //    Governor jaw clamp -> Releasing Carrier (<=300 lb) -> Lift Rod -> SOS trip -> Wedge Clamp on T140-1/B rails
    // F-28: Authentic recovery — creeping car upward >= 0.08 m in INSPECTION frees Type B FGC wedges
    const recoveringWedgesUp =
      this.recoveryStage === 'WEDGE_RELEASE_NEEDED' && this.testMode === 'INSPECTION' && this.insCmdDir > 0;
    if (this.fgcEngaged && recoveringWedgesUp) {
      if (this._fgcLockY === null) this._fgcLockY = carY;
      if (carY >= this._fgcLockY + 0.08) {
        this.fgcEngaged = false;
        this.fgcStage = 'RETRACTED';
        this.fgcClampProgress = 0;
        this.fgcLiftRodProgress = 0;
        this.fgcCarrierForceN = 0;
        this.sosTripped = false;
        this.fgcSparkIntensity = 0;
        this.recoveryStage = this.govMechanicalTripped ? 'GOV_RESET_NEEDED' : 'NONE';
      }
    }

    let fgcForceUpN = 0;
    if (this.govMechanicalTripped && this.recoveryStage !== 'GOV_RESET_NEEDED' && !recoveringWedgesUp) {
      if (this.fgcTripY !== null) {
        this.fgcStopDistanceM = Math.max(this.fgcStopDistanceM, Math.max(0, this.fgcTripY - carY));
      }

      if (this.fgcStage === 'CARRIER_RELEASE') {
        // Rope tension ramps to releasing carrier threshold within ~0.025 s
        this.fgcCarrierForceN = Math.min(
          this.releasingCarrierMaxForceN,
          this.fgcCarrierForceN + (this.releasingCarrierMaxForceN / 0.025) * dt
        );
        if (this.fgcCarrierForceN >= this.releasingCarrierMaxForceN) {
          this.fgcStage = 'LIFT_ROD';
        }
      }

      if (this.fgcStage === 'LIFT_ROD') {
        // Lift rod pulls up safety operating lever (~0.045 s), tripping independent SOS at 40% stroke
        this.fgcLiftRodProgress = Math.min(1, this.fgcLiftRodProgress + dt / 0.045);
        if (this.fgcLiftRodProgress >= 0.4) {
          this.sosTripped = true;
        }
        if (this.fgcLiftRodProgress >= 1) {
          this.fgcStage = 'WEDGE_CLAMPED';
          this.fgcEngaged = true;
        }
      }

      if (this.fgcStage === 'WEDGE_CLAMPED' || this.fgcEngaged) {
        this.fgcEngaged = true;
        this.sosTripped = true;
        this.fgcLiftRodProgress = 1;
        this.fgcClampProgress = Math.min(1, this.fgcClampProgress + dt * 11.0);
        this.fgcSyncShaftAngleRad = this.fgcClampProgress * Math.PI * 1.35;
        if (downSpeed > 0.01) {
          // Spring-loaded constant retardation (~0.85 g, within ASME 0.3 g - 1.0 g & 20-68 in slide distance)
          fgcForceUpN = totalCarMass * G_STD * 0.85 * Math.max(0.25, this.fgcClampProgress);
          this.fgcSparkIntensity = downSpeed > 0.15 ? this.fgcClampProgress * Math.min(1, downSpeed / 1.8) : 0;
        } else {
          this.fgcSparkIntensity = 0;
        }
      }
    } else if (recoveringWedgesUp && this.fgcEngaged) {
      // A-08: Hold WEDGE_CLAMPED state while creeping upward until +0.08 m release completes
      this.fgcStage = 'WEDGE_CLAMPED';
      this.fgcSparkIntensity = 0;
    } else {
      this.fgcStage = 'RETRACTED';
      this.fgcCarrierForceN = 0;
      this.fgcLiftRodProgress = Math.max(0, this.fgcLiftRodProgress - dt * 8.0);
      this.fgcClampProgress = Math.max(0, this.fgcClampProgress - dt * 6.0);
      this.fgcSyncShaftAngleRad = this.fgcClampProgress * Math.PI * 1.35;
      this.fgcSparkIntensity = 0;
    }

    // 3. F-01 / F-06: L7S Final Limit Switches (0.3 m) & 1LS / 2LS Normal Terminal Slowdown Switches (3.5 m)
    this.lowerFinalLimitTripped = carY <= this.lowerFinalLimitY;
    this.upperFinalLimitTripped = carY >= this.upperFinalLimitY;
    this.normalLimit1LS = !this.limits1LS2LSFault && carY <= this.bottomFloorY + this.normalSlowdownDistM;
    this.normalLimit2LS = !this.limits1LS2LSFault && carY >= this.topFloorY - this.normalSlowdownDistM;

    // 4. F-08: Car Otis 2220 Spring-Return Oil Buffer (17 in stroke, viscous return, latched 3 in switch)
    let bufferForceUpN = 0;
    const rawComp = this.bufferContactY - carY;
    if (rawComp > 0) {
      if (this.bufferCompressionM === 0 && downSpeed > 0.1) {
        this.bufferStrikeSpeedMps = downSpeed;
      }
      this.bufferCompressionM = Math.min(this.bufferStrokeM, rawComp);
      if (this.bufferCompressionM >= this.bufferSwitchThresholdM) {
        this.bufferSwitchTripped = true; // Latched until manual reset()
      }
      const springForce = totalCarMass * G_STD * (0.35 + 0.65 * (this.bufferCompressionM / this.bufferStrokeM));
      const orificeForce = downSpeed > 0 ? totalCarMass * 3.1 * downSpeed * downSpeed : 0;
      bufferForceUpN = springForce + orificeForce;

      const decelG = Math.max(0, carA / G_STD);
      if (decelG > this.bufferPeakG) {
        this.bufferPeakG = decelG;
      }
    } else if (this.bufferCompressionM > 0) {
      // Viscous exponential orifice spring-return (smooth extension well within <= 90 s statutory limit)
      this.bufferCompressionM *= Math.exp(-dt / this.bufferReturnTauS);
      if (this.bufferCompressionM < 0.001) {
        this.bufferCompressionM = 0;
      }
    }

    // 5. F-07: Counterweight Otis 2220 Oil Buffer (collision on upward car overtravel, latched 3 in switch)
    let cwtBufferForceDownCarN = 0;
    if (counterweightY !== null) {
      this.cwtBottomRunbyM = Math.max(0, counterweightY - this.cwtBufferContactY);
      const rawCwtComp = this.cwtBufferContactY - counterweightY;
      if (rawCwtComp > 0) {
        if (this.cwtBufferCompressionM === 0 && upSpeed > 0.1) {
          this.cwtBufferStrikeSpeedMps = upSpeed;
        }
        this.cwtBufferCompressionM = Math.min(this.bufferStrokeM, rawCwtComp);
        if (this.cwtBufferCompressionM >= this.bufferSwitchThresholdM) {
          this.cwtBufferSwitchTripped = true; // Latched until manual reset()
        }
        const effMass = counterweightMass > 0 ? counterweightMass : totalCarMass;
        const springForce = effMass * G_STD * (0.35 + 0.65 * (this.cwtBufferCompressionM / this.bufferStrokeM));
        const orificeForce = upSpeed > 0 ? effMass * 3.1 * upSpeed * upSpeed : 0;
        // Upward retarding force on counterweight translates to downward retarding force on car
        cwtBufferForceDownCarN = springForce + orificeForce;

        const decelG = Math.max(0, -carA / G_STD);
        if (decelG > this.cwtBufferPeakG) {
          this.cwtBufferPeakG = decelG;
        }
      } else if (this.cwtBufferCompressionM > 0) {
        this.cwtBufferCompressionM *= Math.exp(-dt / this.bufferReturnTauS);
        if (this.cwtBufferCompressionM < 0.001) {
          this.cwtBufferCompressionM = 0;
        }
      }
    }

    const safetyStringOpen = this._isSafetyStringOpen();

    return {
      fgcForceUpN,
      bufferForceUpN,
      cwtBufferForceDownCarN,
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
      this.sosTripped ||
      this.fgcEngaged ||
      this.bufferSwitchTripped ||
      this.cwtBufferSwitchTripped ||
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
      limits1LS2LSFault: this.limits1LS2LSFault,
      recoveryStage: this.recoveryStage,
      slackTapeSwitchOpen: this.slackTapeSwitchOpen,
      govElectricalTripped: this.govElectricalTripped,
      govOverspeedDir: this.govOverspeedDir,
      govMechanicalTripped: this.govMechanicalTripped,
      fgcStage: this.fgcStage,
      fgcCarrierForceN: this.fgcCarrierForceN,
      fgcLiftRodProgress: this.fgcLiftRodProgress,
      sosTripped: this.sosTripped,
      fgcEngaged: this.fgcEngaged,
      fgcClampProgress: this.fgcClampProgress,
      fgcSyncShaftAngleRad: this.fgcSyncShaftAngleRad,
      fgcSparkIntensity: this.fgcSparkIntensity,
      fgcStopDistanceM: this.fgcStopDistanceM,
      fgcStopDistanceIn: this.fgcStopDistanceM / IN_TO_M,
      finalLimitOffsetM: this.finalLimitOffsetM,
      normalSlowdownDistM: this.normalSlowdownDistM,
      lowerFinalLimitY: this.lowerFinalLimitY,
      upperFinalLimitY: this.upperFinalLimitY,
      lowerFinalLimitTripped: this.lowerFinalLimitTripped,
      upperFinalLimitTripped: this.upperFinalLimitTripped,
      normalLimit1LS: this.normalLimit1LS,
      normalLimit2LS: this.normalLimit2LS,
      bufferContactY: this.bufferContactY,
      bufferCompressionM: this.bufferCompressionM,
      bufferCompressionIn: this.bufferCompressionM / IN_TO_M,
      bufferSwitchTripped: this.bufferSwitchTripped,
      bufferPeakG: this.bufferPeakG,
      bufferStrikeFpm: this.bufferStrikeSpeedMps * MPS_TO_FPM,
      cwtBufferContactY: this.cwtBufferContactY,
      cwtBufferCompressionM: this.cwtBufferCompressionM,
      cwtBufferCompressionIn: this.cwtBufferCompressionM / IN_TO_M,
      cwtBufferSwitchTripped: this.cwtBufferSwitchTripped,
      cwtBufferPeakG: this.cwtBufferPeakG,
      cwtBufferStrikeFpm: this.cwtBufferStrikeSpeedMps * MPS_TO_FPM,
      cwtBottomRunbyM: this.cwtBottomRunbyM,
      safetyStringOpen,
    };
  }
}
