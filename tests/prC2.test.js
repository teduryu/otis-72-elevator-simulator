import test from 'node:test';
import assert from 'node:assert/strict';
import { ElevatorSimulation } from '../src/sim/elevatorSim.js';
import { DoorOperator6970A } from '../src/sim/door6970.js';
import { MACHINE_72_SPEC, CAR_LANDING_SPEC } from '../src/specs/index.js';

test('PR-C2 F-17: Euler-Eytelwein double-wrap traction holds under normal load and slips under oil contamination', () => {
  const sim = new ElevatorSimulation();
  assert.equal(MACHINE_72_SPEC.doubleWrapArcAngleRad.value, 2 * Math.PI);

  // Normal full-load run: T1/T2 stays well below e^(mu*theta) (~2.0) -> zero slip
  sim.setPassengerLoad(1588);
  sim.pressCarCall(3);
  for (let i = 0; i < 480; i += 1) {
    sim.stepFixed(1 / 120);
  }
  const normalSnap = sim.getSnapshot();
  assert.ok(normalSnap.mechanics.tractionRatio < normalSnap.mechanics.tractionLimit, 'Normal run should stay within traction limit');
  assert.equal(normalSnap.mechanics.tractionSlipActive, false);

  // Oil contamination reduces groove mu to 25% -> traction limit drops below dynamic T1/T2 -> slip triggers
  sim.setTractionOilContamination(true);
  let slipSeen = false;
  for (let i = 0; i < 240; i += 1) {
    sim.stepFixed(1 / 120);
    if (sim.getSnapshot().mechanics.tractionSlipActive) {
      slipSeen = true;
      break;
    }
  }
  const slipSnap = sim.getSnapshot();
  assert.equal(slipSeen, true, 'Oil-contaminated U-groove must trigger traction slip');
  assert.ok(Math.abs(slipSnap.mechanics.ropeSlipDisplacementM) > 0, 'Rope slip displacement should accumulate');
});

test('PR-C2 F-18: 6970A inertia model reflects heavier 1F lobby doors & stays within ASME A17.1 kinetic energy limits', () => {
  const door = new DoorOperator6970A();
  const maxAvg = CAR_LANDING_SPEC.doorOperator.asmeMaxAvgKineticEnergyFtLbf.value;
  const maxPeak = CAR_LANDING_SPEC.doorOperator.asmeMaxPeakKineticEnergyFtLbf.value;

  // Open & close on 1F (heavier bronze doors)
  door.activeFloor = 1;
  door.requestOpen();
  for (let i = 0; i < 400; i += 1) door.step(1 / 120, true, 1);
  door.requestClose();
  for (let i = 0; i < 480; i += 1) door.step(1 / 120, true, 1);
  const f1Mass = door.effectiveMassKg;
  assert.equal(f1Mass, 57.0, '1F effective door mass should include lobbyPanelExtraMassKg (45 + 12 kg)');
  assert.ok(door.peakKineticEnergyFtLbf <= maxPeak, `1F peak KE ${door.peakKineticEnergyFtLbf} exceeds ${maxPeak}`);
  assert.ok(door.avgKineticEnergyFtLbf <= maxAvg, `1F avg KE ${door.avgKineticEnergyFtLbf} exceeds ${maxAvg}`);

  // Open on 5F (lighter upper-floor doors)
  door.resetLocks();
  door.activeFloor = 5;
  door.requestOpen();
  for (let i = 0; i < 400; i += 1) door.step(1 / 120, true, 5);
  assert.equal(door.effectiveMassKg, 45.0, '5F effective door mass should use base mass');
});

test('PR-C2 F-19: UNLOCKING requestClose() reverses cleanly to LOCKING without entering CLOSING', () => {
  const door = new DoorOperator6970A();
  door.requestOpen();
  door.step(0.05, true, 1);
  assert.equal(door.state, 'UNLOCKING');
  assert.equal(door.progress, 0);

  door.requestClose();
  assert.equal(door.state, 'LOCKING', 'requestClose() during UNLOCKING must transition to LOCKING, not CLOSING');
  for (let i = 0; i < 120; i += 1) door.step(1 / 120, true, 1);
  assert.equal(door.state, 'CLOSED');
  assert.equal(door.interlockClosed, true);
});

test('PR-C2 F-19: Electronic Detector obstruction triggers nudging mode with disabled reversal & KE <= 2.5 ft-lbf', () => {
  const door = new DoorOperator6970A();
  const maxNudgeKe = CAR_LANDING_SPEC.doorOperator.asmeNudgingMaxKeFtLbf.value;
  door.requestOpen();
  for (let i = 0; i < 360; i += 1) door.step(1 / 120, true, 2);
  assert.equal(door.state, 'OPEN');

  // Hold electronic detector beam continuously until nudging activates
  door.setElectronicDetectorObstructed(true);
  for (let i = 0; i < 2000; i += 1) {
    door.step(1 / 120, true, 2);
    if (door.nudging) break;
  }
  assert.equal(door.nudging, true, 'Continuous obstruction must activate nudging mode');
  assert.equal(door.state, 'CLOSING');
  assert.equal(door.triggerSafetyEdge(), false, 'Safety edge reversal must be disabled in nudging mode');

  // Sample closing kinetic energy during nudging
  let peakNudgeKe = 0;
  for (let i = 0; i < 300; i += 1) {
    door.step(1 / 120, true, 2);
    if (door.kineticEnergyFtLbf > peakNudgeKe) peakNudgeKe = door.kineticEnergyFtLbf;
  }
  assert.ok(peakNudgeKe <= maxNudgeKe, `Nudging KE ${peakNudgeKe} ft-lbf must stay <= ${maxNudgeKe} ft-lbf`);
});

test('PR-C2 F-20: Uncoupled 6940A landing doors self-close via Spirator spring and relock DL automatically', () => {
  const door = new DoorOperator6970A();
  // Manually prop 4F landing door open (car is on 1F)
  door.setLandingDoorManualOpen(4, 0.65, true);
  assert.equal(door.landingLocks[3], false, '4F DL must open when landing door is ajar');
  assert.equal(door.interlockClosed, false);

  // Release manual hold -> Spirator torsion spring closes door & relocks DL
  door.landingDoors[3].manualHeldOpen = false;
  for (let i = 0; i < 240; i += 1) door.step(1 / 120, false, 1);
  assert.equal(door.landingDoors[3].openRatio, 0, 'Spirator must pull 4F door completely closed');
  assert.equal(door.landingLocks[3], true, '4F DL must relock automatically once closed');
  assert.equal(door.interlockClosed, true);
});
