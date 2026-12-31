import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ElevatorSimulation } from '../src/sim/elevatorSim.js';

const MR_DIR = path.resolve(process.cwd(), 'src/scene/machineRoom');
const EXPECTED_MODULES = [
  'materials.js',
  'otis72Machine.js',
  'mgSet.js',
  'controller69UA.js',
  'selector6850BJ.js',
  'governorTypeF.js',
  'index.js',
];

test('Phase 2 Machine Room: all 7 modular 3D builders exist and stay decoupled from src/sim/', () => {
  for (const file of EXPECTED_MODULES) {
    const fullPath = path.join(MR_DIR, file);
    assert.ok(fs.existsSync(fullPath), `Missing Phase 2 module: ${file}`);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.ok(
      !/from\s+['"][^'"]*\/sim\//.test(content),
      `Architecture violation: src/scene/machineRoom/${file} must not import src/sim/ directly (consume snapshots only)`
    );
  }
});

test('Phase 2 Machine Room: Otis #72 Machine builder references SPL 06-6912E SSOT parameters', () => {
  const content = fs.readFileSync(path.join(MR_DIR, 'otis72Machine.js'), 'utf8');
  for (const token of [
    'driveSheaveDiameter',
    'driveSheaveGrooves',
    'groovePitch',
    'secondarySheaveDiameter',
    'secondarySheaveAxialOffset',
    'mainBrakeSpringOD',
    'lowerBrakeSpringOD',
    'magnetLeatherWasherOD',
    'brushWidth',
  ]) {
    assert.ok(content.includes(token), `otis72Machine.js should derive geometry from MACHINE_72_SPEC.${token}`);
  }
});

test('Snapshot Contract Guardrail: machineRoom modules only reference valid ElevatorSimulation snapshot keys', () => {
  const sim = new ElevatorSimulation();
  const snap = sim.getSnapshot();
  assert.equal(typeof snap.simTime, 'number');
  assert.equal(typeof snap.mechanics.driveRpm, 'number');

  for (const file of EXPECTED_MODULES) {
    const content = fs.readFileSync(path.join(MR_DIR, file), 'utf8');
    assert.ok(!content.includes('snap.timeS'), `${file} must use snap.simTime, not snap.timeS`);
    assert.ok(!content.includes('driveSheaveRpm'), `${file} must use mechanics.driveRpm, not driveSheaveRpm`);
    assert.ok(!content.includes("'STARTING_WYE'"), `${file} must use WardLeonardDrive state 'WYE_START'`);
    assert.ok(!content.includes("'RUNNING'"), `${file} must use WardLeonardDrive state 'DELTA_RUN'`);
  }
});

test('Controller 69UA Collective-Selective: picks up intermediate car call pressed mid-run', () => {
  const sim = new ElevatorSimulation();
  sim.setPassengerLoad(675);
  sim.pressCarCall(10);

  // Run 3.5 seconds so car is climbing past 1F–2F, then press 5F
  for (let i = 0; i < 3.5 * 120; i += 1) sim.stepFixed(1 / 120);
  sim.pressCarCall(5);

  let stoppedAt5 = false;
  for (let i = 0; i < 20 * 120; i += 1) {
    sim.stepFixed(1 / 120);
    const s = sim.getSnapshot();
    if (s.selector.currentFloor === 5 && s.controller.phase === 'STOPPED_DOOR') {
      stoppedAt5 = true;
      break;
    }
  }
  assert.ok(stoppedAt5, '69UA should pick up intermediate 5F call while climbing toward 10F');
});
