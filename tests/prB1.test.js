import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BUILDING_SPEC, computeBuildingElevations } from '../src/specs/index.js';
import { ElevatorSimulation } from '../src/sim/elevatorSim.js';
import {
  ACOUSTIC_ZONES,
  classifyAcousticZone,
  computeAllSourceMixes,
} from '../src/audio/spatialMixer.js';
import { ElevatorAudioEngine } from '../src/audio/elevatorAudio.js';

function createMockAudioContext() {
  const events = {
    oscillators: [],
    bufferSources: [],
    filters: [],
    panners: [],
    gains: [],
  };
  let now = 1.0;

  const makeParam = (initial = 0) => ({
    value: initial,
    calls: [],
    setValueAtTime(v, t) {
      this.value = v;
      this.calls.push({ op: 'set', v, t });
    },
    linearRampToValueAtTime(v, t) {
      this.value = v;
      this.calls.push({ op: 'lin', v, t });
    },
    exponentialRampToValueAtTime(v, t) {
      this.value = v;
      this.calls.push({ op: 'exp', v, t });
    },
    setTargetAtTime(v, t, tc) {
      this.value = v;
      this.calls.push({ op: 'target', v, t, tc });
    },
  });

  const ctx = {
    state: 'running',
    sampleRate: 8000,
    get currentTime() {
      return now;
    },
    advance(dt) {
      now += dt;
    },
    destination: { kind: 'destination' },
    resume() {
      this.state = 'running';
    },
    createGain() {
      const node = { kind: 'gain', gain: makeParam(1), connect() {} };
      events.gains.push(node);
      return node;
    },
    createBiquadFilter() {
      const node = {
        kind: 'filter',
        type: 'lowpass',
        frequency: makeParam(350),
        Q: makeParam(1),
        connect() {},
      };
      events.filters.push(node);
      return node;
    },
    createStereoPanner() {
      const node = { kind: 'panner', pan: makeParam(0), connect() {} };
      events.panners.push(node);
      return node;
    },
    createOscillator() {
      const node = {
        kind: 'osc',
        type: 'sine',
        frequency: makeParam(440),
        startedAt: null,
        stoppedAt: null,
        connect() {},
        start(t = now) {
          this.startedAt = t;
        },
        stop(t = now) {
          this.stoppedAt = t;
        },
      };
      events.oscillators.push(node);
      return node;
    },
    createBuffer(channels, length, sampleRate) {
      const data = new Float32Array(length);
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData: () => data,
      };
    },
    createBufferSource() {
      const node = {
        kind: 'bufsrc',
        buffer: null,
        loop: false,
        startedAt: null,
        stoppedAt: null,
        connect() {},
        start(t = now) {
          this.startedAt = t;
        },
        stop(t = now) {
          this.stoppedAt = t;
        },
      };
      events.bufferSources.push(node);
      return node;
    },
  };

  return { ctx, events };
}

test('PR-B1 F-10: Zone classification & spatial gain/cutoff ordering (Machine Room vs Cab vs 1F Lobby)', () => {
  const elev = computeBuildingElevations(BUILDING_SPEC);
  const mrListener = { position: { x: 2.9, y: elev.machineRoomFloorY + 2.35, z: 3.55 }, forward: { x: -0.6, y: -0.2, z: -0.7 } };
  const cabListener = { position: { x: 0, y: elev.bottomFloorY + 1.5, z: 0.2 }, forward: { x: 0, y: 0, z: 1 } };
  const topListener = { position: { x: 0.2, y: elev.bottomFloorY + 3.1, z: 0.4 }, forward: { x: 0, y: -0.2, z: -1 } };
  const pitListener = { position: { x: 1.5, y: 1.2, z: 1.5 }, forward: { x: -0.5, y: -0.1, z: -0.5 } };
  const lobbyListener = { position: { x: 0.65, y: elev.bottomFloorY + 1.65, z: 3.65 }, forward: { x: 0, y: 0, z: -1 } };

  assert.equal(classifyAcousticZone(mrListener, elev.bottomFloorY), ACOUSTIC_ZONES.MACHINE_ROOM);
  assert.equal(classifyAcousticZone(cabListener, elev.bottomFloorY), ACOUSTIC_ZONES.CAB_INTERIOR);
  assert.equal(classifyAcousticZone(topListener, elev.bottomFloorY), ACOUSTIC_ZONES.TOP_OF_CAR);
  assert.equal(classifyAcousticZone(pitListener, elev.bottomFloorY), ACOUSTIC_ZONES.PIT);
  assert.equal(classifyAcousticZone(lobbyListener, elev.bottomFloorY), ACOUSTIC_ZONES.LOBBY_1F);

  const mrMix = computeAllSourceMixes(mrListener, elev.bottomFloorY);
  const cabMix = computeAllSourceMixes(cabListener, elev.bottomFloorY);
  const lobbyMix = computeAllSourceMixes(lobbyListener, elev.bottomFloorY);

  // Machine room MG set is louder and brighter in Machine Room than in Cab or 1F Lobby
  assert.ok(mrMix.sources.mgSet.gain > cabMix.sources.mgSet.gain);
  assert.ok(mrMix.sources.mgSet.gain > lobbyMix.sources.mgSet.gain);
  assert.ok(mrMix.sources.mgSet.cutoffHz > cabMix.sources.mgSet.cutoffHz);
  assert.ok(mrMix.sources.mgSet.cutoffHz > lobbyMix.sources.mgSet.cutoffHz);

  // 1F arrival gong is louder and brighter in 1F Lobby than in Machine Room
  assert.ok(lobbyMix.sources.arrivalGong.gain > mrMix.sources.arrivalGong.gain);
  assert.ok(lobbyMix.sources.arrivalGong.cutoffHz > mrMix.sources.arrivalGong.cutoffHz);

  // Stereo pan stays strictly within [-1, 1]
  for (const bundle of [mrMix, cabMix, lobbyMix]) {
    for (const s of Object.values(bundle.sources)) {
      assert.ok(s.pan >= -1 && s.pan <= 1, `Pan out of bounds: ${s.pan}`);
    }
  }
});

test('PR-B1 Guardrail: src/audio/ has zero src/sim/ imports and adheres to Snapshot Contract', () => {
  const audioDir = path.resolve(process.cwd(), 'src/audio');
  const files = fs.readdirSync(audioDir).filter((f) => f.endsWith('.js'));
  assert.ok(files.includes('elevatorAudio.js'));
  assert.ok(files.includes('spatialMixer.js'));

  const sim = new ElevatorSimulation();
  const snap = sim.getSnapshot();
  assert.equal(typeof snap.mechanics.railJointImpulse, 'number');
  assert.equal(typeof snap.mechanics.brakeStage, 'string');
  assert.equal(typeof snap.selector.currentFloor, 'number');
  assert.equal(typeof snap.selector.advanceAngleRad, 'number');
  assert.equal(typeof snap.door.dashpotStrokeRatio, 'number');

  for (const file of files) {
    const content = fs.readFileSync(path.join(audioDir, file), 'utf8');
    assert.ok(!/from\s+['"][^'"]*\/sim\//.test(content), `${file} must not import src/sim/`);
    assert.ok(!content.includes('snap.car.'), `${file} must use snap.mechanics.*, not snap.car.*`);
    assert.ok(!content.includes('snap.timeS'), `${file} must use snap.simTime, not snap.timeS`);
    assert.ok(!content.includes('driveSheaveRpm'), `${file} must use mechanics.driveRpm, not driveSheaveRpm`);
  }
});

test('PR-B1 F-11 & F-12: Mock triggers for rail-joint impulse, brake pick/drop, selector click, nudging buzzer & brass gong partials', () => {
  const { ctx, events } = createMockAudioContext();
  const audio = new ElevatorAudioEngine({ audioContextFactory: () => ctx });
  audio.toggle();

  // Single shared AudioBuffer created once for all continuous + one-shot noise layers
  const sharedBuf = audio._noiseBuffer;
  assert.ok(sharedBuf, 'Shared white-noise AudioBuffer must be created on init');

  const sim = new ElevatorSimulation();
  const baseSnap = () => structuredClone(sim.getSnapshot());
  const cabListener = { position: { x: 0, y: 3.9, z: 0.2 }, forward: { x: 0, y: 0, z: 1 } };

  // Seed initial edge-detection state
  audio.update(baseSnap(), cabListener);
  const initOsc = events.oscillators.length;
  const initBuf = events.bufferSources.length;

  // 1. Rail joint impulse (mechanics.railJointImpulse)
  ctx.advance(0.05);
  const sRail = baseSnap();
  sRail.mechanics.carV = 2.54;
  sRail.mechanics.railJointImpulse = 0.95;
  audio.update(sRail, cabListener);
  assert.ok(events.oscillators.length > initOsc, 'Rail joint should trigger thump oscillator');
  assert.ok(events.bufferSources.length > initBuf, 'Rail joint should trigger noise burst');
  assert.equal(events.bufferSources[events.bufferSources.length - 1].buffer, sharedBuf);

  // 2. Brake PICK vs DROP metallic clunk
  const beforePickOsc = events.oscillators.length;
  ctx.advance(0.05);
  const sPick = baseSnap();
  sPick.controller.relays.BK = true;
  sPick.mechanics.brakeStage = 'PICKING';
  audio.update(sPick, cabListener);
  const pickOscCount = events.oscillators.length - beforePickOsc;
  assert.ok(pickOscCount >= 1, 'Brake PICK should trigger solenoid lift clunk');

  const beforeDropOsc = events.oscillators.length;
  ctx.advance(0.05);
  const sDrop = baseSnap();
  sDrop.controller.relays.BK = false;
  sDrop.mechanics.brakeStage = 'SETTING';
  audio.update(sDrop, cabListener);
  const dropOscCount = events.oscillators.length - beforeDropOsc;
  assert.ok(dropOscCount > pickOscCount, 'Brake DROP should trigger heavier multi-component clamp clunk than PICK');

  // 3. 6850BJ Selector mechanical click on floor step
  const beforeSelOsc = events.oscillators.length;
  ctx.advance(0.05);
  const sSel = baseSnap();
  sSel.selector.currentFloor = 2;
  audio.update(sSel, cabListener);
  assert.ok(events.oscillators.length > beforeSelOsc, 'Selector floor step should trigger mechanical click');

  // 4. 6970A Nudging buzzer (safe optional PR-C2 flag)
  const beforeNudgeOsc = events.oscillators.length;
  ctx.advance(0.05);
  const sNudge = baseSnap();
  sNudge.door.nudging = true;
  sNudge.door.state = 'CLOSING';
  sNudge.door.progress = 0.5;
  audio.update(sNudge, cabListener);
  assert.ok(events.oscillators.length > beforeNudgeOsc, 'Nudging flag should trigger buzzer pulse');

  // 5. 1F Brass arrival gong inharmonic partials (1.0, 2.76, 5.40)
  const beforeGongOsc = events.oscillators.length;
  ctx.advance(0.05);
  const sGong = baseSnap();
  sGong.controller.arrivalChimeSeq = 1;
  sGong.controller.arrivalLanternDir = 1;
  sGong.controller.arrivalLanternFloor = 1;
  audio.update(sGong, cabListener);
  const gongOscs = events.oscillators.slice(beforeGongOsc);
  assert.equal(gongOscs.length, 3, 'Single UP brass gong should spawn 3 inharmonic partials');
  const freqs = gongOscs.map((o) => o.frequency.value / 880);
  assert.ok(Math.abs(freqs[0] - 1.0) < 0.01);
  assert.ok(Math.abs(freqs[1] - 2.76) < 0.01);
  assert.ok(Math.abs(freqs[2] - 5.4) < 0.01);
});
