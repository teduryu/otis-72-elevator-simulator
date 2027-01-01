import test from 'node:test';
import assert from 'node:assert/strict';
import { ElevatorSimulation } from '../src/sim/elevatorSim.js';
import { dispatchInteractiveAction, INTERACTIVE_TYPES } from '../src/ui/interactionDispatcher.js';

function stepSec(sim, sec) {
  const steps = Math.round(sec * 120);
  for (let i = 0; i < steps; i += 1) sim.stepFixed(1 / 120);
}

test('PR-E1 F-26: Fire Service Phase I recalls to 1F, cancels calls & holds doors open; Phase II & Independent ignore hall calls', () => {
  const sim = new ElevatorSimulation();
  // Move car to 4F first
  sim.mechanics.carY = sim.selector.getFloorY(4);
  sim.selector.update(sim.mechanics.carY, 0);
  sim.pressCarCall(8);
  sim.pressHallCall(6, 1);

  // Trigger Fire Phase I -> clears calls, ignores new calls, recalls to 1F
  sim.setServiceMode('FIRE_PHASE_1');
  assert.equal(sim.getSnapshot().controller.serviceMode, 'FIRE_PHASE_1');
  assert.deepEqual(sim.getSnapshot().controller.carCalls, [1]);
  assert.equal(sim.getSnapshot().controller.hallUpCalls.length, 0);

  sim.pressCarCall(9);
  sim.pressHallCall(5, -1);
  assert.deepEqual(sim.getSnapshot().controller.carCalls, [1], 'Phase I must reject new car calls');
  assert.equal(sim.getSnapshot().controller.hallDownCalls.length, 0, 'Phase I must reject new hall calls');

  stepSec(sim, 18);
  const snapRecall = sim.getSnapshot();
  assert.equal(snapRecall.selector.currentFloor, 1, 'Phase I must arrive at 1F recall floor');
  assert.equal(snapRecall.controller.fireRecallComplete, true);
  assert.ok(snapRecall.door.state === 'OPEN' || snapRecall.door.state === 'OPENING', 'Phase I must hold doors open at 1F');

  // Switch to Fire Phase II -> ignores hall calls, accepts car calls, suppresses auto-close dwell
  sim.setServiceMode('FIRE_PHASE_2');
  sim.pressHallCall(4, 1);
  sim.pressCarCall(4);
  assert.equal(sim.getSnapshot().controller.hallUpCalls.length, 0, 'Phase II must ignore hall calls');
  assert.deepEqual(sim.getSnapshot().controller.carCalls, [4], 'Phase II must accept car calls');

  // Switch to Independent Service -> ignores hall calls, accepts car calls
  sim.setServiceMode('INDEPENDENT');
  sim.pressHallCall(3, 1);
  sim.pressCarCall(3);
  assert.equal(sim.getSnapshot().controller.hallUpCalls.length, 0, 'Independent mode must ignore hall calls');
  assert.ok(sim.getSnapshot().controller.carCalls.includes(3), 'Independent mode must accept car calls');
});

test('PR-E1 F-26: MG set auto-shuts down after idle standby and restarts via Y-Delta on next call', () => {
  const sim = new ElevatorSimulation();
  sim.drive.mgState = 'DELTA_RUN';
  sim.drive.mgRpm = 1800;
  sim.controller.mgIdleShutdownSec = 2.0; // Shorten timer for fast deterministic test

  stepSec(sim, 2.5);
  assert.equal(sim.getSnapshot().controller.mgAutoShutdownActive, true, 'MG auto-shutdown must engage after idle delay');
  assert.equal(sim.getSnapshot().controller.relays.MG, false, 'MG contactor must drop during auto-shutdown');

  // Let MG coast down, then press a call -> must re-energize MG and enter WAIT_MG / Y-Delta restart
  stepSec(sim, 5.0);
  sim.pressCarCall(2);
  stepSec(sim, 0.2);
  assert.equal(sim.getSnapshot().controller.relays.MG, true, 'Next call must re-energize MG');
  assert.equal(sim.getSnapshot().controller.mgAutoShutdownActive, false);
});

test('PR-E1 F-27: Fault injection sandbox covers 1LS/2LS failure, Drop Key DL unlock, tape break TS & OL thermal trip', () => {
  const sim = new ElevatorSimulation();

  // 1LS/2LS fault disables terminal slowdown switch even at 1F
  sim.stepFixed(1 / 120);
  assert.equal(sim.getSnapshot().safety.normalLimit1LS, true);
  sim.setLimits1LS2LSFault(true);
  sim.stepFixed(1 / 120);
  assert.equal(sim.getSnapshot().safety.normalLimit1LS, false, '1LS/2LS fault must disable normalLimit1LS');
  sim.setLimits1LS2LSFault(false);

  // Drop Key 4F unlock opens DL
  sim.setLandingDoorLock(4, false);
  assert.equal(sim.getSnapshot().door.allLandingLocksClosed, false);
  sim.setLandingDoorLock(4, true);

  // Tape break opens TS
  sim.setSelectorTapeBroken(true);
  sim.stepFixed(1 / 120);
  assert.equal(sim.getSnapshot().controller.relays.TS, false);
  sim.setSelectorTapeBroken(false);

  // Suicide circuit open fault surfaces in ops snapshot & drive state
  sim.setSuicideCircuitOpen(true);
  sim.stepFixed(1 / 120);
  assert.equal(sim.getSnapshot().ops.suicideCircuitOpen, true);
  sim.setSuicideCircuitOpen(false);

  // Thermal OL trip latches OL
  sim.triggerOverloadFault();
  sim.stepFixed(1 / 120);
  assert.equal(sim.getSnapshot().controller.overloadTripped, true);
  assert.equal(sim.getSnapshot().controller.relays.OL, true);
});

test('PR-E1 F-28: Authentic FGC recovery requires INS upward creep to release wedges before manual governor reset', () => {
  const sim = new ElevatorSimulation();
  sim.startOverspeedTest();
  stepSec(sim, 4.0);
  assert.equal(sim.getSnapshot().safety.fgcEngaged, true, 'FGC must engage during overspeed test');
  assert.equal(sim.getSnapshot().safety.govMechanicalTripped, true);

  // Trying to reset governor while wedges are still clamped must fail
  assert.equal(sim.resetGovernorManual(), false, 'Governor manual reset must be rejected while FGC wedges remain clamped');

  // Enter authentic recovery -> creep upward in INSPECTION to release wedges -> then manual governor reset succeeds
  sim.startAuthenticFgcRecovery();
  assert.equal(sim.getSnapshot().safety.recoveryStage, 'WEDGE_RELEASE_NEEDED');
  sim.setInspectionCommand(1);
  stepSec(sim, 1.8);
  sim.setInspectionCommand(0);

  const midSnap = sim.getSnapshot();
  assert.equal(midSnap.safety.fgcEngaged, false, 'Upward INS creep must mechanically release FGC wedges');
  assert.equal(midSnap.safety.govMechanicalTripped, true, 'Governor latch must remain until manually reset in machine room');
  assert.equal(midSnap.safety.recoveryStage, 'GOV_RESET_NEEDED');

  assert.equal(sim.resetGovernorManual(), true, 'Manual governor reset must succeed after wedges release');
  assert.equal(sim.getSnapshot().safety.govMechanicalTripped, false);
  assert.equal(sim.getSnapshot().safety.testMode, 'NORMAL');
});

test('PR-E1 F-29: New 3D raycast controls dispatch doorOpen, doorClose, fireRecall, mainDisconnect, manualBrakeRelease & govReset', () => {
  const sim = new ElevatorSimulation();
  assert.ok(INTERACTIVE_TYPES.length >= 14, 'INTERACTIVE_TYPES should include all 8 original + 6 new F-29 controls');

  const rFire = dispatchInteractiveAction(sim, { interactiveType: 'fireRecall' }, 'click');
  assert.equal(rFire.handled, true);
  assert.equal(sim.getSnapshot().controller.serviceMode, 'FIRE_PHASE_1');
  dispatchInteractiveAction(sim, { interactiveType: 'fireRecall' }, 'click');
  assert.equal(sim.getSnapshot().controller.serviceMode, 'NORMAL');

  const rDisc = dispatchInteractiveAction(sim, { interactiveType: 'mainDisconnect' }, 'click');
  assert.equal(rDisc.tone, 'alert');
  assert.equal(sim.getSnapshot().ops.mainDisconnectOpen, true);
  dispatchInteractiveAction(sim, { interactiveType: 'mainDisconnect' }, 'click');
  assert.equal(sim.getSnapshot().ops.mainDisconnectOpen, false);

  const rBrk = dispatchInteractiveAction(sim, { interactiveType: 'manualBrakeRelease' }, 'click');
  assert.equal(rBrk.tone, 'warn');
  assert.equal(sim.getSnapshot().ops.manualBrakeReleased, true);
  dispatchInteractiveAction(sim, { interactiveType: 'manualBrakeRelease' }, 'click');

  const rOpen = dispatchInteractiveAction(sim, { interactiveType: 'doorOpen' }, 'click');
  assert.equal(rOpen.handled, true);
  const rClose = dispatchInteractiveAction(sim, { interactiveType: 'doorClose' }, 'click');
  assert.equal(rClose.handled, true);

  const rGov = dispatchInteractiveAction(sim, { interactiveType: 'govReset' }, 'click');
  assert.equal(rGov.handled, true);
});
