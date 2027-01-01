import {
  BUILDING_SPEC,
  MACHINE_72_SPEC,
  POWER_CONTROL_SPEC,
  computeBuildingElevations,
} from '../specs/index.js';

/**
 * Otis 6850BJ "Pie Plate" Floor Selector (Steel-Tape Driven).
 * Strictly Three.js-independent.
 *
 * Tracks car elevation via steel selector tape, computes nearest floor,
 * pie-plate advance lead angle, floor stopping cam deflection,
 * discrete slowdown cam steps, gear train backlash,
 * A6839G1 up/down leveling switch contacts, and Slack Tape Switch (TS).
 */
export class Selector6850BJ {
  constructor() {
    this.elevations = computeBuildingElevations(BUILDING_SPEC);
    this.floorElevations = this.elevations.floorElevations;
    this.floorHeight = BUILDING_SPEC.floorHeight.value;
    this.bottomFloorY = this.elevations.bottomFloorY;
    this.travel = this.elevations.travel;

    this.relevelDeadbandM = MACHINE_72_SPEC.relevelDeadband.value; // 0.006 m (6 mm)
    this.camSlowdownSteps = POWER_CONTROL_SPEC.selector.camSlowdownSteps.value; // 4
    this.gearBacklashM = POWER_CONTROL_SPEC.selector.gearBacklashM.value; // 0.0012 m

    this.tapeOffsetM = 0;
    this.piePlateAngleRad = 0;
    this.advanceAngleRad = 0; // Pie-plate advance lead angle ahead of car
    this.carriageRatio = 0; // 0..1 across full travel
    this.currentFloor = 1; // 1-indexed
    this.inLevelingZone = true;
    this.isLeveled = true;
    this.levelErrorM = 0;
    this.upLevelContact = false; // A6839G1 UP-leveling microswitch (LU)
    this.downLevelContact = false; // A6839G1 DOWN-leveling microswitch (LD)
    this.relevelRequired = false; // F-13: Micro-Drive auto re-leveling trigger
    this.floorCamDeflection = 1; // 0..1 wiper engagement over floor contact bar
    this.slowdownCamStep = 0; // F-16: 0 = leveling, 1..4 discrete cam slowdown stages
    this.gearBacklashOffsetM = 0; // F-16: directional gear train backlash (+/- 0.6 mm)
    this._lastDir = 0;

    // F-05: 6850BJ Slack/Broken Tape Switch (TS)
    this.tapeBroken = false;
    this.slackTapeSwitchOpen = false;
  }

  setTapeBroken(broken) {
    this.tapeBroken = Boolean(broken);
    this.slackTapeSwitchOpen = this.tapeBroken;
  }

  /**
   * Update selector mechanical position directly from car elevation Y [m] and velocity [m/s].
   */
  update(carY, carV = 0, targetFloor = null) {
    if (this.tapeBroken) {
      // Broken tape decouples carriage/pie-plate tracking and holds TS switch open
      this.slackTapeSwitchOpen = true;
      return;
    }

    if (Math.abs(carV) > 0.02) {
      this._lastDir = carV > 0 ? 1 : -1;
    }
    this.gearBacklashOffsetM = this._lastDir * (this.gearBacklashM * 0.5);

    this.tapeOffsetM = Math.max(0, Math.min(this.travel, carY - this.bottomFloorY + this.gearBacklashOffsetM));
    this.carriageRatio = this.travel > 0 ? this.tapeOffsetM / this.travel : 0;

    // One full pie-plate revolution per floor height (3.6 m)
    this.piePlateAngleRad = (this.tapeOffsetM / this.floorHeight) * Math.PI * 2;
    // Geared advance lead: pie plate leads car proportional to travel velocity to initiate slowdown
    const advanceLeadM = Math.max(-1.2, Math.min(1.2, carV * 0.45));
    this.advanceAngleRad = ((this.tapeOffsetM + advanceLeadM) / this.floorHeight) * Math.PI * 2;

    let nearestIdx = 0;
    let minAbsErr = Infinity;
    for (let i = 0; i < this.floorElevations.length; i += 1) {
      const err = Math.abs(carY - this.floorElevations[i]);
      if (err < minAbsErr) {
        minAbsErr = err;
        nearestIdx = i;
      }
    }
    this.currentFloor = nearestIdx + 1;
    this.levelErrorM = this.floorElevations[nearestIdx] - carY;
    this.inLevelingZone = minAbsErr <= 0.18;
    this.isLeveled = minAbsErr <= 0.01;
    // F-13: LU/LD contacts close when inside leveling zone and step error exceeds re-leveling deadband (6 mm)
    this.upLevelContact = this.inLevelingZone && this.levelErrorM > this.relevelDeadbandM;
    this.downLevelContact = this.inLevelingZone && this.levelErrorM < -this.relevelDeadbandM;
    this.relevelRequired = this.upLevelContact || this.downLevelContact;

    // F-16 / A-38: Discrete 6850BJ slowdown cam stages relative to targetFloor when active (step 4 reachable > 2.4 m)
    const camDist = targetFloor != null ? Math.abs(this.getFloorY(targetFloor) - carY) : minAbsErr;
    if (camDist <= 0.18) {
      this.slowdownCamStep = 0;
    } else if (camDist <= 0.75) {
      this.slowdownCamStep = 1;
    } else if (camDist <= 1.5) {
      this.slowdownCamStep = 2;
    } else if (camDist <= 2.4) {
      this.slowdownCamStep = 3;
    } else {
      this.slowdownCamStep = this.camSlowdownSteps;
    }

    // Smooth mechanical deflection of 6839W1 brush wipers riding over each floor stud/bar
    this.floorCamDeflection = Math.max(0, 1 - minAbsErr / 0.24);
  }

  getFloorY(floorNumber) {
    const idx = Math.max(0, Math.min(this.floorElevations.length - 1, floorNumber - 1));
    return this.floorElevations[idx];
  }

  getState() {
    return {
      currentFloor: this.currentFloor,
      tapeOffsetM: this.tapeOffsetM,
      piePlateAngleRad: this.piePlateAngleRad,
      advanceAngleRad: this.advanceAngleRad,
      carriageRatio: this.carriageRatio,
      inLevelingZone: this.inLevelingZone,
      isLeveled: this.isLeveled,
      levelErrorM: this.levelErrorM,
      upLevelContact: this.upLevelContact,
      downLevelContact: this.downLevelContact,
      relevelRequired: this.relevelRequired,
      floorCamDeflection: this.floorCamDeflection,
      slowdownCamStep: this.slowdownCamStep,
      gearBacklashOffsetM: this.gearBacklashOffsetM,
      tapeBroken: this.tapeBroken,
      slackTapeSwitchOpen: this.slackTapeSwitchOpen,
    };
  }
}
