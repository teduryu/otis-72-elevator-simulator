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

test('Architecture Guardrail: src/sim/ has zero imports of three.js', () => {
  const simDir = path.resolve('src/sim');
  const files = fs.readdirSync(simDir).filter((f) => f.endsWith('.js'));
  assert.ok(files.length >= 6);
  for (const file of files) {
    const content = fs.readFileSync(path.join(simDir, file), 'utf8');
    assert.equal(/\bfrom\s+['"]three['"]/.test(content), false, `${file} must not import three`);
  }
});
