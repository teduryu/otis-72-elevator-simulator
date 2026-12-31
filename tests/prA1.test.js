import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BUILDING_SPEC,
  SAFETY_HOISTWAY_SPEC,
  MACHINE_72_SPEC,
  computeBuildingElevations,
} from '../src/specs/index.js';
import { ElevatorSimulation } from '../src/sim/elevatorSim.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

test('PR-A1 F-01: L7S final limits derive from SSOT (0.3 m) and trip symmetrically at lower & upper overtravel', () => {
  const sim = new ElevatorSimulation();
  const elev = computeBuildingElevations(BUILDING_SPEC);
  const offset = SAFETY_HOISTWAY_SPEC.limitsAndComp.finalLimitOffset.value;
  const s0 = sim.getSnapshot();

  assert.equal(offset, 0.3);
  assert.equal(s0.safety.finalLimitOffsetM, offset);
  assert.ok(Math.abs(s0.safety.lowerFinalLimitY - (elev.bottomFloorY - offset)) < 1e-9);
  assert.ok(Math.abs(s0.safety.upperFinalLimitY - (elev.topFloorY + offset)) < 1e-9);

  // Lower L7S must NOT trip at -0.15 m, MUST trip at -0.31 m
  sim.mechanics.carY = elev.bottomFloorY - 0.15;
  sim.stepFixed();
  assert.equal(sim.getSnapshot().safety.lowerFinalLimitTripped, false);

  sim.mechanics.carY = elev.bottomFloorY - 0.31;
  sim.stepFixed();
  const sLow = sim.getSnapshot();
  assert.equal(sLow.safety.lowerFinalLimitTripped, true);
  assert.equal(sLow.safety.safetyStringOpen, true);

  // Upper L7S must NOT trip at +0.15 m, MUST trip at +0.31 m
  sim.resetSafety();
  sim.mechanics.carY = elev.topFloorY + 0.15;
  sim.stepFixed();
  assert.equal(sim.getSnapshot().safety.upperFinalLimitTripped, false);

  sim.mechanics.carY = elev.topFloorY + 0.31;
  sim.stepFixed();
  const sHigh = sim.getSnapshot();
  assert.equal(sHigh.safety.upperFinalLimitTripped, true);
  assert.equal(sHigh.safety.safetyStringOpen, true);
});

test('PR-A1 F-02: 2:1 roping secondary sheave axial offset derives from MACHINE_72_SPEC SSOT (no 0.004 hardcode)', () => {
  const ropingSrc = fs.readFileSync(path.join(rootDir, 'src/scene/hoistway/roping2to1.js'), 'utf8');
  assert.match(ropingSrc, /MACHINE_72_SPEC\.secondarySheaveAxialOffset\.value/);
  assert.equal(/\bgx\s*\+\s*0\.004\b/.test(ropingSrc), false, 'roping2to1.js must not hardcode 0.004 m offset');
  assert.ok(Math.abs(MACHINE_72_SPEC.secondarySheaveAxialOffset.value - (5 / 16) * 0.0254) < 1e-9);
});

test('PR-A1 F-03: Separate Car Gate Switch (GS) and 10-floor series 6940A Door Interlocks (DL) gate movement independently', () => {
  const sim = new ElevatorSimulation();
  const y0 = sim.getSnapshot().mechanics.carY;

  // 1. Unlock a non-active floor (5F) via emergency drop/lunar key -> DL opens, GS remains closed, car cannot move
  sim.setLandingDoorLock(5, false);
  sim.pressCarCall(8);
  for (let i = 0; i < 3 * 120; i += 1) sim.stepFixed();
  const s5 = sim.getSnapshot();
  assert.equal(s5.door.gateSwitchClosed, true, 'GS must stay closed when only 5F hoistway door is unlocked');
  assert.equal(s5.door.allLandingLocksClosed, false, 'Series DL must open when 5F hoistway door is unlocked');
  assert.equal(s5.door.landingLocks[4], false);
  assert.equal(s5.controller.relays.GS, true);
  assert.equal(s5.controller.relays.DL, false);
  assert.equal(s5.mechanics.carY, y0, 'Car must not depart while 5F landing lock is open');

  // 2. Relock 5F, then inject Car Gate Switch (GS) fault -> GS opens, all 10 DL remain closed, car cannot move
  sim.setLandingDoorLock(5, true);
  sim.setGateSwitchFault(true);
  for (let i = 0; i < 3 * 120; i += 1) sim.stepFixed();
  const sGs = sim.getSnapshot();
  assert.equal(sGs.door.gateSwitchClosed, false);
  assert.equal(sGs.door.allLandingLocksClosed, true);
  assert.equal(sGs.controller.relays.GS, false);
  assert.equal(sGs.controller.relays.DL, true);
  assert.equal(sGs.mechanics.carY, y0, 'Car must not depart while Car Gate Switch GS is open');

  // 3. Normal 2-stage unlock order: DL opens while GS is still closed, then GS opens when panels slide
  const simDoor = new ElevatorSimulation();
  simDoor.requestDoorOpen();
  let sawDlOpenBeforeGs = false;
  let sawBothOpen = false;
  for (let i = 0; i < 3 * 120; i += 1) {
    simDoor.stepFixed();
    const d = simDoor.getSnapshot().door;
    if (!d.allLandingLocksClosed && d.gateSwitchClosed) sawDlOpenBeforeGs = true;
    if (!d.allLandingLocksClosed && !d.gateSwitchClosed) {
      sawBothOpen = true;
      break;
    }
  }
  assert.equal(sawDlOpenBeforeGs, true, '6940A DL must open during UNLOCKING before car door slides open GS');
  assert.equal(sawBothOpen, true, 'GS must open once car door panels slide open');
});

test('PR-A1 F-04: Type F Governor electrical OS trips on upward overspeed without clamping downward mechanical FGC', () => {
  const sim = new ElevatorSimulation();
  sim.mechanics.carY = sim.selector.getFloorY(5);
  sim.mechanics.carV = 2.95; // ~581 fpm upward (> 563 fpm electrical OS limit)
  sim.stepFixed();

  const sUp = sim.getSnapshot();
  assert.equal(sUp.safety.govElectricalTripped, true, 'Electrical OS must trip on upward overspeed');
  assert.equal(sUp.safety.govOverspeedDir, 1);
  assert.equal(sUp.safety.govMechanicalTripped, false, 'Mechanical downward jaws must not clamp on upward overspeed');
  assert.equal(sUp.safety.fgcEngaged, false);
  assert.equal(sUp.safety.safetyStringOpen, true);

  // Reset and verify downward mechanical trip (> 600 fpm) through FGC actuation chain (~0.1 s)
  sim.resetSafety();
  sim.mechanics.carY = sim.selector.getFloorY(5);
  sim.mechanics.carV = -3.15; // ~620 fpm downward
  for (let i = 0; i < 12; i += 1) sim.stepFixed();
  const sDown = sim.getSnapshot();
  assert.equal(sDown.safety.govElectricalTripped, true);
  assert.equal(sDown.safety.govOverspeedDir, -1);
  assert.equal(sDown.safety.govMechanicalTripped, true);
  assert.equal(sDown.safety.fgcEngaged, true);
});

test('PR-A1 F-05: 6850BJ TS, comp/gov tension switches, PR phase fault & latched I^2*t thermal OL open protection string', () => {
  const sim = new ElevatorSimulation();
  const y0 = sim.getSnapshot().mechanics.carY;

  // 1. 6850BJ Slack Tape Switch (TS)
  sim.setSelectorTapeBroken(true);
  sim.pressCarCall(4);
  for (let i = 0; i < 120; i += 1) sim.stepFixed();
  let s = sim.getSnapshot();
  assert.equal(s.selector.slackTapeSwitchOpen, true);
  assert.equal(s.safety.safetyStringOpen, true);
  assert.equal(s.controller.relays.TS, false);
  assert.equal(s.controller.relays.SF, false);
  assert.equal(s.controller.relays.P, false);
  assert.equal(s.mechanics.carY, y0);

  // 2. Compensating sheave & Governor tension sheave pit switches
  sim.resetSafety();
  sim.setCompSheaveSwitchOpen(true);
  sim.stepFixed();
  assert.equal(sim.getSnapshot().safety.safetyStringOpen, true);

  sim.resetSafety();
  sim.setGovTensionSwitchOpen(true);
  sim.stepFixed();
  assert.equal(sim.getSnapshot().safety.safetyStringOpen, true);

  // 3. Phase Reversal / Open-Phase (PR) relay fault
  sim.resetSafety();
  sim.setPhaseFault(true);
  sim.pressCarCall(4);
  for (let i = 0; i < 120; i += 1) sim.stepFixed();
  s = sim.getSnapshot();
  assert.equal(s.controller.relays.PR, false);
  assert.equal(s.controller.relays.P, false);
  assert.equal(s.mechanics.carY, y0);

  // 4. Thermal Overload (OL) I^2*t latch under sustained overcurrent (> 270 A)
  sim.resetSafety();
  for (let i = 0; i < 3 * 120; i += 1) {
    sim.controller.syncAuxiliaryRelays({
      dt: 1 / 120,
      drive: { mgState: 'DELTA_RUN', armatureCurrentA: 370 }, // +100 A excess -> 10,000 A^2/s -> trips in 1.8 s
      door: sim.door,
      selector: sim.selector,
      mechanics: sim.mechanics,
      safetyStringOpen: false,
    });
  }
  s = sim.getSnapshot();
  assert.equal(s.controller.overloadTripped, true, 'Sustained overcurrent must latch OL thermal trip');
  assert.equal(s.controller.relays.OL, true);
  assert.equal(s.controller.relays.SF, false);

  // Remains latched even after current drops to 0 A until resetSafety()
  sim.controller.syncAuxiliaryRelays({
    dt: 1 / 120,
    drive: { mgState: 'DELTA_RUN', armatureCurrentA: 0 },
    door: sim.door,
    selector: sim.selector,
    mechanics: sim.mechanics,
    safetyStringOpen: false,
  });
  assert.equal(sim.getSnapshot().controller.overloadTripped, true);

  sim.resetSafety();
  assert.equal(sim.getSnapshot().controller.overloadTripped, false);

  // 5. B1 brake holding auxiliary relay energizes during normal run
  sim.pressCarCall(5);
  let sawB1 = false;
  for (let i = 0; i < 12 * 120; i += 1) {
    sim.stepFixed();
    if (sim.getSnapshot().controller.relays.B1) {
      sawB1 = true;
      break;
    }
  }
  assert.equal(sawB1, true, 'B1 auxiliary brake holding relay must energize once brake reaches HOLDING stage');
});
