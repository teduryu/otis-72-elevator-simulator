import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ElevatorSimulation } from '../src/sim/elevatorSim.js';
import {
  RELAY_LABELS,
  PHASE_LABELS,
  BRAKE_STAGE_LABELS,
  DOOR_STATE_LABELS,
  MG_STATE_LABELS,
  TEST_MODE_LABELS,
} from '../src/ui/telemetryHud.js';
import { INTERACTIVE_TYPES } from '../src/ui/interactionDispatcher.js';
import { computeSourceMix, ACOUSTIC_ZONES } from '../src/audio/spatialMixer.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Audit Contract A-34: HUD enum maps cover all sim phases, door states, test/service modes, and 24 relays', () => {
  const sim = new ElevatorSimulation();
  const snap = sim.getSnapshot();

  const relayKeys = RELAY_LABELS.map(([k]) => k);
  for (const key of Object.keys(snap.controller.relays)) {
    assert.ok(relayKeys.includes(key), `Relay ${key} missing from HUD RELAY_LABELS`);
  }
  assert.equal(RELAY_LABELS.length, 24);
  const phaseSources = read('src/sim/controller69UA.js') + '\n' + read('src/sim/elevatorSim.js');
  const emittedPhases = new Set(
    [...phaseSources.matchAll(/phase\s*=\s*'([A-Z0-9_]+)'/g)].map((m) => m[1])
  );
  assert.ok(emittedPhases.size >= 7, 'Expected at least 7 distinct sim phases');
  for (const phase of [...emittedPhases, 'WAIT_MG', 'SAFETY_TRIP', 'INSPECTION', 'OVERSPEED_TEST', 'BUFFER_TEST', 'CWT_BUFFER_TEST']) {
    assert.ok(PHASE_LABELS[phase], `Missing PHASE_LABELS.${phase}`);
  }
  for (const ds of ['CLOSED', 'UNLOCKING', 'OPENING', 'OPEN', 'CLOSING', 'LOCKING']) {
    assert.ok(DOOR_STATE_LABELS[ds], `Missing DOOR_STATE_LABELS.${ds}`);
  }
  for (const tm of ['NORMAL', 'OVERSPEED_TEST', 'BUFFER_TEST', 'CWT_BUFFER_TEST', 'INSPECTION']) {
    assert.ok(TEST_MODE_LABELS[tm], `Missing TEST_MODE_LABELS.${tm}`);
  }
  for (const mg of ['OFF', 'WYE_START', 'DELTA_RUN']) {
    assert.ok(MG_STATE_LABELS[mg], `Missing MG_STATE_LABELS.${mg}`);
  }
  for (const bs of ['SET', 'PICKING', 'HOLDING', 'SETTING']) {
    assert.ok(BRAKE_STAGE_LABELS[bs], `Missing BRAKE_STAGE_LABELS.${bs}`);
  }
});

test('Audit Contract A-34: all 14 INTERACTIVE_TYPES are tagged in src/scene/ and PBR maps are wired', () => {
  const sceneFiles = [
    'src/scene/machineRoom/index.js',
    'src/scene/machineRoom/otis72Machine.js',
    'src/scene/machineRoom/governorTypeF.js',
    'src/scene/hoistway/pitEquipment.js',
    'src/scene/carLanding/carSlingAndCab.js',
    'src/scene/carLanding/door6970A.js',
    'src/scene/carLanding/landingFixtures.js',
  ];
  const combined = sceneFiles.map(read).join('\n');
  for (const t of INTERACTIVE_TYPES) {
    assert.ok(
      combined.includes(`'${t}'`) || combined.includes(`"${t}"`),
      `Interactive type "${t}" not found in any scene builder`
    );
  }
  const matSrc = read('src/scene/machineRoom/materials.js');
  assert.match(matSrc, /attachIndustrialPbrMaps\(mats\)/);
});

test('Audit Contract A-35..A-39: static rope tensions, clamped thermal dt, resets, cam step 4, and dwell suppression', () => {
  const sim = new ElevatorSimulation();

  // A-35: static hold updates tensions & zeros driveSheaveOmegaRadS
  sim.setPassengerLoad(1588);
  sim.stepFixed(1 / 120);
  const mSnap = sim.getSnapshot().mechanics;
  assert.equal(mSnap.driveSheaveOmegaRadS, 0);
  assert.ok(mSnap.tensionCarSideN > mSnap.tensionCwtSideN, 'Loaded car static tension should exceed CWT tension');

  // A-36: large dt thermal step never overshoots target
  sim.drive.step(500, {
    mgRunCmd: true,
    doorClosed: true,
    direction: 0,
    allowRelevel: false,
    suicideClosed: true,
    targetVoltageRatio: 0,
    driveOmegaRadS: 0,
  });
  assert.ok(Number.isFinite(sim.drive.windingTempC) && sim.drive.windingTempC <= sim.drive.windingTempMaxC);
  assert.ok(sim.drive.gridResistorTempNorm >= 0 && sim.drive.gridResistorTempNorm <= 1);

  // A-37: resetFaults clears relays.OL; resetGovernorManual clears govOverspeedDir/fgcTripY
  sim.triggerOverloadFault();
  assert.equal(sim.controller.relays.OL, true);
  sim.controller.resetFaults();
  assert.equal(sim.controller.relays.OL, false);

  sim.safety.govOverspeedDir = -1;
  sim.safety.fgcTripY = 12.3;
  sim.safety.fgcStopDistanceM = 1.1;
  sim.safety.fgcEngaged = false;
  assert.equal(sim.safety.resetGovernorManual(), true);
  assert.equal(sim.safety.govOverspeedDir, 0);
  assert.equal(sim.safety.fgcTripY, null);
  assert.equal(sim.safety.fgcStopDistanceM, 0);

  // A-38: 6850BJ slowdownCamStep reaches step 4 relative to distant targetFloor
  sim.selector.update(sim.selector.getFloorY(1), 2.0, 5);
  assert.equal(sim.selector.slowdownCamStep, 4);

  // A-39: pickNextTarget prefers same-direction hall calls & door exposes nudgingBuzzer
  sim.controller.travelDir = 1;
  sim.controller.carCalls.clear();
  sim.controller.hallUpCalls.add(6);
  sim.controller.hallDownCalls.add(3);
  assert.equal(sim.controller.pickNextTarget(2), 6, 'Upward travel should prefer UP hall call over opposing DOWN call');

  sim.door.triggerNudging();
  sim.door.state = 'CLOSING';
  assert.equal(sim.door.getState().nudgingBuzzer, true);
});

test('Audit Contract A-41..A-45: spatialMixer NaN safety, deduplicated CSS, CWT button, and 45/45 plan ledger', () => {
  const mix = computeSourceMix({ x: NaN, y: Infinity, z: 0, zone: ACOUSTIC_ZONES.CAB_INTERIOR }, { x: NaN, y: 0, z: 0 }, ACOUSTIC_ZONES.CAB_INTERIOR);
  assert.ok(Number.isFinite(mix.distance) && Number.isFinite(mix.gain) && Number.isFinite(mix.pan));

  const css = read('styles.css');
  assert.equal((css.match(/\.mini-btn\.active\s*\{/g) || []).length, 1, '.mini-btn.active should be defined once');
  assert.match(css, /height:\s*100dvh;/);

  const html = read('index.html');
  assert.match(html, /id="btn-test-cwt-buffer"/);

  const plan = read('docs/AUDIT_REMEDIATION_PLAN.md');
  assert.match(plan, /45 \/ 45/);
  assert.doesNotMatch(plan, /- \[ \] \*\*A-/);

  const fidelity = read('docs/FIDELITY_PLAN.md');
  assert.match(fidelity, /StereoPannerNode/);
});
