import { spec, ftToM, fpmToMps, lbToKg, inToM } from './units.js';

/**
 * Baseline 10-story mid-rise building & unified World Coordinate System.
 *
 * World Coordinate System (Right-handed, Y-up, SI meters):
 *   Origin (0, 0, 0): Pit floor center, aligned with car vertical travel axis
 *   +Y: Vertical upward
 *   ±X: Car left/right guide rail axis
 *   +Z: Landing door / hallway front side
 *   -Z: Counterweight / hoistway rear side
 */
export const BUILDING_SPEC = Object.freeze({
  coordinateSystem: Object.freeze({
    handedness: 'right-handed',
    upAxis: '+Y',
    unit: 'm',
    origin: 'Pit floor center at car centerline (0, 0, 0)',
    carGuideAxis: '±X',
    landingDoorSide: '+Z',
    counterweightSide: '-Z',
  }),

  // Baseline duty & building parameters
  floors: spec(10, 'count', 'estimated', 'Baseline 10-story passenger elevator scenario'),
  floorHeight: spec(3.6, 'm', 'estimated', 'Standard mid-rise commercial floor-to-floor height (~11.8 ft)'),
  ratedSpeed: spec(fpmToMps(500), 'm/s', 'verified', 'Typical Otis #72 gearless passenger duty (1927 nameplate & Chimney Rock)', '500 fpm'),
  ratedLoad: spec(lbToKg(3500), 'kg', 'estimated', 'Standard mid-rise gearless passenger duty class (500 fpm)', '3,500 lb'),
  emptyCarMass: spec(lbToKg(3200), 'kg', 'estimated', 'Typical steel sling + isolated platform + cab mass for 3,500 lb car', '3,200 lb'),
  counterweightOverbalance: spec(0.425, 'ratio', 'verified', 'DC gearless traction standard 40–45% overbalance (ASME A17.1 2.24.2.3.5)', '42.5%'),
  ropingRatio: spec(2, 'ratio', 'verified', 'Otis #72 double-wrap 2:1 roping (verified on 500 fpm / 127 RPM unit)', '2:1'),

  // Vertical hoistway envelope (meters)
  pitDepth: spec(2.4, 'm', 'estimated', 'Includes NEII-1 +1 ft (305 mm) pit allowance for 500–700 fpm + 17 in oil buffer clearance', '~7.87 ft'),
  overheadHeight: spec(5.2, 'm', 'estimated', 'Top floor sill to machine room slab bottom (includes secondary sheave level)', '~17.1 ft'),
  secondarySlabOffsetBelowMR: spec(1.35, 'm', 'estimated', 'Secondary sheave beam level below machine room floor for double-wrap geometry'),
  machineRoomFloorThickness: spec(0.3, 'm', 'estimated', 'Reinforced concrete machine room slab thickness'),
  machineRoomHeight: spec(3.6, 'm', 'estimated', 'Clear height of machine room above slab'),

  // Horizontal hoistway interior clear dimensions
  hoistwayWidthX: spec(2.6, 'm', 'estimated', 'Clear shaft width along car guide-rail axis (±X)'),
  hoistwayDepthZ: spec(2.5, 'm', 'estimated', 'Clear shaft depth front-to-back (+Z door to -Z CWT)'),
  bottomRunbyMax: spec(inToM(24), 'm', 'verified', 'CCR Title 8 §3031(b)(1) max bottom runby', '24 in'),
});

/**
 * Compute key vertical elevations (Y in meters) from pit floor Y = 0.
 */
export function computeBuildingElevations(b = BUILDING_SPEC) {
  const floors = b.floors.value;
  const pitDepth = b.pitDepth.value;
  const floorHeight = b.floorHeight.value;
  const travel = (floors - 1) * floorHeight;

  const floorElevations = Array.from({ length: floors }, (_, idx) => pitDepth + idx * floorHeight);
  const topFloorY = floorElevations[floors - 1];
  const machineRoomFloorY = topFloorY + b.overheadHeight.value;
  const secondarySlabY = machineRoomFloorY - b.secondarySlabOffsetBelowMR.value;
  const machineRoomCeilingY = machineRoomFloorY + b.machineRoomHeight.value;

  return Object.freeze({
    pitFloorY: 0,
    travel,
    floorElevations,
    bottomFloorY: floorElevations[0],
    topFloorY,
    secondarySlabY,
    machineRoomFloorY,
    machineRoomCeilingY,
  });
}

// Unit conversion helpers are exported directly from ./units.js
