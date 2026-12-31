import { spec, inToM, fpmToMps, lbToKg, G_STD } from './units.js';

/**
 * Safety Devices & Hoistway Mechanical Specifications (500 fpm / 2.54 m/s class).
 * Primary sources: CCR Title 8 §§3031, 3035, 3036 (ASME A17.1 harmonized),
 * CA DOSH Approved Devices (1948), Otis SPL 03-AAA29508A / ISO 7465.
 */
export const SAFETY_HOISTWAY_SPEC = Object.freeze({
  governor: Object.freeze({
    model: spec('Otis Type F Flyball Governor', 'text', 'verified', '1963 Otis Type F installation record'),
    ropeDiameter: spec(inToM(3 / 8), 'm', 'verified', 'CCR Title 8 §3036(e)(1) minimum governor rope diameter', '3/8 in'),
    minSheavePitchDiameter6Strand: spec(inToM(17.25), 'm', 'verified', 'CCR Title 8 §3036(g)(3) 46x multiplier for 3/8 in 6-strand rope (>200 fpm)', '17.25 in'),
    minWrapAngleDeg: spec(180, 'deg', 'verified', 'CCR Title 8 §3036(g)(1) minimum arc of contact', '180 deg'),
    electricalTripSpeedMax: spec(fpmToMps(563), 'm/s', 'verified', 'CCR Title 8 §3036 Table 3036 B (<=90% of mechanical trip for 500 fpm)', '563 fpm'),
    mechanicalTripSpeedMin: spec(fpmToMps(575), 'm/s', 'verified', 'CCR Title 8 §3036 (115% of 500 fpm rated speed)', '575 fpm'),
    mechanicalTripSpeedMax: spec(fpmToMps(625), 'm/s', 'verified', 'CCR Title 8 §3036 Table 3036 B max trip speed at 500 fpm', '625 fpm'),
    nominalTripSpeedSet: spec(fpmToMps(600), 'm/s', 'estimated', 'Mid-band simulation trip setting within 575–625 fpm statutory range', '600 fpm'),
    jawMaxSlipForceRatio: spec(0.2, 'ratio', 'verified', 'CCR Title 8 §3036(f)(1) <= 1/5 ultimate rope strength', '20%'),
  }),

  carSafety: Object.freeze({
    model: spec('Otis Type B Flexible Guide Clamp (30 Simplex FGC)', 'text', 'verified', 'Otis Guides Catalog (501-VI-11)'),
    retractedFaceClearanceTotal: spec(inToM(0.14), 'm', 'verified', 'CCR Title 8 §3035(j) min total clearance above rail blade thickness', '0.14 in (9/64 in)'),
    retractedFaceClearancePerSide: spec(inToM(1 / 16), 'm', 'verified', 'CCR Title 8 §3035(j) min per-side clearance', '1/16 in'),
    releasingCarrierMaxForce: spec(lbToKg(300) * G_STD, 'N', 'verified', 'CCR Title 8 §3035(o) <= 60% jaw tension and <= 300 lb', '300 lb'),
    stoppingDistanceMin: spec(inToM(20), 'm', 'verified', 'CCR Title 8 §3035 Table 3035 C (Type B at 625 fpm trip)', '1 ft 8 in (20 in)'),
    stoppingDistanceMax: spec(inToM(68), 'm', 'verified', 'CCR Title 8 §3035 Table 3035 C (Type B at 625 fpm trip)', '5 ft 8 in (68 in)'),
  }),

  oilBuffer: Object.freeze({
    model: spec('Otis Compact Type Spring Return Oil Buffer (CA 2220)', 'text', 'verified', 'CA DOSH Approved Devices (5/4/1948, CA Approval 2220; Gravity Return CA 2219)'),
    minStroke500fpm: spec(inToM(17), 'm', 'verified', 'CCR Title 8 §3031 Table 3031 F (115% of 500 fpm = 575 fpm striking speed)', '17 in'),
    reducedStrokeMinETSD: spec(inToM(8.5), 'm', 'verified', 'CCR Title 8 §3031 reduced-stroke exception with ETSD (>=50%)', '8.5 in'),
    maxAvgRetardation: spec(G_STD, 'm/s^2', 'verified', 'CCR Title 8 §3031 avg retardation <= 32.2 ft/s^2 (1g)', '1.0 g'),
    maxReturnTime: spec(90, 's', 'verified', 'CCR Title 8 §3031(j) full compression to full extension <= 90 s', '90 s'),
    bufferSwitchTriggerCompression: spec(inToM(3), 'm', 'verified', 'CCR Title 8 §3031(j)(3) switch operates if compressed > 3 in', '3 in'),
    glassSightGaugeAllowed: spec(false, 'boolean', 'verified', 'CCR Title 8 §3031(k) glass sight gauges prohibited (use dipstick/bayonet)'),
    plungerDiameterEst: spec(0.114, 'm', 'estimated', 'Typical ~4.5 in machined steel plunger for 17 in stroke buffer'),
    cylinderDiameterEst: spec(0.22, 'm', 'estimated', 'Typical ~8.7 in steel oil buffer cylinder OD'),
    // F-07 / F-08: SSOT pit buffer assembly geometry for dynamic contact height derivation
    pedestalHeightEst: spec(0.34, 'm', 'estimated', 'Concrete pit buffer pier height above pit floor'),
    basePlateThicknessEst: spec(0.03, 'm', 'estimated', 'Cast-iron buffer baseplate thickness'),
    cylinderHeightEst: spec(0.56, 'm', 'estimated', 'Otis 2220 oil cylinder body height (car buffer)'),
    headThicknessEst: spec(0.045, 'm', 'estimated', 'Cast-iron buffer striker head thickness'),
    carStrikerBottomOffsetEst: spec(0.3725, 'm', 'estimated', 'Car safety plank striker plate bottom offset below carY'),
    cwtBufferScaleEst: spec(0.9, 'ratio', 'estimated', 'Counterweight Otis 2220 cylinder scale factor'),
    cwtStrikerBottomOffsetEst: spec(1.65, 'm', 'estimated', 'Counterweight striker plate bottom offset below counterweightY (frameH/2 + 0.05)'),
    bottomRunbyMax: spec(inToM(24), 'm', 'verified', 'ASME A17.1 §2.4.2 maximum bottom car/counterweight runby', '24 in'),
  }),

  guideRails: Object.freeze({
    // Car guide rail: Otis #3/4 = ISO T140-1/B (18.5 lb/ft)
    carRail: Object.freeze({
      designation: spec('Otis #3/4 (ISO T140-1/B, 18.5 lb/ft)', 'text', 'verified', 'Otis SPL 03-AAA29508A & ISO 7465:1997'),
      height: spec(0.108, 'm', 'verified', 'ISO 7465:1997 (108 mm; machined tip 107 mm)', '4.25 in'),
      baseWidth: spec(0.140, 'm', 'verified', 'ISO 7465:1997', '5.51 in'),
      bladeThickness: spec(0.019, 'm', 'verified', 'ISO 7465:1997', '3/4 in'),
      linearMass: spec(27.5, 'kg/m', 'verified', 'ISO 7465:1997', '18.5 lb/ft'),
    }),
    // Counterweight guide rail: Otis #1 = ISO T127-2/B (15 lb/ft)
    cwtRail: Object.freeze({
      designation: spec('Otis #1 (ISO T127-2/B, 15 lb/ft)', 'text', 'verified', 'Otis SPL 03-AAA29508A & ISO 7465:1997'),
      height: spec(0.089, 'm', 'verified', 'ISO 7465:1997 (89 mm; machined tip 88 mm)', '3.50 in'),
      baseWidth: spec(0.127, 'm', 'verified', 'ISO 7465:1997', '5.00 in'),
      bladeThickness: spec(0.01588, 'm', 'verified', 'ISO 7465:1997', '5/8 in'),
      linearMass: spec(22.3, 'kg/m', 'verified', 'ISO 7465:1997', '15 lb/ft'),
    }),
    bracketSpacingEst: spec(2.5, 'm', 'estimated', 'Typical mid-rise rail bracket spacing (ASME curves behind paywall)'),
  }),

  limitsAndComp: Object.freeze({
    finalLimitOffset: spec(0.3, 'm', 'verified', 'Otis LMCSS manual L7S final limit ~300 mm beyond terminal floor', '12 in'),
    normalSlowdownDistance: spec(3.5, 'm', 'derived', '500 fpm (2.54 m/s) normal terminal stopping distance at ~1.0 m/s^2 + margin (1LS/2LS)', '11.5 ft'),
    compTieDownMandatorySpeed: spec(fpmToMps(800), 'm/s', 'verified', 'CCR Title 8 §3035(q) mandatory >= 800 fpm (weighted pit sheave at 500 fpm)', '800 fpm'),
  }),
});
