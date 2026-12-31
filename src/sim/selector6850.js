import { BUILDING_SPEC, computeBuildingElevations } from '../specs/index.js';

/**
 * Otis 6850BJ "Pie Plate" Floor Selector (Steel-Tape Driven).
 * Strictly Three.js-independent.
 *
 * Tracks car elevation via steel selector tape, computes nearest floor,
 * slowdown initiation, leveling zone, and rotating pie-plate cam angle.
 */
export class Selector6850BJ {
  constructor() {
    this.elevations = computeBuildingElevations(BUILDING_SPEC);
    this.floorElevations = this.elevations.floorElevations;
    this.floorHeight = BUILDING_SPEC.floorHeight.value;
    this.bottomFloorY = this.elevations.bottomFloorY;
    this.travel = this.elevations.travel;

    this.tapeOffsetM = 0;
    this.piePlateAngleRad = 0;
    this.carriageRatio = 0; // 0..1 across full travel
    this.currentFloor = 1; // 1-indexed
    this.inLevelingZone = true;
    this.isLeveled = true;
    this.levelErrorM = 0;
  }

  /**
   * Update selector mechanical position directly from car elevation Y [m].
   */
  update(carY) {
    this.tapeOffsetM = Math.max(0, Math.min(this.travel, carY - this.bottomFloorY));
    this.carriageRatio = this.travel > 0 ? this.tapeOffsetM / this.travel : 0;
    // One full pie-plate revolution per floor height (3.6 m) for crisp mechanical tracking
    this.piePlateAngleRad = (this.tapeOffsetM / this.floorHeight) * Math.PI * 2;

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
      carriageRatio: this.carriageRatio,
      inLevelingZone: this.inLevelingZone,
      isLeveled: this.isLeveled,
      levelErrorM: this.levelErrorM,
    };
  }
}
