import { spec, inToM } from './units.js';

/**
 * Car Assembly, Roller Guides, Door Operator, Hoistway Doors & Fixtures Specifications
 * (1945–1979 Otis Passenger Gearless Elevator).
 *
 * Primary sources: Otis Guides Catalog (SPL 14-E6261C), OT-DO-1958-ML-013-037 (6970 AP),
 * SEES Otis Section, CED Adams Catalog, Lampes & Tubes (Otis 2040/TD74, US Patent 2,525,768).
 */
export const CAR_LANDING_SPEC = Object.freeze({
  cab: Object.freeze({
    interiorWidthXEst: spec(1.98, 'm', 'estimated', 'Standard 3,500 lb passenger cab interior width (~78 in)'),
    interiorDepthZEst: spec(1.68, 'm', 'estimated', 'Standard 3,500 lb passenger cab interior depth (~66 in)'),
    interiorHeightYEst: spec(2.44, 'm', 'estimated', 'Standard passenger cab clear ceiling height (~96 in)'),
    crossheadSheaveDiameterEst: spec(inToM(24), 'm', 'estimated', '2:1 car-top crosshead sheave diameter (~24 in for 1/2 in ropes)'),
  }),

  rollerGuides: Object.freeze({
    model: spec('Otis Type 6261C 3-Wheel Roller Guide (F6261C1 / C2 / C5)', 'text', 'verified', 'Otis Guides Catalog SPL 14-E6261C'),
    wheelDiameterUS: spec(inToM(7.875), 'm', 'verified', 'Otis Guides Catalog & SEES (7-7/8 in OD for #1 & #1-1/2/#3/4 rails)', '7-7/8 in'),
    wheelDiameterMetricAlt: spec(0.160, 'm', 'verified', 'Hissmekano E6261C metric variant (160 x 30 mm)', '160 mm'),
    wheelsPerAssembly: spec(3, 'count', 'verified', '3-wheel spring-loaded rocker arms (1 face + 2 side wheels)'),
  }),

  doorOperator: Object.freeze({
    model: spec('Otis Type 6970 / 6970A DC Harmonic Door Operator', 'text', 'verified', 'OT-DO-1958-ML-013-037 6970 AP & Unitec Door Operators Manual'),
    motorHpSaturableReactor: spec(0.5, 'HP', 'verified', 'OT-DO-1958-ML-013-037 & KONE KM929984 (1/2 HP DC for saturable reactor control)', '1/2 HP'),
    motorHpResistance: spec(1 / 3, 'HP', 'verified', 'OT-DO-1958-ML-013-037 (1/3 HP DC for resistance control)', '1/3 HP'),
    clearOpeningWidth: spec(inToM(42), 'm', 'estimated', 'Standard 3,500 lb center-opening clear doorway width', '42 in'),
    clearOpeningHeight: spec(inToM(84), 'm', 'estimated', 'Standard passenger doorway height', '84 in'),
    doorType: spec('center-opening', 'text', 'estimated', 'Baseline center-opening 2-panel configuration (each panel travels W/2)'),
    crankSweepAngleDeg: spec(170, 'deg', 'estimated', 'Harmonic crank-rocker sweep angle between open/close hydraulic check stops'),
    openCycleDurationEst: spec(2.2, 's', 'estimated', 'Typical 1960s Otis 6970A center-opening 42 in open cycle'),
    closeCycleDurationEst: spec(3.0, 's', 'estimated', 'Typical 1960s Otis 6970A center-opening 42 in close cycle'),
    panelEffectiveMassKg: spec(45.0, 'kg', 'estimated', 'Effective mass of coupled center-opening cab + hoistway door panels (upper floors)'),
    lobbyPanelExtraMassKg: spec(12.0, 'kg', 'estimated', 'Extra mass of heavier 1F lobby bronze/architectural landing doors'),
    asmeMaxAvgKineticEnergyFtLbf: spec(7.37, 'ft-lbf', 'verified', 'ASME A17.1 2.13.4.2.1 max average closing kinetic energy (10 J ~ 7.37 ft-lbf)'),
    asmeMaxPeakKineticEnergyFtLbf: spec(17.0, 'ft-lbf', 'verified', 'ASME A17.1 max peak closing kinetic energy limit (17 ft-lbf)'),
    asmeNudgingMaxKeFtLbf: spec(2.5, 'ft-lbf', 'verified', 'ASME A17.1 nudging mode max closing kinetic energy (2.5 ft-lbf)'),
    nudgingTriggerDelayS: spec(15.0, 's', 'estimated', 'Continuous obstruction duration before 6970A nudging mode activates'),
    spiratorCloseSpeedPerSec: spec(0.55, 'ratio/s', 'estimated', 'Independent 6 in Spirator reel self-closing return rate when uncoupled from car'),
  }),

  hoistwayDoors: Object.freeze({
    hangerModel: spec('Otis Type AU / 6178A Flat-Track Hanger', 'text', 'verified', 'CED Adams Catalog & SEES Otis Section'),
    hangerRollerOD: spec(inToM(3.25), 'm', 'verified', 'SEES Wheels/Rollers/Guides (A456W1 / A456EA1)', '3-1/4 in'),
    hangerRollerWidth: spec(inToM(11 / 16), 'm', 'verified', 'SEES Wheels/Rollers/Guides', '11/16 in'),
    interlockModel: spec('Otis Type 6940 / 6940A / 6940B Interlock', 'text', 'verified', 'Elevator Wiki & SEES Otis Section (B6940BG4, E6940AP3, 6940B3)'),
    spiratorCloserDiameter: spec(inToM(6), 'm', 'verified', 'SEES Otis Section (6 in SmarTork / spirator closer)', '6 in'),
    springCloserLength: spec(inToM(14.25), 'm', 'verified', 'SEES Otis Section (265BD3 spring closer)', '14-1/4 in'),
  }),

  fixtures: Object.freeze({
    touchButtonTubeModel: spec('Otis 2040 / TD74 Cold-Cathode Trigger Tube', 'text', 'verified', 'US Patent 2,525,768 & Lampes & Tubes (equiv. NL-OA4GA / RCA 1C21)'),
    touchTubeHeight: spec(0.059, 'm', 'verified', 'Lampes & Tubes OTIS 2040 TD74', '2-3/8 in'),
    touchTubeDiameter: spec(0.028, 'm', 'verified', 'Lampes & Tubes OTIS 2040 TD74', '1-1/8 in'),
    touchSupplyDC: spec(135, 'V', 'verified', 'Otis Touch Button Circuit Overview (+135 VDC)', '+135 VDC'),
    touchSupplyAC: spec(150, 'V', 'verified', 'Otis Touch Button Circuit Overview (150 VAC superimposed, +285 V peak)', '150 VAC'),
    touchBreakdownVoltage: spec(180, 'V', 'verified', 'Otis Touch Button Circuit Overview (~180 V tube breakdown)'),
    touchGlowColorHex: spec('#ff5e1a', 'hex', 'estimated', 'Classic cold-cathode neon-orange halo glow'),
    blackButtonEarlyDia: spec(0.016, 'm', 'verified', 'Elevator Wiki Otis Fixtures (1930s–mid-1960s)', '16 mm'),
    blackButtonLateDia: spec(0.027, 'm', 'verified', 'Elevator Wiki Otis Fixtures (mid-1960s–early 1980s)', '27 mm'),
    ieeIndicatorBulbsPerSide: spec(9, 'count', 'verified', 'Elevator Wiki Otis Fixtures (Otis IEE Projectional indicator)'),
  }),
});
