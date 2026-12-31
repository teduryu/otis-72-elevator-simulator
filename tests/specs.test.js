import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BUILDING_SPEC,
  computeBuildingElevations,
  MACHINE_72_SPEC,
  POWER_CONTROL_SPEC,
  SAFETY_HOISTWAY_SPEC,
  CAR_LANDING_SPEC,
  computeDerivedKinematics,
  auditSpecLedger,
} from '../src/specs/index.js';
import { MPS_TO_FPM, G_STD } from '../src/specs/units.js';

test('Spec Ledger audit: every parameter has valid status and source provenance', () => {
  const audit = auditSpecLedger();
  assert.equal(audit.invalid.length, 0, `Invalid spec entries: ${audit.invalid.join(', ')}`);
  assert.ok(audit.counts.verified >= 50, `Expected >= 50 verified primary-source specs, got ${audit.counts.verified}`);
  assert.ok(audit.counts.estimated >= 10, `Expected explicit estimated specs, got ${audit.counts.estimated}`);
});

test('Otis #72 Machine kinematics match 1927 nameplate (500 fpm, 30 in sheave, 2:1 -> ~127 RPM)', () => {
  const k = computeDerivedKinematics();
  assert.ok(Math.abs(k.carSpeedFpm - 500) < 0.01, `Expected 500 fpm, got ${k.carSpeedFpm}`);
  assert.ok(Math.abs(k.ropeSpeedFpm - 1000) < 0.01, `Expected 1,000 fpm rope speed for 2:1, got ${k.ropeSpeedFpm}`);
  // Real-world nameplate verified at 127 RPM; theoretical exact = 127.324 RPM
  assert.ok(
    Math.abs(k.driveSheaveRpm - MACHINE_72_SPEC.nameplateRpm.value) < 0.5,
    `Expected drive sheave RPM within 0.5 of 127 RPM, got ${k.driveSheaveRpm.toFixed(3)}`
  );
  // Secondary sheave (28 in) must rotate 30/28 = 1.0714x faster than drive sheave (30 in)
  assert.ok(Math.abs(k.secondaryToDriveRatio - 30 / 28) < 1e-9);
  assert.ok(Math.abs(k.secondarySheaveRpm - k.driveSheaveRpm * (30 / 28)) < 1e-6);
  // Otis 6261C 7-7/8 in roller guide wheel at 500 fpm -> ~242.55 RPM
  assert.ok(Math.abs(k.rollerGuideRpm - 242.55) < 0.5, `Got roller guide RPM ${k.rollerGuideRpm.toFixed(2)}`);
});

test('Ward-Leonard 75C armature loop resistance sums exactly to 0.187 ohm', () => {
  const mg = POWER_CONTROL_SPEC.mgSet;
  const sum =
    mg.genArmatureResistance.value +
    mg.genSeriesFieldResistance.value +
    mg.motorArmatureResistance.value +
    mg.loopWiringResistance.value;
  assert.ok(Math.abs(sum - mg.totalLoopResistance.value) < 1e-9, `Loop sum ${sum} !== ${mg.totalLoopResistance.value}`);
  assert.ok(mg.suicideResidualVoltageTarget.value < mg.suicideResidualVoltageMax.value);
});

test('ASME A17.1 / CA Title 8 safety thresholds are internally consistent for 500 fpm', () => {
  const gov = SAFETY_HOISTWAY_SPEC.governor;
  const fgc = SAFETY_HOISTWAY_SPEC.carSafety;
  const buf = SAFETY_HOISTWAY_SPEC.oilBuffer;

  // Electrical trip <= 90% of max mechanical trip (563 fpm vs 625 fpm -> 90.08% statutory Table 3036 B)
  assert.ok(gov.electricalTripSpeedMax.value < gov.mechanicalTripSpeedMin.value);
  assert.ok(
    gov.nominalTripSpeedSet.value >= gov.mechanicalTripSpeedMin.value &&
      gov.nominalTripSpeedSet.value <= gov.mechanicalTripSpeedMax.value
  );

  // Type B FGC stopping distance bounds (20 in = 0.508 m to 68 in = 1.7272 m)
  assert.ok(Math.abs(fgc.stoppingDistanceMin.value - 0.508) < 0.001);
  assert.ok(Math.abs(fgc.stoppingDistanceMax.value - 1.7272) < 0.001);

  // Oil buffer 17 in (0.4318 m) stroke at 115% striking speed (575 fpm = 2.921 m/s) -> avg decel ~1.0g
  const strikeSpeed = gov.mechanicalTripSpeedMin.value;
  const avgDecel = (strikeSpeed * strikeSpeed) / (2 * buf.minStroke500fpm.value);
  assert.ok(avgDecel <= G_STD * 1.02, `Buffer avg decel ${avgDecel.toFixed(2)} m/s^2 exceeds ~1g`);
  assert.equal(buf.glassSightGaugeAllowed.value, false, 'Glass sight gauges are prohibited by code');
});

test('World Coordinate System elevations are strictly monotonic from pit floor Y=0', () => {
  const e = computeBuildingElevations();
  assert.equal(e.pitFloorY, 0);
  assert.equal(e.floorElevations.length, BUILDING_SPEC.floors.value);
  assert.ok(e.pitFloorY < e.bottomFloorY);
  for (let i = 1; i < e.floorElevations.length; i += 1) {
    assert.ok(e.floorElevations[i] > e.floorElevations[i - 1]);
  }
  assert.ok(e.topFloorY < e.secondarySlabY);
  assert.ok(e.secondarySlabY < e.machineRoomFloorY);
  assert.ok(e.machineRoomFloorY < e.machineRoomCeilingY);
  assert.ok(Math.abs(e.travel - 32.4) < 1e-9);
});

test('Architecture Guardrail: src/specs/ has zero imports of three.js', () => {
  const specsDir = path.resolve('src/specs');
  const files = fs.readdirSync(specsDir).filter((f) => f.endsWith('.js'));
  assert.ok(files.length >= 6);
  for (const file of files) {
    const content = fs.readFileSync(path.join(specsDir, file), 'utf8');
    assert.equal(/\bfrom\s+['"]three['"]/.test(content), false, `${file} must not import three`);
  }
});

test('Otis 2040/TD74 Electronic Touch Button firing threshold sits between DC/AC alone and superimposed peak', () => {
  const f = CAR_LANDING_SPEC.fixtures;
  const peak = f.touchSupplyDC.value + f.touchSupplyAC.value; // 285 V
  assert.ok(f.touchBreakdownVoltage.value > f.touchSupplyDC.value);
  assert.ok(f.touchBreakdownVoltage.value > f.touchSupplyAC.value);
  assert.ok(f.touchBreakdownVoltage.value < peak);
});
