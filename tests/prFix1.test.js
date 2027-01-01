import test from 'node:test';
import assert from 'node:assert/strict';

import { ElevatorSimulation } from '../src/sim/elevatorSim.js';
import { DoorOperator6970A } from '../src/sim/door6970.js';
import { WardLeonardDrive } from '../src/sim/wardLeonard.js';
import { POWER_CONTROL_SPEC, SAFETY_HOISTWAY_SPEC } from '../src/specs/index.js';

test('PR-Fix-1 A-01: door does not livelock between LOCKING and CLOSING when allowOpen is false', () => {
  const door = new DoorOperator6970A();
  door.requestOpen();
  door.step(0.05, true, 1);
  assert.equal(door.state, 'UNLOCKING');

  // Drop allowOpen mid-unlock -> must transition to LOCKING and finish CLOSED cleanly
  for (let i = 0; i < 120; i += 1) {
    door.step(1 / 120, false, 1);
  }
  assert.equal(door.state, 'CLOSED', 'Door must reach CLOSED instead of livelocking in LOCKING<->CLOSING');
  assert.equal(door.interlockClosed, true);
  assert.equal(door.landingLocks[0], true);
});

test('PR-Fix-1 A-02: CWT buffer overtravel clamp respects physical 17 in stroke without penetration', () => {
  const sim = new ElevatorSimulation();
  const maxStroke = SAFETY_HOISTWAY_SPEC.oilBuffer.minStroke500fpm.value;
  const maxAllowedCwtY = sim.safety.cwtBufferContactY - maxStroke;
  const cwtAtClamp = sim.mechanics.elevations.topFloorY + sim.mechanics.cwtTopOffsetM - (sim.mechanics.bufferMaxY - sim.mechanics.elevations.bottomFloorY);
  assert.ok(
    Math.abs(cwtAtClamp - maxAllowedCwtY) < 1e-4,
    `bufferMaxY clamp must align exactly to full 17 in CWT buffer compression (got cwtY=${cwtAtClamp.toFixed(4)} vs ${maxAllowedCwtY.toFixed(4)})`
  );
  sim.startCwtBufferTest();
  for (let i = 0; i < 6 * 120; i += 1) {
    sim.stepFixed(1 / 120);
  }
  const snap = sim.getSnapshot();
  const rawCwtCompression = sim.safety.cwtBufferContactY - snap.mechanics.counterweightY;
  assert.ok(
    rawCwtCompression <= maxStroke + 0.002,
    `Raw CWT buffer compression ${rawCwtCompression.toFixed(4)} m exceeds 17 in stroke (${maxStroke.toFixed(4)} m)`
  );
  assert.equal(snap.safety.cwtBufferSwitchTripped, true);
});

test('PR-Fix-1 A-03: INSPECTION mode respects buffer, governor, FGC/SOS, and E-Stop/OL cutouts', () => {
  const sim = new ElevatorSimulation();
  sim.setInspectionMode(true);
  sim.drive.mgState = 'DELTA_RUN';
  sim.drive.mgRpm = 1800;

  // Buffer switch tripped -> INS_UP must be blocked
  sim.safety.bufferSwitchTripped = true;
  sim.setInspectionCommand(1);
  sim.stepFixed(1 / 120);
  assert.equal(sim.controller.relays.UP, false, 'INS_UP must be blocked when buffer switch is tripped');
  assert.equal(sim.controller.relays.BK, false);

  // Clear buffer, trip E-Stop -> MG run command must drop
  sim.safety.bufferSwitchTripped = false;
  sim.setEmergencyStop(true);
  sim.stepFixed(1 / 120);
  assert.equal(sim.controller.relays.MG, false, 'INS MG must drop on E-Stop');

  // Authentic FGC recovery still allows UP creep when recoveryStage === WEDGE_RELEASE_NEEDED
  sim.resetSafety();
  sim.startOverspeedTest();
  for (let i = 0; i < 6 * 120; i += 1) {
    sim.stepFixed(1 / 120);
    if (sim.safety.fgcEngaged) break;
  }
  assert.equal(sim.safety.fgcEngaged, true);
  sim.startAuthenticFgcRecovery();
  sim.drive.mgState = 'DELTA_RUN';
  sim.drive.mgRpm = 1800;
  sim.setInspectionCommand(1);
  sim.stepFixed(1 / 120);
  assert.equal(sim.controller.relays.UP, true, 'Authentic FGC wedge release must still allow INS_UP creep');
});

test('PR-Fix-1 A-04: FIRE_PHASE_1 interrupts active upward run and recalls to 1F without opening doors at intermediate floors', () => {
  const sim = new ElevatorSimulation();
  sim.drive.mgState = 'DELTA_RUN';
  sim.drive.mgRpm = 1800;
  sim.pressCarCall(10);

  // Run until cruising upward past 4F
  for (let i = 0; i < 6 * 120; i += 1) {
    sim.stepFixed(1 / 120);
    if (sim.selector.currentFloor >= 4 && sim.controller.phase === 'CRUISE') break;
  }
  assert.equal(sim.controller.targetFloor, 10);

  // Engage Fire Phase I -> must redirect target below 10F and not open doors at non-recall floor
  sim.setServiceMode('FIRE_PHASE_1');
  let openedAtNonRecallFloor = false;
  for (let i = 0; i < 20 * 120; i += 1) {
    sim.stepFixed(1 / 120);
    if (sim.selector.currentFloor !== 1 && (sim.door.state === 'UNLOCKING' || sim.door.state === 'OPENING' || sim.door.state === 'OPEN')) {
      openedAtNonRecallFloor = true;
    }
    if (sim.selector.currentFloor === 1 && sim.door.state === 'OPEN') break;
  }
  assert.equal(openedAtNonRecallFloor, false, 'FIRE_PHASE_1 must not open doors at intermediate non-recall floor');
  assert.equal(sim.selector.currentFloor, 1, 'FIRE_PHASE_1 must recall to 1F');
  assert.ok(sim.controller.targetFloor !== 10, 'FIRE_PHASE_1 must interrupt original 10F target');
});

test('PR-Fix-1 A-05: mainDisconnectOpen drops P/SF/PR relays and manualBrakeReleased does not energize brake solenoid', () => {
  const sim = new ElevatorSimulation();
  sim.setMainDisconnectOpen(true);
  sim.setManualBrakeReleased(true);
  for (let i = 0; i < 60; i += 1) {
    sim.stepFixed(1 / 120);
  }
  const snap = sim.getSnapshot();
  assert.equal(snap.controller.relays.P, false, 'P relay must drop when main disconnect is open');
  assert.equal(snap.controller.relays.SF, false, 'SF relay must drop when main disconnect is open');
  assert.equal(snap.controller.relays.PR, false, 'PR relay must drop when main disconnect is open');
  assert.equal(snap.controller.relays.B1, false, 'B1 holding relay must not energize when main disconnect is open');
  assert.ok(snap.mechanics.brakeOpenRatio > 0.8, 'Manual lever must still mechanically lift brake shoes');
  assert.ok(snap.mechanics.brakeCoilCurrentA < 0.05, `Brake coil current must remain ~0 A with main disconnect open, got ${snap.mechanics.brakeCoilCurrentA}`);
});

test('PR-Fix-1 A-06: resetSafety and buffer tests clear all fault switches and oil contamination', () => {
  const sim = new ElevatorSimulation();
  sim.setSuicideCircuitOpen(true);
  sim.setMainDisconnectOpen(true);
  sim.setManualBrakeReleased(true);
  sim.setTractionOilContamination(true);

  sim.startBufferTest();
  assert.equal(sim.suicideCircuitOpen, false);
  assert.equal(sim.mainDisconnectOpen, false);
  assert.equal(sim.manualBrakeReleased, false);
  assert.equal(sim.mechanics.oilContaminated, false);

  sim.setSuicideCircuitOpen(true);
  sim.setMainDisconnectOpen(true);
  sim.setManualBrakeReleased(true);
  sim.setTractionOilContamination(true);
  sim.startCwtBufferTest();
  assert.equal(sim.suicideCircuitOpen, false);
  assert.equal(sim.mainDisconnectOpen, false);
  assert.equal(sim.manualBrakeReleased, false);
  assert.equal(sim.mechanics.oilContaminated, false);

  sim.setSuicideCircuitOpen(true);
  sim.setMainDisconnectOpen(true);
  sim.setManualBrakeReleased(true);
  sim.setTractionOilContamination(true);
  sim.resetSafety();
  assert.equal(sim.suicideCircuitOpen, false);
  assert.equal(sim.mainDisconnectOpen, false);
  assert.equal(sim.manualBrakeReleased, false);
  assert.equal(sim.mechanics.oilContaminated, false);
});

test('PR-Fix-1 A-07: update(NaN/undefined) does not poison accumulator', () => {
  const sim = new ElevatorSimulation();
  sim.update(NaN);
  sim.update(undefined);
  sim.update(-1);
  assert.equal(Number.isFinite(sim.accumulator), true);
  const t0 = sim.simTime;
  sim.update(0.05);
  assert.ok(sim.simTime > t0, 'Simulation must continue advancing after invalid frameDt');
});

test('PR-Fix-1 A-08: fgcStage stays WEDGE_CLAMPED until +0.08 m upward creep completes in authentic recovery', () => {
  const sim = new ElevatorSimulation();
  sim.startOverspeedTest();
  for (let i = 0; i < 6 * 120; i += 1) {
    sim.stepFixed(1 / 120);
    if (sim.safety.fgcEngaged) break;
  }
  assert.equal(sim.safety.fgcEngaged, true);
  sim.startAuthenticFgcRecovery();
  sim.drive.mgState = 'DELTA_RUN';
  sim.drive.mgRpm = 1800;
  sim.setInspectionCommand(1);
  sim.stepFixed(1 / 120);
  assert.equal(sim.safety.fgcEngaged, true);
  assert.equal(sim.safety.fgcStage, 'WEDGE_CLAMPED', 'fgcStage must remain WEDGE_CLAMPED until +0.08 m lift finishes');
});

test('PR-Fix-1 A-09: setLandingLock(floor, true) refuses to prove DL closed while landing door is open', () => {
  const door = new DoorOperator6970A();
  door.setLandingDoorManualOpen(5, 0.5, true);
  door.setLandingLock(5, true);
  assert.equal(door.landingLocks[4], false, '5F DL must stay open while landing door openRatio > 0.01');
  assert.equal(door.allLandingLocksClosed, false);
});

test('PR-Fix-1 A-10 & A-11 & A-12: SSOT idleShutdownSec, Kloss MG rotor integration, and consistent slip omega', () => {
  const wl = new WardLeonardDrive();
  assert.equal(wl.idleShutdownSec, POWER_CONTROL_SPEC.mgSet.mgIdleShutdownSec.value);

  // MG Y-start accelerates physically via Kloss torque (no 600 rpm/s hard floor when torque is 0)
  const k0 = wl.computeMgKloss(0, 'WYE_START');
  assert.ok(k0.torqueNm > 0);
  for (let i = 0; i < 3 * 120; i += 1) {
    wl.step(1 / 120, { mgRunCmd: true, direction: 0, targetVoltageRatio: 0, suicideClosed: true, doorClosed: true, driveOmegaRadS: 0 });
  }
  assert.equal(wl.mgState, 'DELTA_RUN', 'MG must reach DELTA_RUN cleanly via Kloss torque integration');
  assert.ok(wl.mgRpm > 1750 && wl.mgRpm <= 1805);

  // During traction slip, getDriveOmegaRadS() reflects driveSheaveOmegaRadS (sheave slip)
  const sim = new ElevatorSimulation();
  sim.setPassengerLoad(sim.mechanics.ratedLoad);
  sim.setTractionOilContamination(true);
  sim.pressCarCall(5);
  let sawSlip = false;
  for (let i = 0; i < 6 * 120; i += 1) {
    sim.stepFixed(1 / 120);
    if (sim.mechanics.tractionSlipActive) {
      sawSlip = true;
      assert.ok(
        Math.abs(sim.mechanics.getDriveOmegaRadS() - sim.mechanics.driveSheaveOmegaRadS) < 1e-6,
        'getDriveOmegaRadS() must match driveSheaveOmegaRadS during slip'
      );
      break;
    }
  }
  assert.equal(sawSlip, true);
});
