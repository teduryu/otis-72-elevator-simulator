import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ElevatorSimulation } from '../src/sim/elevatorSim.js';
import { WardLeonardDrive } from '../src/sim/wardLeonard.js';
import { BUILDING_SPEC, computeBuildingElevations } from '../src/specs/index.js';

test('Ward-Leonard saturation curve matches Elevator World anchor points (0.1 A -> 10 V, 2.8 A -> 225 V)', () => {
  const wl = new WardLeonardDrive();
  assert.ok(Math.abs(wl.fieldCurrentToVoltage(0.1) - 10.0) < 0.01);
  assert.ok(Math.abs(wl.fieldCurrentToVoltage(2.8) - 225.0) < 0.01);
  // Inverse round-trip consistency
  const f = wl.voltageToFieldCurrent(225.0);
  assert.ok(Math.abs(f - 2.8) < 0.01, `Inverse 225 V -> ${f} A`);
});

test('Full 1F -> 10F -> 1F vertical slice cycle hits ~500 fpm / ~127 RPM, levels accurately, and cycles 6970A doors', () => {
  const sim = new ElevatorSimulation();
  const elev = computeBuildingElevations(BUILDING_SPEC);

  // Start at 1F with 50% load (balanced near 42.5% CWT overbalance)
  sim.setPassengerLoad(BUILDING_SPEC.ratedLoad.value * 0.425);
  sim.pressCarCall(10);

  let sawWye = false;
  let sawDelta = false;
  let maxFpm = 0;
  let maxDriveRpm = 0;
  let reached10F = false;
  let sawDoorOpenAt10F = false;

  // Simulate up to 35 seconds at 120 Hz
  for (let i = 0; i < 35 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (s.drive.mgState === 'WYE_START') sawWye = true;
    if (s.drive.mgState === 'DELTA_RUN') sawDelta = true;
    if (s.mechanics.carSpeedFpm > maxFpm) maxFpm = s.mechanics.carSpeedFpm;
    if (s.mechanics.driveRpm > maxDriveRpm) maxDriveRpm = s.mechanics.driveRpm;

    if (!reached10F && s.selector.currentFloor === 10 && s.selector.isLeveled && Math.abs(s.mechanics.carV) < 0.02) {
      reached10F = true;
      assert.ok(Math.abs(s.mechanics.carY - elev.topFloorY) < 0.015, `Level error at 10F: ${s.mechanics.carY - elev.topFloorY}`);
      assert.equal(s.controller.carCalls.includes(10), false, '10F call should clear on arrival');
      assert.ok(s.drive.suicideActive, 'Suicide circuit must engage on stop');
      assert.ok(Math.abs(s.drive.generatorVoltageV) < 1.5, `Residual voltage ${s.drive.generatorVoltageV} >= 1.5 V`);
    }
    if (reached10F && s.door.state === 'OPEN') {
      sawDoorOpenAt10F = true;
      assert.ok(s.door.openRatio > 0.99);
      assert.equal(s.door.interlockClosed, false, '6940A interlock must be open when door is open');
      break;
    }
  }

  assert.equal(sawWye, true, 'MG set must transition through WYE_START');
  assert.equal(sawDelta, true, 'MG set must reach DELTA_RUN');
  assert.ok(maxFpm >= 475 && maxFpm <= 525, `Peak speed should be ~500 fpm, got ${maxFpm.toFixed(1)} fpm`);
  assert.ok(maxDriveRpm >= 121 && maxDriveRpm <= 134, `Peak #72 RPM should be ~127 RPM, got ${maxDriveRpm.toFixed(1)} RPM`);
  assert.equal(reached10F, true, 'Car must reach and level at 10F');
  assert.equal(sawDoorOpenAt10F, true, '6970A doors must open upon arrival at 10F');

  // Now return to 1F with FULL rated load (1,588 kg) to verify regenerative braking!
  sim.setPassengerLoad(BUILDING_SPEC.ratedLoad.value);
  sim.pressCarCall(1);

  let sawRegen = false;
  let reached1F = false;
  for (let i = 0; i < 40 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (s.drive.isRegenerating) sawRegen = true;
    if (s.selector.currentFloor === 1 && s.selector.isLeveled && Math.abs(s.mechanics.carV) < 0.02 && s.controller.carCalls.length === 0) {
      reached1F = true;
      break;
    }
  }

  assert.equal(sawRegen, true, 'Full-load descent must trigger Ward-Leonard regenerative braking');
  assert.equal(reached1F, true, 'Car must return and level cleanly at 1F');
});

test('Safety Gate: car cannot move while 6940A door interlock is open or E-Stop is active', () => {
  const sim = new ElevatorSimulation();
  sim.requestDoorOpen();
  for (let i = 0; i < 2 * 120; i += 1) sim.stepFixed();
  assert.equal(sim.getSnapshot().door.interlockClosed, false);

  // Trigger E-Stop and call 5F -> car must stay stationary
  sim.setEmergencyStop(true);
  sim.pressCarCall(5);
  const startY = sim.getSnapshot().mechanics.carY;
  for (let i = 0; i < 3 * 120; i += 1) sim.stepFixed();
  assert.equal(sim.getSnapshot().mechanics.carY, startY, 'Car must not move while E-Stop is active');
});

test('Phase 5 Safety Sandbox: Type F Governor overspeed trips electrical (563 fpm) & mechanical FGC (600 fpm) and stops within ASME 20–68 in', () => {
  const sim = new ElevatorSimulation();
  sim.startOverspeedTest();

  let sawElec = false;
  let sawMech = false;
  let stopped = false;
  for (let i = 0; i < 12 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (s.safety.govElectricalTripped) sawElec = true;
    if (s.safety.govMechanicalTripped) sawMech = true;
    if (s.safety.fgcEngaged && Math.abs(s.mechanics.carV) < 0.02) {
      stopped = true;
      break;
    }
  }

  const finalSnap = sim.getSnapshot();
  assert.equal(sawElec, true, 'Type F governor must trip electrical overspeed switch at <= 563 fpm');
  assert.equal(sawMech, true, 'Type F governor must trip mechanical rope jaws at ~600 fpm');
  assert.equal(finalSnap.safety.fgcEngaged, true, 'Type B FGC must engage on rails');
  assert.equal(stopped, true, 'Type B FGC must bring overspeeding car to a complete halt');
  assert.ok(
    finalSnap.safety.fgcStopDistanceIn >= 20 && finalSnap.safety.fgcStopDistanceIn <= 68,
    `FGC stopping distance must fall within ASME 20–68 in, got ${finalSnap.safety.fgcStopDistanceIn.toFixed(1)} in`
  );
});

test('Phase 5 Safety Sandbox: Otis 2220 Oil Buffer absorbs strike within 17 in stroke and trips 3 in switch', () => {
  const sim = new ElevatorSimulation();
  sim.startBufferTest();

  let hitSwitch = false;
  let maxCompIn = 0;
  for (let i = 0; i < 12 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (s.safety.bufferSwitchTripped) hitSwitch = true;
    if (s.safety.bufferCompressionIn > maxCompIn) maxCompIn = s.safety.bufferCompressionIn;
    if (hitSwitch && Math.abs(s.mechanics.carV) < 0.02) break;
  }

  const finalSnap = sim.getSnapshot();
  assert.equal(hitSwitch, true, 'Otis 2220 buffer switch must trip at >= 3 in compression');
  assert.ok(maxCompIn >= 3.0 && maxCompIn <= 17.05, `Otis 2220 compression must stay within 17 in stroke, got ${maxCompIn.toFixed(2)} in`);
  assert.ok(Math.abs(finalSnap.mechanics.carV) < 0.05, 'Car must come to rest on Otis 2220 buffer');
  assert.ok(finalSnap.mechanics.carY >= 1.345 && finalSnap.mechanics.carY < 1.78, `Car striker must sit physically on Otis 2220 plunger (1.345..1.78 m), got ${finalSnap.mechanics.carY.toFixed(3)} m`);

  sim.resetSafety();
  const resetSnap = sim.getSnapshot();
  assert.equal(resetSnap.safety.testMode, 'NORMAL');
  assert.equal(resetSnap.safety.bufferSwitchTripped, false);
});

test('Phase 5 Safety Sandbox: Top-of-Car Inspection Mode (INS) moves at low speed only while held and stops on release', () => {
  const sim = new ElevatorSimulation();
  sim.setInspectionMode(true);
  // Spin up MG set to DELTA_RUN
  for (let i = 0; i < 6 * 120; i += 1) sim.stepFixed();

  const startY = sim.getSnapshot().mechanics.carY;
  sim.setInspectionCommand(1);
  let maxInsFpm = 0;
  for (let i = 0; i < 3 * 120; i += 1) {
    sim.stepFixed();
    const fpm = sim.getSnapshot().mechanics.carSpeedFpm;
    if (fpm > maxInsFpm) maxInsFpm = fpm;
  }
  const midY = sim.getSnapshot().mechanics.carY;
  assert.ok(midY > startY + 0.3, `INS UP must lift car, deltaY=${(midY - startY).toFixed(3)} m`);
  assert.ok(maxInsFpm > 20 && maxInsFpm < 150, `INS speed must remain below 150 fpm statutory limit, got ${maxInsFpm.toFixed(1)} fpm`);

  // Release button -> car must stop promptly
  sim.setInspectionCommand(0);
  for (let i = 0; i < 2 * 120; i += 1) sim.stepFixed();
  assert.ok(Math.abs(sim.getSnapshot().mechanics.carV) < 0.02, 'Car must stop when INS button is released');

  // INS DOWN must respect bottom normal terminal limit (L7S) and never enter pit buffer
  sim.setInspectionCommand(-1);
  for (let i = 0; i < 8 * 120; i += 1) sim.stepFixed();
  assert.ok(sim.getSnapshot().mechanics.carY >= 2.24, `INS DOWN must stop at L7S terminal limit, got ${sim.getSnapshot().mechanics.carY.toFixed(3)} m`);
});

test('Architecture Guardrail: src/sim/ has zero imports of three.js', () => {
  const simDir = path.resolve('src/sim');
  const files = fs.readdirSync(simDir).filter((f) => f.endsWith('.js'));
  assert.ok(files.length >= 7);
  for (const file of files) {
    const content = fs.readFileSync(path.join(simDir, file), 'utf8');
    assert.equal(/\bfrom\s+['"]three['"]/.test(content), false, `${file} must not import three`);
  }
});
