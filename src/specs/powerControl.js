import { spec, inToM, fpmToMps } from './units.js';

/**
 * Machine Room Power & Control Specifications:
 * - Otis 69UA / UCL Relay Controller (6830 series contactors)
 * - Otis 6850BJ "Pie Plate" Floor Selector
 * - Otis DC Motor-Generator (MG) Set & Ward-Leonard Unit Multi-Voltage (UMV) Dynamics
 *
 * Primary sources: Elevator World (Apr 2007, EW0407.pdf), ADAMS Otis Catalog,
 * Elevator Technology Corp, Davenport Lift Control.
 */
export const POWER_CONTROL_SPEC = Object.freeze({
  controller: Object.freeze({
    model: spec('Otis 69UA / UCL (UMV Relay Logic)', 'text', 'verified', 'Elevator Wiki & Otis technical index (AO7015B)'),
    contactorModel: spec('Otis 6830 Series (E6830A141CV1)', 'text', 'verified', 'Davenport Lift Control / ADAMS Catalog'),
    contactorWidth: spec(0.127, 'm', 'verified', 'Davenport Lift Control (127 x 252 x 148 mm)', '5.00 in'),
    contactorHeight: spec(0.252, 'm', 'verified', 'Davenport Lift Control (127 x 252 x 148 mm)', '9.92 in'),
    contactorDepth: spec(0.148, 'm', 'verified', 'Davenport Lift Control (127 x 252 x 148 mm)', '5.83 in'),
    movableContactLength: spec(inToM(4.19), 'm', 'verified', 'Rise Elevator Tech (153AG6 movable contact)', '4.19 in'),
    fieldControlCurrent: spec(2.8, 'A', 'verified', 'Elevator World Apr 2007 (~2–3 A DC reverses/controls ~40 HP hoist motor)', '2–3 A DC'),
    overloadTripCurrent: spec(270, 'A', 'estimated', '2.0x 135 A nameplate armature current thermal overload pickup threshold'),
    overloadThermalLimitI2t: spec(18000, 'A^2*s', 'estimated', 'Bimetal thermal overload relay I^2*t latch integral above pickup threshold'),
    fireRecallFloor: spec(1, 'floor', 'verified', 'ASME A17.1 2.27.3 designated recall level (1F lobby)'),
    cabinetWidthEst: spec(1.2, 'm', 'estimated', 'Standard open-frame steel relay panel width'),
    cabinetHeightEst: spec(2.1, 'm', 'estimated', 'Standard open-frame steel relay panel height'),
    cabinetDepthEst: spec(0.55, 'm', 'estimated', 'Standard open-frame steel relay panel depth'),
  }),

  selector: Object.freeze({
    model: spec('Otis 6850BJ ("Pie Plate" Selector)', 'text', 'verified', 'ADAMS Catalog p.26 & Elevator Wiki (500 / 800 fpm)'),
    maxRatedSpeed: spec(fpmToMps(500), 'm/s', 'verified', 'Otis 6850BJ geared for 500 fpm (800 fpm gearing also exists)', '500 fpm'),
    brushSwitchLength: spec(inToM(1.875), 'm', 'verified', 'Elevator Technology Corp (6839W1)', '1-7/8 in'),
    levelingSwitchArmLength: spec(inToM(2.25), 'm', 'verified', 'Elevator Technology Corp (A6839G1)', '2-1/4 in'),
    steelTapeWidth: spec(inToM(2.0), 'm', 'estimated', 'SEES Otis Quick Locator (AAA00279 2 in; 3-15/16 in AAA297AV1 also exists)', '2 in'),
    frameWidthEst: spec(0.75, 'm', 'estimated', 'Stand-up vertical selector frame width'),
    frameHeightEst: spec(2.0, 'm', 'estimated', 'Stand-up vertical selector frame height'),
    frameDepthEst: spec(0.55, 'm', 'estimated', 'Stand-up vertical selector frame depth'),
    camSlowdownSteps: spec(4, 'count', 'estimated', '6850BJ discrete slowdown cam step stages from HS to leveling'),
    gearBacklashM: spec(0.0012, 'm', 'estimated', '6850BJ steel-tape selector gear train mechanical backlash (~1.2 mm)'),
  }),

  mgSet: Object.freeze({
    acSynchronousRpm: spec(1800, 'rpm', 'verified', 'Elevator World Apr 2007 (4-pole 60 Hz AC induction motor; 6-pole 1,200 RPM also used)', '1,800 RPM'),
    acMinLoadedRpm: spec(1750, 'rpm', 'verified', 'Elevator World Apr 2007 (max slip ~2.8% under peak load)', '1,750 RPM'),
    wyeStartVoltageRatio: spec(1 / Math.sqrt(3), 'ratio', 'verified', 'Elevator World Apr 2007 (Y-Delta starting impresses 58% phase voltage)', '58%'),
    mgWyeTorqueRatio: spec(1 / 3, 'ratio', 'verified', 'Y-Delta starting torque = (1/sqrt(3))^2 = 33.3% of Delta torque', '33.3%'),
    mgKlossMaxTorqueRatio: spec(2.6, 'ratio', 'estimated', 'AC induction motor Kloss breakdown torque ratio relative to rated torque'),
    mgKlossCriticalSlip: spec(0.14, 'ratio', 'estimated', 'AC induction motor critical slip at breakdown torque (~14%)'),
    mgRatedCurrentA: spec(95, 'A', 'estimated', '40 HP / 230 V 3-phase MG AC induction motor full-load current estimate'),
    mgLockedRotorCurrentMult: spec(6.0, 'ratio', 'estimated', 'AC induction motor locked-rotor inrush multiplier in Delta'),
    nominalLoopVoltage: spec(240, 'V', 'verified', 'Otis #72 DC class & Elevator World Apr 2007 (230–240 V DC)', '240 V DC'),
    exciterVoltage: spec(115, 'V', 'verified', 'Elevator World Apr 2007 reference (115–240 V DC)', '115 V DC'),
    // Ward-Leonard 75°C hot resistance model (Elevator World Apr 2007 Fig. 6, 30 kW / 1,750 RPM)
    genArmatureResistance: spec(0.054, 'ohm', 'verified', 'Elevator World Apr 2007 Fig. 6 (generator armature + 4 interpoles at 75°C)'),
    genSeriesFieldResistance: spec(0.009, 'ohm', 'verified', 'Elevator World Apr 2007 Fig. 6 (generator full series field at 75°C)'),
    genSeriesShuntResistance: spec(0.027, 'ohm', 'verified', 'Elevator World Apr 2007 (parallel compounding shunt strip)'),
    genShuntFieldResistance: spec(32.8, 'ohm', 'verified', 'Elevator World Apr 2007 Fig. 6 (generator shunt field at 75°C)'),
    motorArmatureResistance: spec(0.054, 'ohm', 'verified', 'Elevator World Apr 2007 Fig. 6 (typical hoist motor armature + interpoles)'),
    loopWiringResistance: spec(0.070, 'ohm', 'verified', 'Elevator World Apr 2007 Fig. 6 (typical armature loop wiring)'),
    totalLoopResistance: spec(0.187, 'ohm', 'verified', 'Elevator World Apr 2007 Fig. 6 (0.054 + 0.009 + 0.054 + 0.070)'),
    // Copper thermal drift & 2nd-order field dynamics (PR-C1 / F-14, F-15, F-16)
    copperTempCoeff: spec(0.00393, '1/C', 'verified', 'Standard annealed copper resistance temperature coefficient at 20°C (+0.393%/°C)'),
    windingTempRefC: spec(75, 'C', 'verified', 'Elevator World Apr 2007 Fig. 6 hot resistance reference temperature (75°C)'),
    windingAmbientTempC: spec(25, 'C', 'estimated', 'Typical machine room ambient air temperature (25°C)'),
    windingThermalTimeConstHeat: spec(180, 's', 'estimated', 'Generator/motor winding I^2*R thermal rise time constant'),
    windingThermalTimeConstCool: spec(360, 's', 'estimated', 'Generator/motor winding ambient cooling time constant'),
    windingTempMaxC: spec(115, 'C', 'estimated', 'Class A/B DC machine winding operating temperature limit proxy'),
    fieldInductanceTimeConst: spec(0.65, 's', 'estimated', 'Generator shunt field L/R time constant (typical 0.5-1.5 s)'),
    fieldDampingRatio: spec(0.85, 'ratio', 'estimated', '2nd-order S-curve field damping ratio preventing relay step shock'),
    fieldSpeedHumpGain: spec(0.055, 'ratio', 'estimated', 'Magnetic saturation / series-field transient speed-hump during acceleration'),
    residualPositiveFeedbackGain: spec(1.35, 'ratio', 'estimated', 'Series-field positive feedback gain allowing self-excitation if suicide opens'),
    softStopVoltageRatio: spec(0.08, 'ratio', 'estimated', '69UA soft-stop series resistance step voltage ratio prior to brake drop'),
    mgIdleShutdownSec: spec(45.0, 's', 'estimated', 'MG set automatic no-load idle shutdown delay before coasting to OFF'),
    // Saturation & control limits
    levelingFieldCurrent: spec(0.1, 'A', 'verified', 'Elevator World Apr 2007 Fig. 6 (~10 V armature at leveling speed)'),
    levelingArmatureVoltage: spec(10, 'V', 'verified', 'Elevator World Apr 2007 Fig. 6 (~10 V at 0.1 A field)'),
    fullSpeedFieldCurrent: spec(2.8, 'A', 'verified', 'Elevator World Apr 2007 Fig. 6 (225 V armature at 2.8 A / 2,800 A-turns)'),
    fullSpeedArmatureVoltage: spec(225, 'V', 'verified', 'Elevator World Apr 2007 Fig. 6 (225 V at 2.8 A field)'),
    initialStartExcitationMaxRatio: spec(0.15, 'ratio', 'verified', 'Elevator World Apr 2007 (<=15% of full-speed voltage on step 1)'),
    peakLoopCurrentMultiplier: spec(2.5, 'ratio', 'verified', 'Elevator World Apr 2007 (<=2.5x full-load current during accel/decel)'),
    suicideResidualVoltageTarget: spec(0.6, 'V', 'verified', 'Elevator World Apr 2007 (field standard 0.5–0.7 V, max < 1.5 V)'),
    suicideResidualVoltageMax: spec(1.5, 'V', 'verified', 'Elevator World Apr 2007 (field limit < 1.5 V)'),
    standingHoistFieldRatio: spec(0.5, 'ratio', 'verified', 'Elevator World Apr 2007 (~50% standing field -> 100% on door close)'),
    bedplateLengthEst: spec(1.9, 'm', 'estimated', 'Inline 3-machine MG set common bedplate length'),
    bedplateWidthEst: spec(0.75, 'm', 'estimated', 'Inline 3-machine MG set common bedplate width'),
  }),
});
