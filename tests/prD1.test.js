import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ElevatorSimulation } from '../src/sim/elevatorSim.js';

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.resolve(ROOT, rel), 'utf8');

const PR_D1_SCENE_FILES = [
  'src/scene/machineRoom/materials.js',
  'src/scene/machineRoom/otis72Machine.js',
  'src/scene/machineRoom/controller69UA.js',
  'src/scene/machineRoom/selector6850BJ.js',
  'src/scene/machineRoom/governorTypeF.js',
  'src/scene/machineRoom/index.js',
  'src/scene/hoistway/roping2to1.js',
  'src/scene/hoistway/guideRails.js',
  'src/scene/hoistway/pitEquipment.js',
  'src/scene/hoistway/hoistwayShaft.js',
  'src/scene/hoistway/counterweight.js',
  'src/scene/hoistway/index.js',
  'src/scene/carLanding/carSlingAndCab.js',
];

test('PR-D1 F-21: Machine Room L3 groups, semicircular U-grooves & InstancedMesh busbars/bolts/chain', () => {
  const mats = read('src/scene/machineRoom/materials.js');
  assert.ok(mats.includes("grooveProfile: 'U-groove'"), 'createGroovedSheaveGeometry must tag semicircular U-groove profile');
  assert.ok(mats.includes('uSegments') && mats.includes('Math.cos(theta)'), 'U-groove profile must sweep a semicircular arc');
  for (const matName of ['sightGlass', 'ceramic', 'galvanizedSteel', 'leadSeal']) {
    assert.ok(mats.includes(`${matName}:`), `materials.js should expose ${matName} material`);
  }

  const m72 = read('src/scene/machineRoom/otis72Machine.js');
  for (const tag of [
    'BedplateAnchorBolts_Instanced',
    'StatorPoleBolts_Instanced',
    'PedestalOilSightGauge',
    'Tachogenerator_Assembly',
    'DriveSheave_UGroove_30in',
    'SecondarySheave_UGroove_28in',
    'ManualBrakeReleaseLever',
    'BrakeSwitch_BS',
  ]) {
    assert.ok(m72.includes(tag), `otis72Machine.js missing F-21 sub-group: ${tag}`);
  }
  assert.ok(m72.includes('new THREE.InstancedMesh'), 'otis72Machine.js must use InstancedMesh for repeated bolts');

  const ctrl = read('src/scene/machineRoom/controller69UA.js');
  for (const tag of [
    'RearCabinetL3Details',
    'CopperBusbars_Instanced',
    'CopperFeederBuses_Instanced',
    'CeramicInsulators_Instanced',
    'WiringHarness_Rear',
    'TerminalStrips_Rear',
    'TerminalLugs_Instanced',
    'CartridgeFuses_Rear',
    'SeleniumRectifierStack',
    'SeleniumPlates_Instanced',
  ]) {
    assert.ok(ctrl.includes(tag), `controller69UA.js missing F-21 sub-group: ${tag}`);
  }
  assert.ok(
    (ctrl.match(/new THREE\.InstancedMesh/g) || []).length >= 4,
    'controller69UA.js must use InstancedMesh for repeated busbars, insulators, lugs, and rectifier plates'
  );

  const sel = read('src/scene/machineRoom/selector6850BJ.js');
  for (const tag of ['LowerSelectorSprocket', 'SelectorDriveChain', 'MasterFloorRedMark', 'SlackTapeSwitch_TS']) {
    assert.ok(sel.includes(tag), `selector6850BJ.js missing F-21 sub-group: ${tag}`);
  }
  assert.ok(sel.includes('new THREE.InstancedMesh'), 'selector6850BJ.js must use InstancedMesh for drive chain links');

  const gov = read('src/scene/machineRoom/governorTypeF.js');
  for (const tag of ['GovernorFloorRopeSleeves', 'GovernorManualResetLever', 'GovernorCalibrationSeal']) {
    assert.ok(gov.includes(tag), `governorTypeF.js missing F-21 sub-group: ${tag}`);
  }

  const mrIdx = read('src/scene/machineRoom/index.js');
  for (const tag of ['MainDisconnectSwitchBox', 'FloorCableTroughs', 'CableTroughBolts_Instanced']) {
    assert.ok(mrIdx.includes(tag), `machineRoom/index.js missing F-21 sub-group: ${tag}`);
  }
});

test('PR-D1 F-22: Hoistway, Pit & FGC L3 groups, InstancedMesh fishplates/clips/dividers & fascia toggle', () => {
  const roping = read('src/scene/hoistway/roping2to1.js');
  for (const tag of [
    'DeadEndHitchSpringsAndSockets',
    'SheaveRopeGuards',
    'SheaveArcWrapSegments',
    'TravelingCable_Catenary',
  ]) {
    assert.ok(roping.includes(tag), `roping2to1.js missing F-22 sub-group: ${tag}`);
  }
  assert.ok(roping.includes('Math.cosh'), 'Traveling cable should use a smooth catenary curve');

  const rails = read('src/scene/hoistway/guideRails.js');
  for (const tag of ['RailFishplates_5m_Instanced', 'RailClips_Instanced', 'DividerBeams_Instanced']) {
    assert.ok(rails.includes(tag), `guideRails.js missing F-22 InstancedMesh group: ${tag}`);
  }
  assert.ok(
    (rails.match(/new THREE\.InstancedMesh/g) || []).length >= 4,
    'guideRails.js must use InstancedMesh for brackets, 5.0 m fishplates, clips, and divider beams'
  );

  const pit = read('src/scene/hoistway/pitEquipment.js');
  for (const tag of ['CWTGuardScreen_Pit', 'LowerPitStopSwitch', 'PitCageWorkLight', 'PitSumpPump']) {
    assert.ok(pit.includes(tag), `pitEquipment.js missing F-22 sub-group: ${tag}`);
  }

  const shaft = read('src/scene/hoistway/hoistwayShaft.js');
  assert.ok(shaft.includes('HoistwayWireway_Vertical'), 'hoistwayShaft.js missing vertical wireway');
  assert.ok(shaft.includes('FrontFasciaPlates') && shaft.includes('setFasciaVisible'), 'hoistwayShaft.js missing toggleable fascia plates');

  const hwIdx = read('src/scene/hoistway/index.js');
  assert.ok(hwIdx.includes('setFasciaVisible'), 'hoistway/index.js must forward setFasciaVisible');

  const cwt = read('src/scene/hoistway/counterweight.js');
  assert.ok(cwt.includes('SheaveRopeGuard_CWT'), 'counterweight.js missing CWT sheave rope guard');

  const car = read('src/scene/carLanding/carSlingAndCab.js');
  for (const tag of [
    'RollerGuide6261C_RockerArm',
    'FGC_LiftRod',
    'FGC_ReleasingCarrierBracket',
    'FGC_SOS_SwitchBox',
  ]) {
    assert.ok(car.includes(tag), `carSlingAndCab.js missing F-22 sub-group: ${tag}`);
  }
});

test('PR-D1 Architecture & SSOT Guardrail: zero src/sim/ imports and valid snapshot keys across all modified scene files', () => {
  const sim = new ElevatorSimulation();
  const snap = sim.getSnapshot();

  assert.equal(typeof snap.safety.fgcStage, 'string');
  assert.equal(typeof snap.safety.fgcLiftRodProgress, 'number');
  assert.equal(typeof snap.safety.sosTripped, 'boolean');
  assert.equal(typeof snap.selector.slackTapeSwitchOpen, 'boolean');
  assert.equal(typeof snap.safety.slackTapeSwitchOpen, 'boolean');
  assert.equal(typeof snap.safety.pitStopOpen, 'boolean');
  assert.equal(typeof snap.mechanics.brakeOpenRatio, 'number');
  assert.equal(typeof snap.mechanics.carY, 'number');

  for (const rel of PR_D1_SCENE_FILES) {
    const src = read(rel);
    assert.ok(!/from\s+['"][^'"]*\/sim\//.test(src), `${rel} must not import src/sim/ directly`);
    assert.ok(!src.includes('snap.timeS'), `${rel} must not reference invalid key snap.timeS`);
    assert.ok(!src.includes('driveSheaveRpm'), `${rel} must not reference invalid key driveSheaveRpm`);
  }
});
