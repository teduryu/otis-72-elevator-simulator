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
 *
 * Couples Ward-Leonard electromagnetic shaft torque, #72 shoe brake torque,
 * gravitational imbalance (car + passenger load vs. counterweight),
 * and computes exact rotational kinematics for all sheaves & roller guides.
 */
export class TractionMechanics {
  constructor() {
    this.elevations = computeBuildingElevations(BUILDING_SPEC);
    this.kin = computeDerivedKinematics();

    this.emptyCarMass = BUILDING_SPEC.emptyCarMass.value;
    this.ratedLoad = BUILDING_SPEC.ratedLoad.value;
    this.counterweightMass = this.kin.counterweightMassKg;
    this.ropingRatio = BUILDING_SPEC.ropingRatio.value; // 2 (2:1)

    this.rDrive = MACHINE_72_SPEC.driveSheaveDiameter.value / 2; // 0.381 m (15 in)
    this.rSec = MACHINE_72_SPEC.secondarySheaveDiameter.value / 2; // 0.3556 m (14 in)
    this.rCrosshead = CAR_LANDING_SPEC.cab.crossheadSheaveDiameterEst.value / 2;
    this.rRoller = CAR_LANDING_SPEC.rollerGuides.wheelDiameterUS.value / 2;
    this.rGov = SAFETY_HOISTWAY_SPEC.governor.minSheavePitchDiameter6Strand.value / 2;

    // Effective rotational inertia reflected to the #72 drive sheave shaft [kg*m^2]
    // J_armature (~42 kg*m^2) + translating masses * (rDrive / ropingRatio)^2
    this.armatureInertia = 42.0;

    // Dynamic state (starts leveled at 1F)
    this.passengerLoadKg = 0;
    this.carY = this.elevations.bottomFloorY;
    this.carV = 0; // m/s (+ = UP)
    this.carA = 0; // m/s^2
    this.brakeOpenRatio = 0; // 0 (clamped) .. 1 (fully lifted)

    // Cumulative rotation angles [rad] & rope travel [m]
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

  getDriveOmegaRadS() {
    const vRope = this.carV * this.ropingRatio;
    return vRope / this.rDrive;
  }

  /**
   * Advance mechanical state by fixed dt [s].
   */
  step(dt, { emTorqueNm, brakeEnergized }) {
    // 1. Brake solenoid & spring shoe dynamics (fast lift ~0.12 s, fast drop ~0.08 s)
    const targetBrake = brakeEnergized ? 1 : 0;
    const rate = brakeEnergized ? 8.5 : 14.0;
    this.brakeOpenRatio += (targetBrake - this.brakeOpenRatio) * Math.min(1, dt * rate);

    const totalCarMass = this.emptyCarMass + this.passengerLoadKg;
    const linearFactor = this.rDrive / this.ropingRatio; // m of car travel per rad of #72 shaft
    const effectiveInertia =
      this.armatureInertia + (totalCarMass + this.counterweightMass) * linearFactor * linearFactor;

    // 2. Net gravitational torque on #72 shaft (+ = pulls car UP, i.e., CWT heavier than car)
    const gravForceUp = (this.counterweightMass - totalCarMass) * G_STD;
    const gravTorqueNm = gravForceUp * linearFactor;

    // 3. Mechanical friction + viscous drag
    const driveOmega = this.getDriveOmegaRadS();
    const viscousTorqueNm = -12.0 * driveOmega;

    // 4. Brake holding / retarding torque (Otis #72 dual 5.5" springs clamp firmly)
    const brakeClampFraction = 1 - this.brakeOpenRatio;
    const maxBrakeTorqueNm = 4200.0 * brakeClampFraction;

    let netTorque = emTorqueNm + gravTorqueNm + viscousTorqueNm;

    if (brakeClampFraction > 0.25) {
      if (Math.abs(driveOmega) < 0.04 && Math.abs(netTorque) <= maxBrakeTorqueNm) {
        // Static friction holds shaft dead still
        this.carV = 0;
        this.carA = 0;
        return;
      }
      const brakeSign = driveOmega !== 0 ? -Math.sign(driveOmega) : -Math.sign(netTorque);
      netTorque += brakeSign * maxBrakeTorqueNm;
    }

    const alphaDrive = netTorque / effectiveInertia; // rad/s^2
    this.carA = alphaDrive * linearFactor;
    this.carV += this.carA * dt;

    // Hard clamp at pit buffer / overhead limits for Phase 1 safety
    const minY = this.elevations.pitFloorY + 0.5;
    const maxY = this.elevations.topFloorY + 0.6;
    this.carY += this.carV * dt;
    if (this.carY < minY) {
      this.carY = minY;
      this.carV = Math.max(0, this.carV);
    } else if (this.carY > maxY) {
      this.carY = maxY;
      this.carV = Math.min(0, this.carV);
    }

    // 5. Update exact coupled rotational kinematics
    const dCar = this.carV * dt;
    const dRope = dCar * this.ropingRatio;
    this.ropeTravelM += dRope;
    this.driveSheaveAngleRad += dRope / this.rDrive;
    this.secondarySheaveAngleRad += dRope / this.rSec;
    this.crossheadSheaveAngleRad += dCar / this.rCrosshead;
    this.rollerGuideAngleRad += dCar / this.rRoller;
    this.governorSheaveAngleRad += dCar / this.rGov;

    // Type F flyball centrifugal opening angle (0.08 rad at rest -> ~0.62 rad at 500 fpm)
    const speedFrac = Math.min(1.4, Math.abs(this.carV) / BUILDING_SPEC.ratedSpeed.value);
    const targetFlyball = 0.08 + 0.54 * speedFrac * speedFrac;
    this.flyballAngleRad += (targetFlyball - this.flyballAngleRad) * Math.min(1, dt * 8);
  }

  getCounterweightY() {
    // Counterweight travels inversely to car across hoistway travel
    const offset = this.carY - this.elevations.bottomFloorY;
    return this.elevations.topFloorY - offset;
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
