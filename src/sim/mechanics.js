import {
  BUILDING_SPEC,
  computeBuildingElevations,
  MACHINE_72_SPEC,
  SAFETY_HOISTWAY_SPEC,
  CAR_LANDING_SPEC,
  computeDerivedKinematics,
} from '../specs/index.js';
import { G_STD, MPS_TO_FPM } from '../specs/units.js';

/**
 * 1-DOF Vertical Car / Counterweight & Otis #72 Traction Mechanics.
 * Includes 2-stage Otis #72 brake picking/holding coil model, independent governor rope
 * clamping, 6261C rail-joint spring impulse, pit compensating sheave float, and
 * anti-vibration rubber isolation pad compression under passenger load.
 * Strictly Three.js-independent.
 */
export class TractionMechanics {
  constructor() {
    this.elevations = computeBuildingElevations(BUILDING_SPEC);
    this.kin = computeDerivedKinematics();

    this.emptyCarMass = BUILDING_SPEC.emptyCarMass.value;
    this.ratedLoad = BUILDING_SPEC.ratedLoad.value;
    this.counterweightMass = this.kin.counterweightMassKg;
    this.ropingRatio = BUILDING_SPEC.ropingRatio.value; // 2 (2:1)

    this.rDrive = MACHINE_72_SPEC.driveSheaveDiameter.value / 2;
    this.rSec = MACHINE_72_SPEC.secondarySheaveDiameter.value / 2;
    this.rCrosshead = CAR_LANDING_SPEC.cab.crossheadSheaveDiameterEst.value / 2;
    this.rRoller = CAR_LANDING_SPEC.rollerGuides.wheelDiameterUS.value / 2;
    this.rGov = SAFETY_HOISTWAY_SPEC.governor.minSheavePitchDiameter6Strand.value / 2;

    this.armatureInertia = 42.0;

    // A-02 & A-12: Derive car & CWT oil buffer overtravel bounds directly from SSOT
    const buf = SAFETY_HOISTWAY_SPEC.oilBuffer;
    const bufferStrokeM = buf.minStroke500fpm.value;
    const carPlungerTopY =
      buf.pedestalHeightEst.value +
      buf.basePlateThicknessEst.value +
      buf.cylinderHeightEst.value +
      bufferStrokeM +
      buf.headThicknessEst.value;
    const carBufferContactY = this.elevations.pitFloorY + carPlungerTopY + buf.carStrikerBottomOffsetEst.value;
    this.bufferMinY = carBufferContactY - bufferStrokeM;

    const cwtPlungerTopY =
      buf.pedestalHeightEst.value +
      buf.basePlateThicknessEst.value +
      buf.cylinderHeightEst.value * buf.cwtBufferScaleEst.value +
      bufferStrokeM +
      buf.headThicknessEst.value;
    const cwtBufferContactY = this.elevations.pitFloorY + cwtPlungerTopY + buf.cwtStrikerBottomOffsetEst.value;
    this.cwtTopOffsetM = 1.2;
    this.bufferMaxY =
      this.elevations.bottomFloorY +
      (this.elevations.topFloorY + this.cwtTopOffsetM - (cwtBufferContactY - bufferStrokeM));

    this.passengerLoadKg = 0;
    this.carY = this.elevations.bottomFloorY;
    this.carV = 0;
    this.carA = 0;

    // 2-stage Otis #72 Brake (A-34-TM / 6912D): PICKING -> HOLDING -> SETTING -> SET
    this.brakeOpenRatio = 0;
    this.brakeStage = 'SET';
    this.brakeCoilCurrentA = 0;
    this.brakePlungerStroke = 0;
    this.brakeFullyOpenSwitch = false; // F-16: BS electrical interlock (true once shoes clear drum)

    // F-13: 8x19 Hoist rope elastic stretch & dead-end shackle spring deflection (2:1 roping)
    this.ropeE = MACHINE_72_SPEC.hoistRopeElasticModulus.value; // 65 GPa
    this.ropeAreaTotal = MACHINE_72_SPEC.hoistRopeTotalMetallicArea.value; // 6x 1/2 in metallic area
    this.ropeOverheadM = MACHINE_72_SPEC.hoistRopeOverheadLength.value; // 4.0 m
    this.shackleStiffnessTotal =
      MACHINE_72_SPEC.shackleSpringStiffnessPerRope.value * MACHINE_72_SPEC.hoistRopeCount.value;
    this.suspendedRopeLengthM =
      this.elevations.topFloorY - this.carY + this.ropeOverheadM;
    this.ropeStretchM = 0;
    this.shackleDeflectionM = 0;
    this.totalElasticDeflectionM = 0;

    this.driveSheaveAngleRad = 0;
    this.secondarySheaveAngleRad = 0;
    this.crossheadSheaveAngleRad = 0;
    this.rollerGuideAngleRad = 0;
    this.governorSheaveAngleRad = 0;
    this.governorRopeTravelM = 0;
    this.governorRopeV = 0;
    this.govJawClamped = false;
    this.flyballAngleRad = 0.08;
    this.ropeTravelM = 0;

    // F-17: Euler-Eytelwein double-wrap U-groove traction & rope slip
    this.grooveMuNominal = MACHINE_72_SPEC.grooveFrictionCoeff.value;
    this.grooveMu = this.grooveMuNominal;
    this.wrapAngleRad = MACHINE_72_SPEC.doubleWrapArcAngleRad.value;
    this.oilContaminated = false;
    this.tensionCarSideN = (this.emptyCarMass * G_STD) / 2;
    this.tensionCwtSideN = (this.counterweightMass * G_STD) / 2;
    this.tractionRatio = Math.max(this.tensionCarSideN, this.tensionCwtSideN) / Math.max(1, Math.min(this.tensionCarSideN, this.tensionCwtSideN));
    this.tractionLimit = Math.exp(this.grooveMu * this.wrapAngleRad);
    this.tractionSlipActive = false;
    this.ropeSlipVelMps = 0;
    this.ropeSlipDisplacementM = 0;
    this.driveSheaveOmegaRadS = 0;

    // Stage 2 Hoistway/Car subtle mechanical responses
    this.railJointImpulse = 0; // 6261C spring-arm deflection on 5.0 m ISO rail joints
    this.compSheaveFloatM = 0; // Pit compensating sheave vertical float on acceleration
    this.padCompressionM = 0; // Anti-vibration rubber pad deflection under passenger load
    this._lastJointIndex = Math.floor(this.carY / 5.0);
  }

  /**
   * Compute static 2:1 rope elastic stretch & shackle spring deflection for given elevation & load.
   */
  computeElasticDeflection(carY = this.carY, loadKg = this.passengerLoadKg) {
    const suspendedLen = Math.max(1.0, this.elevations.topFloorY - carY + this.ropeOverheadM);
    const loadForceN = loadKg * G_STD;
    // In 2:1 roping: car drops by (F/2)*L/(E*A_total) from rope + (F/4)/k_shackle from dead-end hitch springs
    const ropeStretchM = (loadForceN * suspendedLen) / (2 * this.ropeE * this.ropeAreaTotal);
    const shackleDeflectionM = loadForceN / (4 * this.shackleStiffnessTotal);
    return {
      suspendedLen,
      ropeStretchM,
      shackleDeflectionM,
      totalDeflectionM: ropeStretchM + shackleDeflectionM,
    };
  }

  setOilContamination(active) {
    this.oilContaminated = Boolean(active);
    this.grooveMu = this.oilContaminated ? this.grooveMuNominal * 0.25 : this.grooveMuNominal;
    this.tractionLimit = Math.exp(this.grooveMu * this.wrapAngleRad);
  }

  setPassengerLoad(kg) {
    this.passengerLoadKg = Math.max(0, Math.min(this.ratedLoad * 1.25, kg));
  }

  getTotalCarMass() {
    return this.emptyCarMass + this.passengerLoadKg;
  }

  getDriveOmegaRadS() {
    const vRope = this.carV * this.ropingRatio + this.ropeSlipVelMps;
    return vRope / this.rDrive;
  }

  /**
   * Advance mechanical state by fixed dt [s].
   */
  step(
    dt,
    {
      emTorqueNm,
      brakeEnergized,
      manualBrakeReleased = false,
      fgcForceUpN = 0,
      bufferForceUpN = 0,
      cwtBufferForceDownCarN = 0,
      allowBufferTravel = false,
      govJawClamped = false,
    }
  ) {
    // 0. Smooth anti-vibration rubber isolation pad compression under passenger load (0..14 mm)
    const targetPadComp = (this.passengerLoadKg / this.ratedLoad) * 0.014;
    this.padCompressionM += (targetPadComp - this.padCompressionM) * Math.min(1, dt * 8.0);

    // 0b. F-13: Dynamic 8x19 rope stretch & dead-end shackle spring response
    const elasticTarget = this.computeElasticDeflection(this.carY, this.passengerLoadKg);
    this.suspendedRopeLengthM = elasticTarget.suspendedLen;
    const prevTotalElastic = this.totalElasticDeflectionM;
    const elasticAlpha = Math.min(1, dt * 10.0);
    this.ropeStretchM += (elasticTarget.ropeStretchM - this.ropeStretchM) * elasticAlpha;
    this.shackleDeflectionM += (elasticTarget.shackleDeflectionM - this.shackleDeflectionM) * elasticAlpha;
    this.totalElasticDeflectionM = this.ropeStretchM + this.shackleDeflectionM;
    const dElastic = this.totalElasticDeflectionM - prevTotalElastic;

    // 1. 2-Stage Otis #72 Brake Magnet & Leather-Washer Dashpot Dynamics
    // A-05: Manual mechanical release lever lifts shoes without energizing the electrical solenoid coil
    const brakeLifted = brakeEnergized || manualBrakeReleased;
    if (brakeLifted) {
      if (this.brakeOpenRatio < 0.94) {
        this.brakeStage = 'PICKING';
        const targetI = brakeEnergized ? 7.8 : 0;
        this.brakeCoilCurrentA += (targetI - this.brakeCoilCurrentA) * Math.min(1, dt * 18.0);
        this.brakeOpenRatio += (1 - this.brakeOpenRatio) * Math.min(1, dt * 10.5);
      } else {
        this.brakeStage = 'HOLDING';
        const targetI = brakeEnergized ? 3.4 : 0;
        this.brakeCoilCurrentA += (targetI - this.brakeCoilCurrentA) * Math.min(1, dt * 12.0);
        this.brakeOpenRatio += (1 - this.brakeOpenRatio) * Math.min(1, dt * 6.0);
      }
    } else {
      this.brakeCoilCurrentA += (0 - this.brakeCoilCurrentA) * Math.min(1, dt * 22.0);
      const dropRate = this.brakeOpenRatio > 0.25 ? 15.0 : 8.5;
      this.brakeOpenRatio += (0 - this.brakeOpenRatio) * Math.min(1, dt * dropRate);
      if (this.brakeOpenRatio < 0.005) {
        this.brakeOpenRatio = 0;
        this.brakeStage = 'SET';
      } else {
        this.brakeStage = 'SETTING';
      }
    }
    this.brakePlungerStroke = this.brakeOpenRatio;
    this.brakeFullyOpenSwitch = this.brakeOpenRatio >= 0.85; // F-16: BS contact closes when shoes clear drum

    const totalCarMass = this.getTotalCarMass();
    const linearFactor = this.rDrive / this.ropingRatio;
    const effectiveInertia =
      this.armatureInertia + (totalCarMass + this.counterweightMass) * linearFactor * linearFactor;

    const gravForceUp = (this.counterweightMass - totalCarMass) * G_STD;
    const gravTorqueNm = gravForceUp * linearFactor;
    const safetyTorqueNm = (fgcForceUpN + bufferForceUpN - cwtBufferForceDownCarN) * linearFactor;

    const driveOmega = (this.carV * this.ropingRatio) / this.rDrive;
    const viscousTorqueNm = -12.0 * driveOmega;

    const brakeClampFraction = 1 - this.brakeOpenRatio;
    const maxBrakeTorqueNm = 4200.0 * brakeClampFraction;

    let netTorque = emTorqueNm + gravTorqueNm + safetyTorqueNm + viscousTorqueNm;

    // Decay transient impulse & compensating float even when stationary
    this.railJointImpulse *= Math.max(0, 1 - dt * 16.0);

    const updateStaticTensionsAndZeroOmega = () => {
      this.tensionCarSideN = Math.max(1, (totalCarMass * G_STD) / this.ropingRatio);
      this.tensionCwtSideN = Math.max(1, (this.counterweightMass * G_STD) / this.ropingRatio);
      const tHigh = Math.max(this.tensionCarSideN, this.tensionCwtSideN);
      const tLow = Math.min(this.tensionCarSideN, this.tensionCwtSideN);
      this.tractionRatio = tHigh / tLow;
      this.tractionLimit = Math.exp(this.grooveMu * this.wrapAngleRad);
      this.tractionSlipActive = false;
      this.ropeSlipVelMps = 0;
      this.driveSheaveOmegaRadS = 0;
    };

    // Static hold when FGC wedges are locked on the T140-1/B rail and car reaches standstill
    if (fgcForceUpN > 0 && Math.abs(this.carV) < 0.04) {
      this.carV = 0;
      this.carA = 0;
      this.govJawClamped = Boolean(govJawClamped);
      this.governorRopeV = 0;
      this.compSheaveFloatM += (0 - this.compSheaveFloatM) * Math.min(1, dt * 6.0);
      this.flyballAngleRad += (0.08 - this.flyballAngleRad) * Math.min(1, dt * 8);
      updateStaticTensionsAndZeroOmega();
      return;
    }

    if (brakeClampFraction > 0.25) {
      if (Math.abs(driveOmega) < 0.04 && Math.abs(netTorque) <= maxBrakeTorqueNm) {
        // F-13: Even with the drive sheave clamped by the #72 brake, rope stretch & shackle springs
        // deflect the cab vertically when passenger load changes at a floor!
        if (Math.abs(dElastic) > 1e-8) {
          this.carY -= dElastic;
        }
        this.carV = 0;
        this.carA = 0;
        this.govJawClamped = Boolean(govJawClamped);
        this.governorRopeV = 0;
        this.compSheaveFloatM += (0 - this.compSheaveFloatM) * Math.min(1, dt * 6.0);
        this.flyballAngleRad += (0.08 - this.flyballAngleRad) * Math.min(1, dt * 8);
        updateStaticTensionsAndZeroOmega();
        return;
      }
      const brakeSign = driveOmega !== 0 ? -Math.sign(driveOmega) : -Math.sign(netTorque);
      netTorque += brakeSign * maxBrakeTorqueNm;
    }

    const alphaDrive = netTorque / effectiveInertia;
    this.carA = alphaDrive * linearFactor;
    this.carV += this.carA * dt;

    // Clamp cleanly when FGC brings downward velocity to zero (no upward bounce from friction clamp)
    if (fgcForceUpN > 0 && this.carV > 0) {
      this.carV = 0;
      this.carA = 0;
    }

    const overtravelMargin = SAFETY_HOISTWAY_SPEC.limitsAndComp.finalLimitOffset.value + 0.05;
    const minY = allowBufferTravel
      ? this.bufferMinY
      : this.elevations.bottomFloorY - overtravelMargin;
    // When CWT buffer travel is allowed, car can overtravel upward until CWT buffer hits full 17 in stroke
    const maxY = allowBufferTravel
      ? this.bufferMaxY
      : this.elevations.topFloorY + overtravelMargin;
    this.carY += this.carV * dt;
    if (this.carY < minY) {
      this.carY = minY;
      this.carV = Math.max(0, this.carV);
    } else if (this.carY > maxY) {
      this.carY = maxY;
      this.carV = Math.min(0, this.carV);
    }

    // 6261C spring-loaded roller arm impulse when crossing each 5.0 m ISO guide rail joint
    const jointIdx = Math.floor(this.carY / 5.0);
    if (jointIdx !== this._lastJointIndex) {
      this._lastJointIndex = jointIdx;
      const speedFrac = Math.min(1.2, Math.abs(this.carV) / BUILDING_SPEC.ratedSpeed.value);
      this.railJointImpulse = (jointIdx % 2 === 0 ? 1 : -1) * speedFrac;
    }

    // Pit compensating sheave vertical float responds smoothly to vertical acceleration
    const targetFloat = Math.max(-0.035, Math.min(0.035, -this.carA * 0.022));
    this.compSheaveFloatM += (targetFloat - this.compSheaveFloatM) * Math.min(1, dt * 6.5);

    // F-17: Dynamic Euler-Eytelwein tension ratio T1/T2 vs e^(mu*theta) (2:1 roping)
    this.tensionCarSideN = Math.max(1, (totalCarMass * (G_STD + this.carA)) / this.ropingRatio);
    this.tensionCwtSideN = Math.max(1, (this.counterweightMass * (G_STD - this.carA)) / this.ropingRatio);
    const tHigh = Math.max(this.tensionCarSideN, this.tensionCwtSideN);
    const tLow = Math.min(this.tensionCarSideN, this.tensionCwtSideN);
    this.tractionRatio = tHigh / tLow;
    this.tractionLimit = Math.exp(this.grooveMu * this.wrapAngleRad);

    const dCar = this.carV * dt;
    let dRope = dCar * this.ropingRatio;
    if (this.tractionRatio > this.tractionLimit && Math.abs(this.carV) > 0.02) {
      this.tractionSlipActive = true;
      const excessRatio = this.tractionRatio - this.tractionLimit;
      const slipDir = this.tensionCwtSideN > this.tensionCarSideN ? 1 : -1;
      const targetSlipV = slipDir * Math.min(0.65, excessRatio * 0.45);
      this.ropeSlipVelMps += (targetSlipV - this.ropeSlipVelMps) * Math.min(1, dt * 8.0);
      this.ropeSlipDisplacementM += this.ropeSlipVelMps * dt;
      dRope += this.ropeSlipVelMps * dt;
    } else {
      this.tractionSlipActive = false;
      this.ropeSlipVelMps += (0 - this.ropeSlipVelMps) * Math.min(1, dt * 12.0);
    }
    this.driveSheaveOmegaRadS = (dRope / Math.max(1e-6, dt)) / this.rDrive;
    this.ropeTravelM += dRope;
    this.driveSheaveAngleRad += dRope / this.rDrive;
    this.secondarySheaveAngleRad += dRope / this.rSec;
    this.crossheadSheaveAngleRad += dCar / this.rCrosshead;
    this.rollerGuideAngleRad += dCar / this.rRoller;

    // Governor rope & Type F sheave stop immediately when mechanical jaws clamp the 3/8" rope
    this.govJawClamped = Boolean(govJawClamped);
    if (this.govJawClamped) {
      this.governorRopeV += (0 - this.governorRopeV) * Math.min(1, dt * 35.0);
      if (Math.abs(this.governorRopeV) < 0.01) this.governorRopeV = 0;
    } else {
      this.governorRopeV = this.carV;
    }
    const dGovRope = this.governorRopeV * dt;
    this.governorRopeTravelM += dGovRope;
    this.governorSheaveAngleRad += dGovRope / this.rGov;

    const speedFrac = Math.min(1.4, Math.abs(this.governorRopeV) / BUILDING_SPEC.ratedSpeed.value);
    const targetFlyball = 0.08 + 0.54 * speedFrac * speedFrac;
    this.flyballAngleRad += (targetFlyball - this.flyballAngleRad) * Math.min(1, dt * 8);
  }

  getCounterweightY() {
    const offset = this.carY - this.elevations.bottomFloorY;
    return this.elevations.topFloorY + this.cwtTopOffsetM - offset;
  }

  getState() {
    const driveOmega = this.getDriveOmegaRadS();
    const driveRpm = (driveOmega * 60) / (2 * Math.PI);
    const secRpm = driveRpm * (this.rDrive / this.rSec);
    const rollerRpm = ((this.carV / this.rRoller) * 60) / (2 * Math.PI);

    return {
      carY: this.carY,
      counterweightY: this.getCounterweightY(),
      carV: this.carV,
      carSpeedFpm: this.carV * MPS_TO_FPM,
      carA: this.carA,
      passengerLoadKg: this.passengerLoadKg,
      brakeOpenRatio: this.brakeOpenRatio,
      brakeStage: this.brakeStage,
      brakeCoilCurrentA: this.brakeCoilCurrentA,
      brakePlungerStroke: this.brakePlungerStroke,
      brakeFullyOpenSwitch: this.brakeFullyOpenSwitch,
      suspendedRopeLengthM: this.suspendedRopeLengthM,
      ropeStretchM: this.ropeStretchM,
      shackleDeflectionM: this.shackleDeflectionM,
      totalElasticDeflectionM: this.totalElasticDeflectionM,
      driveSheaveOmegaRadS: driveOmega,
      driveRpm,
      secondaryRpm: secRpm,
      rollerGuideRpm: rollerRpm,
      driveSheaveAngleRad: this.driveSheaveAngleRad,
      secondarySheaveAngleRad: this.secondarySheaveAngleRad,
      crossheadSheaveAngleRad: this.crossheadSheaveAngleRad,
      rollerGuideAngleRad: this.rollerGuideAngleRad,
      governorSheaveAngleRad: this.governorSheaveAngleRad,
      governorRopeTravelM: this.governorRopeTravelM,
      governorRopeV: this.governorRopeV,
      govJawClamped: this.govJawClamped,
      flyballAngleRad: this.flyballAngleRad,
      ropeTravelM: this.ropeTravelM,
      tensionCarSideN: this.tensionCarSideN,
      tensionCwtSideN: this.tensionCwtSideN,
      tractionRatio: this.tractionRatio,
      tractionLimit: this.tractionLimit,
      tractionSlipActive: this.tractionSlipActive,
      ropeSlipVelMps: this.ropeSlipVelMps,
      ropeSlipDisplacementM: this.ropeSlipDisplacementM,
      railJointImpulse: this.railJointImpulse,
      compSheaveFloatM: this.compSheaveFloatM,
      padCompressionM: this.padCompressionM,
    };
  }
}
