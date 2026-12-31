import { BUILDING_SPEC, computeBuildingElevations } from './building.js';
import { MACHINE_72_SPEC } from './machine72.js';
import { POWER_CONTROL_SPEC } from './powerControl.js';
import { SAFETY_HOISTWAY_SPEC } from './safetyHoistway.js';
import { CAR_LANDING_SPEC } from './carLanding.js';
import { MPS_TO_FPM } from './units.js';

export {
  BUILDING_SPEC,
  computeBuildingElevations,
  MACHINE_72_SPEC,
  POWER_CONTROL_SPEC,
  SAFETY_HOISTWAY_SPEC,
  CAR_LANDING_SPEC,
};

/**
 * Derive exact steady-state kinematics from the SSOT specifications.
 */
export function computeDerivedKinematics() {
  const vCar = BUILDING_SPEC.ratedSpeed.value; // m/s
  const ropingRatio = BUILDING_SPEC.ropingRatio.value; // 2 for 2:1
  const vRope = vCar * ropingRatio; // m/s

  const dDrive = MACHINE_72_SPEC.driveSheaveDiameter.value; // m
  const dSec = MACHINE_72_SPEC.secondarySheaveDiameter.value; // m
  const dRoller = CAR_LANDING_SPEC.rollerGuides.wheelDiameterUS.value; // m
  const dGov = SAFETY_HOISTWAY_SPEC.governor.minSheavePitchDiameter6Strand.value; // m

  const driveSheaveRpm = (vRope / (Math.PI * dDrive)) * 60;
  const secondarySheaveRpm = (vRope / (Math.PI * dSec)) * 60;
  const rollerGuideRpm = (vCar / (Math.PI * dRoller)) * 60;
  const governorSheaveRpm = (vCar / (Math.PI * dGov)) * 60;

  const emptyCar = BUILDING_SPEC.emptyCarMass.value;
  const ratedLoad = BUILDING_SPEC.ratedLoad.value;
  const overbalance = BUILDING_SPEC.counterweightOverbalance.value;
  const counterweightMass = emptyCar + ratedLoad * overbalance;

  return Object.freeze({
    carSpeedMps: vCar,
    carSpeedFpm: vCar * MPS_TO_FPM,
    ropeSpeedMps: vRope,
    ropeSpeedFpm: vRope * MPS_TO_FPM,
    driveSheaveRpm,
    secondarySheaveRpm,
    secondaryToDriveRatio: dDrive / dSec,
    rollerGuideRpm,
    governorSheaveRpm,
    counterweightMassKg: counterweightMass,
  });
}

/**
 * Recursively audit all spec entries across the SSOT tree to count verified / estimated / derived items.
 */
export function auditSpecLedger(root = {
  building: BUILDING_SPEC,
  machine72: MACHINE_72_SPEC,
  powerControl: POWER_CONTROL_SPEC,
  safetyHoistway: SAFETY_HOISTWAY_SPEC,
  carLanding: CAR_LANDING_SPEC,
}) {
  const counts = { verified: 0, estimated: 0, derived: 0, total: 0 };
  const invalid = [];

  function walk(node, path) {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    if ('value' in node && 'unit' in node && 'status' in node && 'source' in node) {
      counts.total += 1;
      if (node.status in counts) {
        counts[node.status] += 1;
      } else {
        invalid.push(`${path}: invalid status "${node.status}"`);
      }
      if (!node.source || typeof node.source !== 'string') {
        invalid.push(`${path}: missing source`);
      }
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      walk(v, path ? `${path}.${k}` : k);
    }
  }

  walk(root, '');
  return Object.freeze({ counts, invalid });
}
