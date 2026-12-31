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
 * Includes 2-stage Otis #72 brake picking/holding coil model and
 * independent governor rope velocity (clamped to zero when Type F jaws trip).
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

    this.passengerLoadKg = 0;
    this.carY = this.elevations.bottomFloorY;
    this.carV = 0;
    this.carA = 0;

    // 2-stage Otis #72 Brake (A-34-TM / 6912D): PICKING (full 115V) -> HOLDING (economy resistor) -> SETTING (leather dashpot) -> SET
    this.brakeOpenRatio = 0;
    this.brakeStage = 'SET'; // 'SET' | 'PICKING' | 'HOLDING' | 'SETTING'
    this.brakeCoilCurrentA = 0; // ~7.8 A pick, ~3.4 A hold
    this.brakePlungerStroke = 0; // 0 = extended (shoes clamped), 1 = pulled inward (shoes lifted)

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
  }

  setPassengerLoad(kg) {
    this.passengerLoadKg = Math.max(0, Math.min(this.ratedLoad * 1.25, kg));
  }

  getTotalCarMass() {
    return this.emptyCarMass + this.passengerLoadKg;
  }

  getDriveOmegaRadS() {
    const vRope = this.carV * this.ropingRatio;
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
      fgcForceUpN = 0,
      bufferForceUpN = 0,
      allowBufferTravel = false,
      govJawClamped = false,
    }
  ) {
    // 1. 2-Stage Otis #72 Brake Magnet & Leather-Washer Dashpot Dynamics
    if (brakeEnergized) {
      if (this.brakeOpenRatio < 0.94) {
        this.brakeStage = 'PICKING';
        // Full 115 V picking current rapidly pulls twin iron plungers inward
        this.brakeCoilCurrentA += (7.8 - this.brakeCoilCurrentA) * Math.min(1, dt * 18.0);
        this.brakeOpenRatio += (1 - this.brakeOpenRatio) * Math.min(1, dt * 10.5);
      } else {
        this.brakeStage = 'HOLDING';
        // Brake economy resistor cuts coil current to holding level (~3.4 A)
        this.brakeCoilCurrentA += (3.4 - this.brakeCoilCurrentA) * Math.min(1, dt * 12.0);
        this.brakeOpenRatio += (1 - this.brakeOpenRatio) * Math.min(1, dt * 6.0);
      }
    } else {
      this.brakeCoilCurrentA += (0 - this.brakeCoilCurrentA) * Math.min(1, dt * 22.0);
      // Leather washer dashpot damps the final 25% of shoe closure for smooth setting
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

    const totalCarMass = this.getTotalCarMass();
    const linearFactor = this.rDrive / this.ropingRatio;
    const effectiveInertia =
      this.armatureInertia + (totalCarMass + this.counterweightMass) * linearFactor * linearFactor;

    const gravForceUp = (this.counterweightMass - totalCarMass) * G_STD;
    const gravTorqueNm = gravForceUp * linearFactor;
    const safetyTorqueNm = (fgcForceUpN + bufferForceUpN) * linearFactor;

    const driveOmega = this.getDriveOmegaRadS();
    const viscousTorqueNm = -12.0 * driveOmega;

    const brakeClampFraction = 1 - this.brakeOpenRatio;
    const maxBrakeTorqueNm = 4200.0 * brakeClampFraction;

    let netTorque = emTorqueNm + gravTorqueNm + safetyTorqueNm + viscousTorqueNm;

    // Static hold when FGC wedges are locked on the T140-1/B rail and car reaches standstill
    if (fgcForceUpN > 0 && Math.abs(this.carV) < 0.04) {
      this.carV = 0;
      this.carA = 0;
      this.govJawClamped = Boolean(govJawClamped);
      this.governorRopeV = 0;
      return;
    }

    if (brakeClampFraction > 0.25) {
      if (Math.abs(driveOmega) < 0.04 && Math.abs(netTorque) <= maxBrakeTorqueNm) {
        this.carV = 0;
        this.carA = 0;
        this.govJawClamped = Boolean(govJawClamped);
        this.governorRopeV = 0;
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

    // Bottom limit:
    // - BUFFER_TEST allows full 17 in Otis 2220 compression down to solid stop (1.78 - 0.4318 = 1.348 m)
    // - NORMAL / INSPECTION enforces bottom normal terminal limit (L7S) 0.15 m below 1F sill
    const minY = allowBufferTravel
      ? this.elevations.pitFloorY + 1.348
      : this.elevations.bottomFloorY - 0.15;
    const maxY = this.elevations.topFloorY + 0.15;
    this.carY += this.carV * dt;
    if (this.carY < minY) {
      this.carY = minY;
      this.carV = Math.max(0, this.carV);
    } else if (this.carY > maxY) {
      this.carY = maxY;
      this.carV = Math.min(0, this.carV);
    }

    const dCar = this.carV * dt;
    const dRope = dCar * this.ropingRatio;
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
    return this.elevations.topFloorY + 1.2 - offset;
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
    };
  }
}
