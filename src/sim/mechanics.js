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
    this.brakeOpenRatio = 0;

    this.driveSheaveAngleRad = 0;
    this.secondarySheaveAngleRad = 0;
    this.crossheadSheaveAngleRad = 0;
    this.rollerGuideAngleRad = 0;
    this.governorSheaveAngleRad = 0;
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
  step(dt, { emTorqueNm, brakeEnergized, fgcForceUpN = 0, bufferForceUpN = 0, allowBufferTravel = false }) {
    const targetBrake = brakeEnergized ? 1 : 0;
    const rate = brakeEnergized ? 8.5 : 14.0;
    this.brakeOpenRatio += (targetBrake - this.brakeOpenRatio) * Math.min(1, dt * rate);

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
      return;
    }

    if (brakeClampFraction > 0.25) {
      if (Math.abs(driveOmega) < 0.04 && Math.abs(netTorque) <= maxBrakeTorqueNm) {
        this.carV = 0;
        this.carA = 0;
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
    this.governorSheaveAngleRad += dCar / this.rGov;

    const speedFrac = Math.min(1.4, Math.abs(this.carV) / BUILDING_SPEC.ratedSpeed.value);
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
      driveRpm,
      secondaryRpm: secRpm,
      rollerGuideRpm: rollerRpm,
      driveSheaveAngleRad: this.driveSheaveAngleRad,
      secondarySheaveAngleRad: this.secondarySheaveAngleRad,
      crossheadSheaveAngleRad: this.crossheadSheaveAngleRad,
      rollerGuideAngleRad: this.rollerGuideAngleRad,
      governorSheaveAngleRad: this.governorSheaveAngleRad,
      flyballAngleRad: this.flyballAngleRad,
      ropeTravelM: this.ropeTravelM,
    };
  }
}
