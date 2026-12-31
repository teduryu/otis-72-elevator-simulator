import { spec, inToM, lbToKg } from './units.js';

/**
 * Otis #72 Machine Double-Wrap Traction Specifications.
 * Primary source: Otis Service Engineering Spare Parts Leaflet SPL 06-6912E (Rev. Feb 5, 2014),
 * Elevator World (Dec 2022, Chimney Rock), Unitec Parts Manual (2012), and field nameplate data.
 */
export const MACHINE_72_SPEC = Object.freeze({
  designation: spec('Otis #72 Machine Double-Wrap Traction', 'text', 'verified', 'Otis SPL 06-6912E'),
  splNumber: spec('06-6912E', 'text', 'verified', 'Otis Service Engineering SPL 06-6912E'),
  productionEra: spec('1945-1979 (pre-1924 identical to 12-20H hollow shaft)', 'text', 'verified', 'Otis SPL 06-6912E p.1 & Unitec Parts Manual 2012'),
  relatedDrawings: spec('199-TM / 6912E (GA), A-34-TM / 6912D (Brake)', 'text', 'verified', 'Otis SPL 06-6912E p.1'),

  // Mass & Overall Bounding Envelope
  totalMass: spec(lbToKg(12000), 'kg', 'verified', 'Elevator World Dec 2022 (Chimney Rock 1948-49 Otis #72 airlift)', '12,000 lb'),
  bedplateLengthX: spec(2.05, 'm', 'estimated', 'Photo-ratio estimate scaled from 30 in drive sheave reference'),
  bedplateWidthZ: spec(1.35, 'm', 'estimated', 'Photo-ratio estimate scaled from 30 in drive sheave reference'),
  bedplateHeightY: spec(0.24, 'm', 'estimated', 'Photo-ratio estimate scaled from 30 in drive sheave reference'),
  statorOuterDiameter: spec(1.18, 'm', 'estimated', 'Photo-ratio estimate scaled from 30 in drive sheave reference'),
  shaftCenterHeightAboveBedplate: spec(0.68, 'm', 'estimated', 'Photo-ratio estimate clearing 30 in sheave + brake shoe'),

  // Electrical Nameplate (Verified Field Reference: 1927 Otis 72 at 500 fpm)
  armatureVoltage: spec(240, 'V', 'verified', 'Field nameplate: 1927 Gearless Otis 72 at 500 fpm', '240 V DC'),
  armatureCurrent: spec(135, 'A', 'verified', 'Field nameplate: 1927 Gearless Otis 72 at 500 fpm', '135 A'),
  nameplateRpm: spec(127, 'rpm', 'verified', 'Field nameplate: 1927 Gearless Otis 72 at 500 fpm (2:1 roping)', '127 RPM'),

  // Drive Sheave & Secondary Sheave (Double-Wrap Geometry)
  driveSheaveDiameter: spec(inToM(30), 'm', 'verified', 'Otis SPL 06-6912E p.12 (261E1 / 807712; 26 in variant also exists)', '30 in'),
  driveSheaveDiameterAlt: spec(inToM(26), 'm', 'verified', 'Otis SPL 06-6912E p.12 (261E6 / 815045 / 261C1)', '26 in'),
  driveSheaveGrooves: spec(12, 'count', 'verified', 'Otis SPL 06-6912E p.12 (12 grooves = 6 ropes double-wrapped; 10-groove variant also exists)', '12 grooves'),
  hoistRopeCount: spec(6, 'count', 'derived', 'Double-wrap 12 grooves / 2 wraps per rope = 6 hoist ropes'),
  hoistRopeDiameter: spec(inToM(0.5), 'm', 'verified', 'Otis SPL 06-6912E p.12 & p.14', '1/2 in'),
  groovePitch: spec(inToM(5 / 8), 'm', 'verified', 'Otis SPL 06-6912E p.14 (A262P2: 5/8 in pitch; A262P3: 9/16 in pitch)', '5/8 in'),
  secondarySheaveDiameter: spec(inToM(28), 'm', 'verified', 'Otis SPL 06-6912E p.13–15 (810570 / A262P1–P3)', '28 in'),
  secondarySheaveAxialOffset: spec(inToM(5 / 16), 'm', 'derived', '1/2 groove pitch axial offset by design (vatortrader technician verified)', '5/16 in (1/2 groove)'),
  secondarySheaveShaftLength: spec(inToM(23), 'm', 'verified', 'Otis SPL 06-6912E p.14 (A495BM2 / 495BM1 roller-bearing shaft)', '23 in'),

  // Armature Shaft, Babbitt Bearings & Lubrication
  oilChainPitchSize: spec(inToM(0.25), 'm', 'verified', 'Otis SPL 06-6912E p.4 (AAA332BP1 1/4 in brass anti-magnetic oil chain)', '1/4 in'),
  frontFeltStripLength: spec(inToM(19.625), 'm', 'verified', 'Otis SPL 06-6912E p.4 (Pre-1935 front felt 3/8 x 5/8 x 19-5/8 in)', '19-5/8 in'),
  rearFeltStripLength: spec(inToM(29), 'm', 'verified', 'Otis SPL 06-6912E p.4 (Pre-1935 rear felt 3/8 x 5/8 x 29 in)', '29 in'),
  frontShaftDiameterEst: spec(inToM(19.625) / Math.PI, 'm', 'estimated', 'Derived circumference proxy from 19-5/8 in front felt oil strip'),
  rearShaftDiameterEst: spec(inToM(29) / Math.PI, 'm', 'estimated', 'Derived circumference proxy from 29 in rear felt oil strip'),

  // Commutator & Reaction-Type Carbon Brushes
  brushWidth: spec(inToM(5 / 8), 'm', 'verified', 'Otis SPL 06-6912E p.5 (240F25 -> AAA240AR209)', '5/8 in'),
  brushLength: spec(inToM(1.5), 'm', 'verified', 'Otis SPL 06-6912E p.5 (240F25 5/8 x 1-1/2 in; 240F27 5/8 x 1 in)', '1-1/2 in'),

  // Magnet Shoe Brake Assembly (A-34-TM / 6912D)
  brakeDrumDiameterEst: spec(inToM(24), 'm', 'estimated', 'Photo-ratio estimate relative to 30 in drive sheave and 5.5 in spring'),
  mainBrakeSpringOD: spec(inToM(5.5), 'm', 'verified', 'Otis SPL 06-6912E p.8 (90ND6 main compression spring)', '5.5 in'),
  mainBrakeSpringLength: spec(inToM(8.875), 'm', 'verified', 'Otis SPL 06-6912E p.8 (90ND6 main compression spring)', '8.875 in'),
  lowerBrakeSpringOD: spec(inToM(1.5), 'm', 'verified', 'Otis SPL 06-6912E p.8 (90KC2 lower brake arm spring)', '1.5 in'),
  lowerBrakeSpringLength: spec(inToM(2.75), 'm', 'verified', 'Otis SPL 06-6912E p.8 (90KC2 lower brake arm spring)', '2.75 in'),
  magnetLeatherWasherID: spec(inToM(4), 'm', 'verified', 'Otis SPL 06-6912E p.7 (800980 magnet core cushion washer)', '4 in'),
  magnetLeatherWasherOD: spec(inToM(5.5), 'm', 'verified', 'Otis SPL 06-6912E p.7 (800980 magnet core cushion washer)', '5.5 in'),
  brakeCoilResistances: spec([6.7, 15, 19, 23, 36, 55, 200], 'ohm', 'verified', 'Otis SPL 06-6912E p.11 (666-III-1 through 666-III-7)'),

  // 8x19 Hoist Rope Elasticity, Shackle Springs & Micro-Drive Re-Leveling (PR-C1 / F-13)
  hoistRopeElasticModulus: spec(65e9, 'Pa', 'estimated', '8x19 traction steel rope effective modulus (typical 55.8-75 GPa; Wirerope Works EL_TB_05)'),
  hoistRopeMetallicAreaFactor: spec(0.405, 'ratio', 'estimated', '8x19 fiber-core traction rope metallic cross-section fill factor (~0.40-0.42)'),
  hoistRopeTotalMetallicArea: spec(6 * 0.405 * Math.PI * (inToM(0.5) / 2) ** 2, 'm^2', 'derived', '6x 1/2 in 8x19 ropes metallic cross-section area (~3.08e-4 m^2; SSOT matches SPL 06-6912E 1/2 in)'),
  hoistRopeOverheadLength: spec(4.0, 'm', 'estimated', 'Vertical rope drop from machine room sheave to 10F crosshead sheave'),
  shackleSpringStiffnessPerRope: spec(1.8e5, 'N/m', 'estimated', 'Dead-end hitch helical shackle spring stiffness per rope (2:1 hitch)'),
  relevelDeadband: spec(0.006, 'm', 'estimated', '6850BJ Micro-Drive LU/LD automatic re-leveling trigger deadband (6 mm)'),
  relevelTargetTolerance: spec(0.003, 'm', 'estimated', '6850BJ Micro-Drive automatic re-leveling stop tolerance (<= 3 mm)'),
  relevelSpeed: spec(0.06, 'm/s', 'estimated', 'Micro-Drive automatic re-leveling creep speed (~12 fpm)'),

  // Euler-Eytelwein Double-Wrap U-Groove Traction (PR-C2 / F-17)
  grooveFrictionCoeff: spec(0.11, 'ratio', 'estimated', 'Effective friction coeff mu for lubricated 8x19 steel rope in cast-iron U-groove (typical 0.09-0.14)'),
  doubleWrapArcAngleRad: spec(2 * Math.PI, 'rad', 'derived', 'Total contact wrap angle theta (~360 deg = 2*pi rad) for double-wrap 30 in drive / 28 in secondary sheaves'),
  tractionSafetyFactorLimit: spec(Math.exp(0.11 * 2 * Math.PI), 'ratio', 'derived', 'Euler-Eytelwein limit e^(mu*theta) (~2.00 for mu=0.11, theta=360 deg)'),

  // Cooling Blower
  blowerVoltage: spec(115, 'V', 'verified', 'Otis SPL 06-6912E p.16 (6091P7 / 6091P8 squirrel cage blower)', '115 V AC'),

  // Visual / Material Palette
  paintColorHex: spec('#1e5236', 'hex', 'estimated', 'Classic Otis dark industrial green enamel (from archival machine room photos)'),
  bedplateColorHex: spec('#1f2224', 'hex', 'estimated', 'Cast-iron black bedplate finish'),
});
