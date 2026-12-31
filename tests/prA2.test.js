import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BUILDING_SPEC,
  SAFETY_HOISTWAY_SPEC,
  computeBuildingElevations,
} from '../src/specs/index.js';
import { ElevatorSimulation } from '../src/sim/elevatorSim.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

test('PR-A2 F-06: 1LS/2LS normal terminal slowdown derives from SSOT (3.5 m) and clamps high-speed command', () => {
  const sim = new ElevatorSimulation();
  const elev = computeBuildingElevations(BUILDING_SPEC);
  const slowdownDist = SAFETY_HOISTWAY_SPEC.limitsAndComp.normalSlowdownDistance.value;

  assert.equal(slowdownDist, 3.5);
  assert.equal(sim.getSnapshot().safety.normalSlowdownDistM, slowdownDist);

  // Verify guideRails.js uses SSOT normalSlowdownDistance (no 1.25 hardcode)
  const railsSrc = fs.readFileSync(path.join(rootDir, 'src/scene/hoistway/guideRails.js'), 'utf8');
  assert.match(railsSrc, /SAFETY_HOISTWAY_SPEC\.limitsAndComp\.normalSlowdownDistance\.value/);
  assert.equal(/bottomFloorY\s*\+\s*1\.25/.test(railsSrc), false);

  // Inject car cruising upward into 2LS zone (2.0 m below 10F) with HS active -> 2LS must drop HS and clamp voltage
  sim.drive.mgState = 'DELTA_RUN';
  sim.drive.mgRpm = 1800;
  sim.mechanics.carY = elev.topFloorY - 2.0;
  sim.mechanics.carV = 2.4;
  sim.controller.phase = 'CRUISE';
  sim.controller.targetFloor = 10;
  sim.controller.travelDir = 1;
  sim.controller.accelStepTimer = 2.0;
  sim.controller.relays.HS = true;
  sim.controller.targetVoltageRatio = 1.0;

  sim.stepFixed();
  const s = sim.getSnapshot();
  assert.equal(s.safety.normalLimit2LS, true);
  assert.equal(s.controller.relays.HS, false, '2LS must drop HS relay when approaching top terminal at high speed');
  assert.equal(s.controller.terminalSlowdownClamped, true, '2LS must report active terminal slowdown clamping');
  assert.ok(s.controller.targetVoltageRatio < 0.9, `2LS must clamp voltage ratio, got ${s.controller.targetVoltageRatio.toFixed(3)}`);
});

test('PR-A2 F-07: Counterweight Otis 2220 oil buffer absorbs upward overtravel, trips 3 in switch & wires pitEquipment.js', () => {
  const pitSrc = fs.readFileSync(path.join(rootDir, 'src/scene/hoistway/pitEquipment.js'), 'utf8');
  assert.equal(/void\s+cwtBuffer/.test(pitSrc), false, 'pitEquipment.js must not discard cwtBuffer');
  assert.match(pitSrc, /cwtBufferCompressionM/);
  assert.match(pitSrc, /cwtBufferSwitchTripped/);

  const sim = new ElevatorSimulation();
  // Verify 10F counterweight bottom runby is within ASME A17.1 <= 24 in (0.6096 m)
  const elev = computeBuildingElevations(BUILDING_SPEC);
  sim.mechanics.carY = elev.topFloorY;
  sim.stepFixed();
  const runbyAtTop = sim.getSnapshot().safety.cwtBottomRunbyM;
  assert.ok(
    runbyAtTop > 0.2 && runbyAtTop <= SAFETY_HOISTWAY_SPEC.oilBuffer.bottomRunbyMax.value,
    `CWT bottom runby at 10F must be within ASME <= 24 in, got ${runbyAtTop.toFixed(4)} m`
  );

  // Run upward CWT buffer strike sandbox
  sim.startCwtBufferTest();
  let maxCwtCompM = 0;
  let sawCwtSwitch = false;
  for (let i = 0; i < 12 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (s.safety.cwtBufferCompressionM > maxCwtCompM) maxCwtCompM = s.safety.cwtBufferCompressionM;
    if (s.safety.cwtBufferSwitchTripped) sawCwtSwitch = true;
    if (sawCwtSwitch && Math.abs(s.mechanics.carV) < 0.02) break;
  }
  assert.ok(maxCwtCompM > 0.08 && maxCwtCompM <= 0.432, `CWT buffer must compress within 17 in stroke, got ${maxCwtCompM.toFixed(3)} m`);
  assert.equal(sawCwtSwitch, true, 'CWT buffer 3 in safety switch must trip on strike');
  assert.equal(sim.getSnapshot().safety.safetyStringOpen, true);
});

test('PR-A2 F-08: Oil buffer contact height is dynamically derived from SSOT, returns viscously & latches 3 in switch', () => {
  const sim = new ElevatorSimulation();
  const buf = SAFETY_HOISTWAY_SPEC.oilBuffer;
  const expectedContactY =
    buf.pedestalHeightEst.value +
    buf.basePlateThicknessEst.value +
    buf.cylinderHeightEst.value +
    buf.minStroke500fpm.value +
    buf.headThicknessEst.value +
    buf.carStrikerBottomOffsetEst.value;

  assert.ok(Math.abs(sim.getSnapshot().safety.bufferContactY - expectedContactY) < 1e-9);

  // Compress buffer > 3 in, then lift car off -> plunger returns exponentially while switch stays latched until reset()
  sim.startBufferTest();
  for (let i = 0; i < 10 * 120; i += 1) {
    sim.stepFixed();
    if (sim.getSnapshot().safety.bufferSwitchTripped && Math.abs(sim.getSnapshot().mechanics.carV) < 0.02) break;
  }
  const compPeak = sim.getSnapshot().safety.bufferCompressionM;
  assert.ok(compPeak >= buf.bufferSwitchTriggerCompression.value);
  assert.equal(sim.getSnapshot().safety.bufferSwitchTripped, true);

  // Lift car clear of buffer without calling resetSafety()
  sim.mechanics.carY = sim.selector.bottomFloorY;
  sim.mechanics.carV = 0;
  for (let i = 0; i < 4 * 120; i += 1) sim.stepFixed();
  const afterReturn = sim.getSnapshot().safety;
  assert.ok(afterReturn.bufferCompressionM < compPeak * 0.7 && afterReturn.bufferCompressionM > 0.01, 'Plunger must extend with viscous exponential decay');
  assert.equal(afterReturn.bufferSwitchTripped, true, '3 in buffer switch must stay latched until manual resetSafety()');

  sim.resetSafety();
  assert.equal(sim.getSnapshot().safety.bufferSwitchTripped, false);
});

test('PR-A2 F-09: Type B FGC follows releasing carrier -> lift rod -> independent SOS -> wedge clamp within ASME 20–68 in', () => {
  const sim = new ElevatorSimulation();
  sim.startOverspeedTest();

  let sawCarrierStage = false;
  let sawLiftRodStage = false;
  let sawSosBeforeWedge = false;
  let sawWedgeStage = false;

  for (let i = 0; i < 12 * 120; i += 1) {
    sim.stepFixed();
    const saf = sim.getSnapshot().safety;
    if (saf.fgcStage === 'CARRIER_RELEASE') sawCarrierStage = true;
    if (saf.fgcStage === 'LIFT_ROD') sawLiftRodStage = true;
    if (saf.sosTripped && !saf.fgcEngaged) sawSosBeforeWedge = true;
    if (saf.fgcStage === 'WEDGE_CLAMPED') sawWedgeStage = true;
    if (saf.fgcEngaged && Math.abs(sim.getSnapshot().mechanics.carV) < 0.02) break;
  }

  const finalSaf = sim.getSnapshot().safety;
  assert.equal(sawCarrierStage, true, 'FGC must pass through CARRIER_RELEASE stage');
  assert.equal(sawLiftRodStage, true, 'FGC must pass through LIFT_ROD stage');
  assert.equal(sawSosBeforeWedge, true, 'Independent SOS switch must trip during lift-rod stroke before full wedge clamp');
  assert.equal(sawWedgeStage, true, 'FGC must reach WEDGE_CLAMPED stage');
  assert.equal(finalSaf.sosTripped, true);
  assert.ok(
    finalSaf.fgcStopDistanceIn >= 20 && finalSaf.fgcStopDistanceIn <= 68,
    `FGC stopping distance must stay within ASME 20–68 in, got ${finalSaf.fgcStopDistanceIn.toFixed(1)} in`
  );
});
