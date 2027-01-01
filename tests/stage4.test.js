import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ElevatorSimulation } from '../src/sim/elevatorSim.js';
import {
  INTERACTIVE_TYPES,
  dispatchInteractiveAction,
  formatInteractiveLabel,
} from '../src/ui/interactionDispatcher.js';

function stepSec(sim, sec) {
  const steps = Math.round(sec * 120);
  for (let i = 0; i < steps; i += 1) {
    sim.stepFixed(1 / 120);
  }
}

test('Stage 4 Architecture & Tag Audit: all 14 interactiveType targets exist in src/scene/ and stay decoupled from src/sim/', () => {
  const sceneFiles = [
    'src/scene/carLanding/carSlingAndCab.js',
    'src/scene/carLanding/door6970A.js',
    'src/scene/carLanding/landingFixtures.js',
    'src/scene/hoistway/pitEquipment.js',
    'src/scene/machineRoom/index.js',
    'src/scene/machineRoom/otis72Machine.js',
    'src/scene/machineRoom/governorTypeF.js',
  ];
  const combinedSceneSrc = sceneFiles
    .map((rel) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8'))
    .join('\n');

  for (const type of INTERACTIVE_TYPES) {
    assert.ok(
      combinedSceneSrc.includes(`interactiveType: '${type}'`),
      `Missing 3D interactiveType '${type}' in src/scene/`
    );
    const label = formatInteractiveLabel({ interactiveType: type, floor: 5, dir: 1 });
    assert.ok(label.length > 0, `formatInteractiveLabel must return a label for '${type}'`);
  }

  const verticalSliceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/scene/verticalSliceScene.js'),
    'utf8'
  );
  assert.ok(
    !/from\s+['"][^'"]*\/sim\//.test(verticalSliceSrc),
    'verticalSliceScene.js must not import src/sim/ directly'
  );

  const dispatcherSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/interactionDispatcher.js'),
    'utf8'
  );
  assert.ok(
    !/from\s+['"]three/.test(dispatcherSrc),
    'interactionDispatcher.js must stay headless with zero Three.js imports'
  );
});

test('Stage 4 Direct 3D Controls: COP, Hall, TOC E-Stop/INS/Jog, Pit Stop & Safety Edge dispatch faithfully', () => {
  const sim = new ElevatorSimulation();

  // 1. Hall call & Car call via 3D click
  const rHall = dispatchInteractiveAction(sim, { interactiveType: 'hallCall', floor: 4, dir: 1 }, 'click');
  assert.equal(rHall.handled, true);
  assert.ok(sim.getSnapshot().controller.hallUpCalls.includes(4));

  const rCar = dispatchInteractiveAction(sim, { interactiveType: 'carCall', floor: 6 }, 'click');
  assert.equal(rCar.handled, true);
  assert.ok(sim.getSnapshot().controller.carCalls.includes(6));

  // 2. Pit Stop Switch toggle -> SAFETY_TRIP -> re-close -> IDLE
  const rPitOpen = dispatchInteractiveAction(sim, { interactiveType: 'pitStop' }, 'click');
  assert.equal(rPitOpen.tone, 'alert');
  stepSec(sim, 0.1);
  assert.equal(sim.getSnapshot().safety.pitStopOpen, true);
  assert.equal(sim.getSnapshot().controller.phase, 'SAFETY_TRIP');

  const rPitClose = dispatchInteractiveAction(sim, { interactiveType: 'pitStop' }, 'click');
  assert.equal(rPitClose.tone, 'ok');
  stepSec(sim, 0.1);
  assert.equal(sim.getSnapshot().safety.pitStopOpen, false);
  assert.notEqual(sim.getSnapshot().controller.phase, 'SAFETY_TRIP');

  // 3. TOC E-Stop toggle
  const rStopOn = dispatchInteractiveAction(sim, { interactiveType: 'eStop' }, 'click');
  assert.equal(rStopOn.tone, 'alert');
  assert.equal(sim.getSnapshot().controller.eStop, true);
  const rStopOff = dispatchInteractiveAction(sim, { interactiveType: 'eStop' }, 'click');
  assert.equal(rStopOff.tone, 'ok');
  assert.equal(sim.getSnapshot().controller.eStop, false);

  // 4. TOC INS toggle + momentary hold-to-run Up & Down
  const rJogBeforeIns = dispatchInteractiveAction(sim, { interactiveType: 'insUp' }, 'down');
  assert.equal(rJogBeforeIns.tone, 'warn');

  const rInsOn = dispatchInteractiveAction(sim, { interactiveType: 'insToggle' }, 'click');
  assert.equal(rInsOn.tone, 'warn');
  assert.equal(sim.getSnapshot().safety.testMode, 'INSPECTION');

  // COP call must be blocked during INSPECTION
  const rBlockedCop = dispatchInteractiveAction(sim, { interactiveType: 'carCall', floor: 2 }, 'click');
  assert.equal(rBlockedCop.tone, 'warn');
  assert.equal(sim.getSnapshot().controller.carCalls.length, 0);

  const y0 = sim.getSnapshot().mechanics.carY;
  dispatchInteractiveAction(sim, { interactiveType: 'insUp' }, 'down');
  stepSec(sim, 2.5);
  const yAfterUp = sim.getSnapshot().mechanics.carY;
  assert.ok(yAfterUp > y0 + 0.3, `INS Up hold should lift car (${y0.toFixed(2)} -> ${yAfterUp.toFixed(2)})`);

  dispatchInteractiveAction(sim, { interactiveType: 'insUp' }, 'up');
  stepSec(sim, 1.0);
  assert.ok(Math.abs(sim.getSnapshot().mechanics.carV) < 0.02, 'INS Up release must stop car');

  dispatchInteractiveAction(sim, { interactiveType: 'insDown' }, 'down');
  stepSec(sim, 1.5);
  const yAfterDown = sim.getSnapshot().mechanics.carY;
  assert.ok(yAfterDown < yAfterUp - 0.15, 'INS Down hold should lower car');

  dispatchInteractiveAction(sim, { interactiveType: 'insDown' }, 'cancel');
  stepSec(sim, 1.0);
  assert.ok(Math.abs(sim.getSnapshot().mechanics.carV) < 0.02, 'INS Down cancel must stop car');

  // Exit INSPECTION
  dispatchInteractiveAction(sim, { interactiveType: 'insToggle' }, 'click');
  assert.equal(sim.getSnapshot().safety.testMode, 'NORMAL');
});

test('Stages 1–4 Full System Regression: multi-floor run, 2-stage brake, rail joints, 6940A unlock, chime & safety edge reversal', () => {
  const sim = new ElevatorSimulation();
  sim.setPassengerLoad(540);

  // Register 3F Hall Up and 7F Car Call via Stage 4 3D dispatcher
  dispatchInteractiveAction(sim, { interactiveType: 'hallCall', floor: 3, dir: 1 }, 'click');
  dispatchInteractiveAction(sim, { interactiveType: 'carCall', floor: 7 }, 'click');

  let sawBrakePicking = false;
  let sawBrakeHolding = false;
  let sawRailJointImpulse = false;
  let sawUnlockStage = false;
  let sawArrivalChime = false;
  let reversedOnSafetyEdge = false;
  let reachedFloor7 = false;

  for (let i = 0; i < 45 * 120; i += 1) {
    sim.stepFixed(1 / 120);
    const s = sim.getSnapshot();

    if (s.mechanics.brakeStage === 'PICKING') sawBrakePicking = true;
    if (s.mechanics.brakeStage === 'HOLDING') sawBrakeHolding = true;
    if (Math.abs(s.mechanics.railJointImpulse) > 0.05) sawRailJointImpulse = true;
    if (s.door.state === 'UNLOCKING' && s.door.progress === 0) sawUnlockStage = true;
    if (s.controller.arrivalLanternFloor === 3 && s.controller.arrivalLanternDir === 1) {
      sawArrivalChime = true;
    }

    // Trigger 3D safety edge once while closing at 3F
    if (
      !reversedOnSafetyEdge &&
      s.selector.currentFloor === 3 &&
      s.door.state === 'CLOSING' &&
      s.door.progress < 0.7 &&
      s.door.progress > 0.25
    ) {
      const res = dispatchInteractiveAction(sim, { interactiveType: 'safetyEdge' }, 'click');
      assert.equal(res.tone, 'warn');
      reversedOnSafetyEdge = sim.getSnapshot().door.state === 'OPENING';
    }

    if (s.selector.currentFloor === 7 && s.controller.phase === 'STOPPED_DOOR') {
      reachedFloor7 = true;
      break;
    }
  }

  assert.ok(sawBrakePicking, 'Stage 1 regression: brake must pass through PICKING');
  assert.ok(sawBrakeHolding, 'Stage 1 regression: brake must settle into HOLDING');
  assert.ok(sawRailJointImpulse, 'Stage 2 regression: 6261C must register 5.0 m rail-joint impulse');
  assert.ok(sawUnlockStage, 'Stage 3 regression: 6940A must unlock before door panels slide');
  assert.ok(sawArrivalChime, 'Stage 3 regression: 3F UP arrival lantern must trigger');
  assert.ok(reversedOnSafetyEdge, 'Stage 3+4 regression: 3D safety edge tap must reverse closing door');
  assert.ok(reachedFloor7, 'Full-system regression: car must complete 3F stop and reach 7F');
});

test('Startup Guardrail: index.html importmap pins three and three/addons/ to the exact same version', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf-8');
  const match = html.match(/<script\s+type="importmap">([\s\S]*?)<\/script>/);
  assert.ok(match, 'index.html must contain an importmap');
  const map = JSON.parse(match[1]);
  const threeUrl = map.imports?.three;
  const addonsUrl = map.imports?.['three/addons/'];
  assert.ok(threeUrl && addonsUrl, 'importmap must declare both three and three/addons/');
  const vThree = threeUrl.match(/three@([0-9]+\.[0-9]+\.[0-9]+)/);
  const vAddons = addonsUrl.match(/three@([0-9]+\.[0-9]+\.[0-9]+)/);
  assert.ok(vThree, `three import must pin an explicit version: ${threeUrl}`);
  assert.ok(vAddons, `three/addons/ import must pin an explicit version: ${addonsUrl}`);
  assert.equal(vThree[1], vAddons[1], `three (${vThree[1]}) and three/addons/ (${vAddons[1]}) versions must match`);
});

test('Startup Guardrail: all DOM IDs referenced by main/HUD/SpecLedger exist in index.html', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf-8');
  const htmlIds = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  const uiFiles = ['../src/main.js', '../src/ui/telemetryHud.js', '../src/ui/specLedgerModal.js'];
  const missing = [];
  for (const rel of uiFiles) {
    const code = fs.readFileSync(new URL(rel, import.meta.url), 'utf-8');
    for (const m of code.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)) {
      if (!htmlIds.has(m[1])) missing.push(`${rel}: #${m[1]}`);
    }
  }
  assert.deepEqual(missing, [], `Missing HTML IDs: ${missing.join(', ')}`);
});

test('Startup Guardrail: GLTFExporter is dynamically imported so optional export never blocks boot', () => {
  const exporterSrc = fs.readFileSync(new URL('../src/scene/gltfExporter.js', import.meta.url), 'utf-8');
  assert.ok(!/^import\s+.*GLTFExporter/m.test(exporterSrc), 'GLTFExporter must not be statically imported at top level');
  assert.ok(exporterSrc.includes("import('three/addons/exporters/GLTFExporter.js')"), 'GLTFExporter must be dynamically imported');
});
