import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ElevatorSimulation } from '../src/sim/elevatorSim.js';
import {
  RELAY_LABELS,
  PHASE_LABELS,
  DOOR_STATE_LABELS,
  TEST_MODE_LABELS,
} from '../src/ui/telemetryHud.js';
import { formatInteractiveLabel } from '../src/ui/interactionDispatcher.js';
import { ElevatorAudioEngine } from '../src/audio/elevatorAudio.js';

test('PR-Fix-2 A-13: _collectInteractiveMeshes inherits interactiveType from parent THREE.Group', () => {
  const src = fs.readFileSync(path.resolve('src/scene/verticalSliceScene.js'), 'utf8');
  assert.ok(
    src.includes('carrier = carrier.parent') && src.includes('carrier.userData.interactiveType'),
    '_collectInteractiveMeshes must traverse parent groups for interactiveType inheritance'
  );
});

test('PR-Fix-2 A-14 & A-15: HUD label dictionaries match all sim enums and cover all 24 69UA relays', () => {
  const sim = new ElevatorSimulation();
  const snap = sim.getSnapshot();

  // All 24 relays from controller69UA must appear in RELAY_LABELS
  const simRelays = Object.keys(snap.controller.relays).sort();
  const hudRelays = RELAY_LABELS.map(([k]) => k).sort();
  assert.deepEqual(hudRelays, simRelays, 'HUD RELAY_LABELS must cover all 24 69UA relays');

  // Door states must include LOCKING (not stale RELOCKING)
  assert.ok(DOOR_STATE_LABELS.LOCKING, 'DOOR_STATE_LABELS must define LOCKING');
  assert.equal(DOOR_STATE_LABELS.RELOCKING, undefined, 'Stale RELOCKING key must be removed');

  // All emitted phases & test modes must have Japanese labels
  const requiredPhases = [
    'IDLE', 'WAIT_MG', 'CLOSE_DOOR', 'ACCEL', 'CRUISE', 'DECEL', 'LEVELING',
    'STOPPED_DOOR', 'SAFETY_TRIP', 'INSPECTION', 'INS_IDLE', 'INS_UP', 'INS_DOWN',
    'OVERSPEED_TEST', 'OVERSPEED_RUNAWAY', 'FGC_CLAMPED',
    'BUFFER_TEST', 'BUFFER_APPROACH', 'BUFFER_STRUCK',
    'CWT_BUFFER_TEST', 'CWT_BUFFER_APPROACH', 'CWT_BUFFER_STRUCK',
  ];
  for (const ph of requiredPhases) {
    assert.ok(PHASE_LABELS[ph], `Missing PHASE_LABELS entry for ${ph}`);
  }
  for (const tm of ['NORMAL', 'INSPECTION', 'OVERSPEED_TEST', 'BUFFER_TEST', 'CWT_BUFFER_TEST']) {
    assert.ok(TEST_MODE_LABELS[tm], `Missing TEST_MODE_LABELS entry for ${tm}`);
  }

  // TelemetryHud must read lowerFinalLimitTripped || upperFinalLimitTripped (never nonexistent saf.l7sTripped)
  const hudSrc = fs.readFileSync(path.resolve('src/ui/telemetryHud.js'), 'utf8');
  assert.equal(hudSrc.includes('saf.l7sTripped'), false, 'Nonexistent saf.l7sTripped reference must be removed');
  assert.ok(hudSrc.includes('saf.lowerFinalLimitTripped || saf.upperFinalLimitTripped'));
});

test('PR-Fix-2 A-17: formatInteractiveLabel distinguishes COP E-Stop from Top-of-Car E-Stop', () => {
  const copLabel = formatInteractiveLabel({ interactiveType: 'eStop', location: 'COP' });
  const tocLabel = formatInteractiveLabel({ interactiveType: 'eStop' });
  assert.ok(copLabel.includes('COP') || copLabel.includes('かご内'));
  assert.ok(tocLabel.includes('かご上'));
  assert.notEqual(copLabel, tocLabel);
});

test('PR-Fix-2 A-18 & A-19: Audio toggle handles rejected resume safely and manual brake drop fires clunk when BK is false', () => {
  const mockParam = () => ({
    value: 0,
    setValueAtTime() {},
    setTargetAtTime() {},
    exponentialRampToValueAtTime() {},
    linearRampToValueAtTime() {},
  });
  const mockNode = () => ({
    gain: mockParam(),
    frequency: mockParam(),
    Q: mockParam(),
    pan: mockParam(),
    type: 'sine',
    loop: false,
    buffer: null,
    connect() { return this; },
    disconnect() {},
    start() {},
    stop() {},
  });
  class MockAudioContext {
    constructor() {
      this.state = 'suspended';
      this.currentTime = 1;
      this.sampleRate = 44100;
      this.destination = {};
    }
    resume() { return Promise.reject(new Error('autoplay blocked')); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    createGain() { return mockNode(); }
    createOscillator() { return mockNode(); }
    createBiquadFilter() { return mockNode(); }
    createStereoPanner() { return mockNode(); }
    createBufferSource() { return mockNode(); }
    createBuffer() { return { getChannelData: () => new Float32Array(16) }; }
  }
  const prevWin = globalThis.window;
  globalThis.window = { AudioContext: MockAudioContext };
  try {
    const audio = new ElevatorAudioEngine();
    assert.equal(audio.toggle(), true);
    assert.equal(audio.toggle(), false);
    if (audio._suspendTimer) clearTimeout(audio._suspendTimer);

    const clunks = [];
    audio.enabled = true;
    audio._syncSeeded = true;
    audio.prevBrakeStage = 'SET';
    audio.prevRelays = { BK: false };
    audio._playBrakeClunk = (pick) => clunks.push(pick ? 'PICK' : 'DROP');

    const sim = new ElevatorSimulation();
    const base = sim.getSnapshot();
    base.controller.relays.BK = false;

    base.mechanics.brakeStage = 'PICKING';
    audio.update(base);
    base.mechanics.brakeStage = 'HOLDING';
    audio.update(base);
    base.mechanics.brakeStage = 'SETTING';
    audio.update(base);

    assert.deepEqual(clunks, ['PICK', 'DROP'], 'Manual brake lift and release must fire both PICK and DROP clunks');
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});
