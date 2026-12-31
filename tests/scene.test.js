import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ElevatorSimulation } from '../src/sim/elevatorSim.js';

const MR_DIR = path.resolve(process.cwd(), 'src/scene/machineRoom');
const MR_MODULES = [
  'materials.js',
  'otis72Machine.js',
  'mgSet.js',
  'controller69UA.js',
  'selector6850BJ.js',
  'governorTypeF.js',
  'index.js',
];

const HW_DIR = path.resolve(process.cwd(), 'src/scene/hoistway');
const HW_MODULES = [
  'guideRails.js',
  'pitEquipment.js',
  'counterweight.js',
  'roping2to1.js',
  'hoistwayShaft.js',
  'index.js',
];

test('Phase 2 Machine Room: all 7 modular 3D builders exist and stay decoupled from src/sim/', () => {
  for (const file of MR_MODULES) {
    const fullPath = path.join(MR_DIR, file);
    assert.ok(fs.existsSync(fullPath), `Missing Phase 2 module: ${file}`);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.ok(
      !/from\s+['"][^'"]*\/sim\//.test(content),
      `Architecture violation: src/scene/machineRoom/${file} must not import src/sim/ directly (consume snapshots only)`
    );
  }
});

test('Phase 3 Hoistway & Pit: all 6 modular 3D builders exist and stay decoupled from src/sim/', () => {
  for (const file of HW_MODULES) {
    const fullPath = path.join(HW_DIR, file);
    assert.ok(fs.existsSync(fullPath), `Missing Phase 3 module: ${file}`);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.ok(
      !/from\s+['"][^'"]*\/sim\//.test(content),
      `Architecture violation: src/scene/hoistway/${file} must not import src/sim/ directly (consume snapshots only)`
    );
  }
});

test('Phase 2 & 3 SSOT Grounding: #72 Machine, ISO T-Rails, Otis 2220 Buffers & 2:1 Roping derive from src/specs/', () => {
  const m72 = fs.readFileSync(path.join(MR_DIR, 'otis72Machine.js'), 'utf8');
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
    assert.ok(m72.includes(token), `otis72Machine.js should derive geometry from MACHINE_72_SPEC.${token}`);
  }

  const rails = fs.readFileSync(path.join(HW_DIR, 'guideRails.js'), 'utf8');
  assert.ok(rails.includes('carRail') && rails.includes('cwtRail') && rails.includes('bladeThickness'));

  const pit = fs.readFileSync(path.join(HW_DIR, 'pitEquipment.js'), 'utf8');
  assert.ok(pit.includes('minStroke500fpm') && pit.includes('plungerDiameterEst'));

  const roping = fs.readFileSync(path.join(HW_DIR, 'roping2to1.js'), 'utf8');
  assert.ok(roping.includes('hoistRopeCount') && roping.includes('ropeTravelM'));
});

test('Snapshot Contract Guardrail: all Phase 2 & 3 scene modules reference only valid ElevatorSimulation snapshot keys', () => {
  const sim = new ElevatorSimulation();
  const snap = sim.getSnapshot();
  assert.equal(typeof snap.simTime, 'number');
  assert.equal(typeof snap.mechanics.driveRpm, 'number');
  assert.equal(typeof snap.mechanics.ropeTravelM, 'number');

  const allFiles = [
    ...MR_MODULES.map((f) => path.join(MR_DIR, f)),
    ...HW_MODULES.map((f) => path.join(HW_DIR, f)),
  ];
  for (const fullPath of allFiles) {
    const content = fs.readFileSync(fullPath, 'utf8');
    const name = path.basename(fullPath);
    assert.ok(!content.includes('snap.timeS'), `${name} must use snap.simTime, not snap.timeS`);
    assert.ok(!content.includes('driveSheaveRpm'), `${name} must use mechanics.driveRpm, not driveSheaveRpm`);
    assert.ok(!content.includes("'STARTING_WYE'"), `${name} must use WardLeonardDrive state 'WYE_START'`);
    assert.ok(!content.includes("'RUNNING'"), `${name} must use WardLeonardDrive state 'DELTA_RUN'`);
  }
});

test('Controller 69UA Collective-Selective: picks up intermediate car call pressed mid-run', () => {
  const sim = new ElevatorSimulation();
  sim.setPassengerLoad(675);
  sim.pressCarCall(10);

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
