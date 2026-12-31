import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ElevatorSimulation } from '../src/sim/elevatorSim.js';
import { GUIDED_TOUR_STOPS, GuidedTourController } from '../src/scene/guidedTour.js';
import { flattenSpecLedger } from '../src/ui/specLedgerModal.js';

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

const CL_DIR = path.resolve(process.cwd(), 'src/scene/carLanding');
const CL_MODULES = [
  'carSlingAndCab.js',
  'door6970A.js',
  'landingFixtures.js',
  'index.js',
];

test('Phase 2–6 Scene, Audio & Tour Modules: all 3D builders + Audio + Tour + glTF Exporter stay decoupled from src/sim/', () => {
  const groups = [
    ['machineRoom', MR_DIR, MR_MODULES],
    ['hoistway', HW_DIR, HW_MODULES],
    ['carLanding', CL_DIR, CL_MODULES],
  ];
  for (const [label, dir, files] of groups) {
    for (const file of files) {
      const fullPath = path.join(dir, file);
      assert.ok(fs.existsSync(fullPath), `Missing ${label} module: ${file}`);
      const content = fs.readFileSync(fullPath, 'utf8');
      assert.ok(
        !/from\s+['"][^'"]*\/sim\//.test(content),
        `Architecture violation: src/scene/${label}/${file} must not import src/sim/ directly`
      );
    }
  }

  for (const rel of ['src/audio/elevatorAudio.js', 'src/scene/guidedTour.js', 'src/scene/gltfExporter.js']) {
    const full = path.resolve(process.cwd(), rel);
    assert.ok(fs.existsSync(full), `Missing module: ${rel}`);
    const content = fs.readFileSync(full, 'utf8');
    assert.ok(!/from\s+['"][^'"]*\/sim\//.test(content), `${rel} must not import src/sim/ directly`);
  }
});

test('Phase 6 Guided Tour & SSOT Spec Ledger: 6 tour stops cycle cleanly and ledger flattens all provenance rows', () => {
  assert.equal(GUIDED_TOUR_STOPS.length, 6);
  const visited = [];
  const tour = new GuidedTourController({
    intervalSec: 5.0,
    onStopChange: (stop, active) => {
      if (active && stop) visited.push(stop.id);
    },
  });
  tour.start();
  assert.equal(tour.active, true);
  tour.update(5.1);
  tour.next();
  tour.prev();
  tour.stop();
  assert.equal(tour.active, false);
  assert.ok(visited.length >= 3, 'Guided tour must emit stop changes');

  const rows = flattenSpecLedger();
  assert.ok(rows.length >= 50, `Expected >= 50 SSOT spec rows, got ${rows.length}`);
  assert.ok(rows.some((r) => r.status === 'verified'));
  assert.ok(rows.some((r) => r.status === 'estimated'));
  assert.ok(rows.some((r) => r.status === 'derived'));
});

test('Phase 2–5 SSOT Grounding: #72 Machine, ISO T-Rails, Otis 2220, 6261C, 6970A & 2040/TD74 derive from src/specs/', () => {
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

  const car = fs.readFileSync(path.join(CL_DIR, 'carSlingAndCab.js'), 'utf8');
  assert.ok(car.includes('wheelDiameterUS') && car.includes('rollerGuideAngleRad'));

  const door = fs.readFileSync(path.join(CL_DIR, 'door6970A.js'), 'utf8');
  assert.ok(door.includes('hangerRollerOD') && door.includes('crankAngleRad') && door.includes('vaneEngaged'));

  const landing = fs.readFileSync(path.join(CL_DIR, 'landingFixtures.js'), 'utf8');
  assert.ok(landing.includes('spiratorCloserDiameter') && landing.includes('touchTubeHeight') && landing.includes('interlockClosed'));
});

test('Snapshot Contract Guardrail: all Phase 2–6 scene & audio modules reference only valid ElevatorSimulation snapshot keys', () => {
  const sim = new ElevatorSimulation();
  const snap = sim.getSnapshot();
  assert.equal(typeof snap.simTime, 'number');
  assert.equal(typeof snap.mechanics.driveRpm, 'number');
  assert.equal(typeof snap.mechanics.ropeTravelM, 'number');
  assert.equal(typeof snap.mechanics.rollerGuideAngleRad, 'number');
  assert.equal(typeof snap.door.vaneEngaged, 'boolean');
  assert.equal(typeof snap.safety.fgcEngaged, 'boolean');
  assert.equal(typeof snap.safety.bufferCompressionM, 'number');

  const allFiles = [
    ...MR_MODULES.map((f) => path.join(MR_DIR, f)),
    ...HW_MODULES.map((f) => path.join(HW_DIR, f)),
    ...CL_MODULES.map((f) => path.join(CL_DIR, f)),
    path.resolve(process.cwd(), 'src/audio/elevatorAudio.js'),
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
