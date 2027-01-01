import { computeAllSourceMixes } from './spatialMixer.js';

/**
 * Phase 5 + Stage 3 + PR-B1 Web Audio API Physical-Sync Spatial Acoustic Synthesizer
 * for the Otis #72 Elevator.
 *
 * Strictly decoupled from src/sim/ — consumes snapshots + optional camera listener only.
 * Zero external audio assets — procedurally synthesizes:
 * - F-10: Zone-based distance attenuation, wall-occlusion lowpass cutoff, stereo panning
 * - F-11: Shared white-noise buffer driving:
 *     * Hoistway wind rush scaled by v^2 with bandpass sweep
 *     * DC commutator brush friction hiss scaled by |driveRpm| & armature current
 *     * 69UA contactor/relay arc-discharge snap on contactor edges
 *     * Door sill rolling rumble while door velocity is non-zero
 * - F-12: Upgraded mechanical & chime synthesis:
 *     * 5.0 m ISO rail-joint clunk/thump wired to snap.mechanics.railJointImpulse
 *     * 6850BJ selector mechanical click on floor / advance steps
 *     * 6970A door motor speed-linked whine, dashpot hiss & PR-C2 nudging buzzer hook
 *     * 2-stage #72 brake Pick/Drop metallic clunk (differentiating pick vs. drop)
 *     * 1F brass arrival gong with inharmonic partials (1.0, 2.76, 5.40) & distinct decays
 */
export class ElevatorAudioEngine {
  constructor({ audioContextFactory = null } = {}) {
    this._audioContextFactory = audioContextFactory;
    this.ctx = null;
    this.enabled = false;
    this.masterGain = null;
    this._noiseBuffer = null;

    // Continuous oscillators & buses (with per-group spatial pan + occlusion filter)
    this.mgOsc1 = null;
    this.mgOsc2 = null;
    this.mgGain = null;
    this.mgFilter = null;
    this.mgPan = null;

    this.hoistOsc = null;
    this.hoistGain = null;
    this.hoistFilter = null;
    this.hoistPan = null;

    this.brushSource = null;
    this.brushFilter = null;
    this.brushGain = null;
    this.brushPan = null;

    this.windSource = null;
    this.windFilter = null;
    this.windGain = null;
    this.windPan = null;

    this.doorOsc = null;
    this.doorGain = null;
    this.doorFilter = null;
    this.doorPan = null;

    this.doorRumbleSource = null;
    this.doorRumbleFilter = null;
    this.doorRumbleGain = null;
    this.doorRumblePan = null;

    this.dashpotSource = null;
    this.dashpotFilter = null;
    this.dashpotGain = null;
    this.dashpotPan = null;

    // Cached spatial mix from last update
    this.activeZone = 'MACHINE_ROOM';
    this._lastMix = null;

    // Edge-detection memory for transient mechanical clacks, clicks & chimes
    this._syncSeeded = false;
    this.prevRelays = {};
    this.prevBrakeStage = 'SET';
    this.prevInterlock = true;
    this.prevFgc = false;
    this.prevBufferHit = false;
    this.prevCwtBufferHit = false;
    this.prevChimeSeq = 0;
    this.prevSafetyEdge = false;
    this.prevRailImpulse = 0;
    this.prevSelectorFloor = 1;
    this.prevAdvanceStep = 0;
    this._nudgeTimer = 0;
    this._lastUpdateTime = 0;
    this._suspendTimer = null;
  }

  toggle() {
    if (!this.enabled) {
      if (this._suspendTimer) {
        clearTimeout(this._suspendTimer);
        this._suspendTimer = null;
      }
      this._init();
      if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        Promise.resolve(this.ctx.resume()).catch(() => {});
      }
      this.enabled = true;
      this._syncSeeded = false;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.32, this.ctx.currentTime, 0.05);
      }
    } else {
      this.enabled = false;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.04);
        if (typeof this.ctx.suspend === 'function') {
          this._suspendTimer = setTimeout(() => {
            this._suspendTimer = null;
            if (!this.enabled && this.ctx && this.ctx.state === 'running') {
              Promise.resolve(this.ctx.suspend()).catch(() => {});
            }
          }, 180);
        }
      }
    }
    return this.enabled;
  }

  _createNoiseBuffer() {
    if (this._noiseBuffer || !this.ctx) return this._noiseBuffer;
    const sampleRate = this.ctx.sampleRate || 44100;
    const length = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this._noiseBuffer = buffer;
    return buffer;
  }

  _createPanner() {
    if (typeof this.ctx.createStereoPanner === 'function') {
      return this.ctx.createStereoPanner();
    }
    return null;
  }

  _connectSpatialChain(sourceGain, filterNode, panNode) {
    sourceGain.connect(filterNode);
    if (panNode) {
      filterNode.connect(panNode);
      panNode.connect(this.masterGain);
    } else {
      filterNode.connect(this.masterGain);
    }
  }

  _init() {
    if (this.ctx) return;
    if (this._audioContextFactory) {
      this.ctx = this._audioContextFactory();
    } else if (typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    } else {
      return;
    }

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0;
    this.masterGain.connect(this.ctx.destination);

    // Shared white-noise buffer created once (zero per-frame GC churn)
    const noiseBuf = this._createNoiseBuffer();

    // 1. MG Set 60 Hz / 120 Hz induction hum (Machine Room)
    this.mgGain = this.ctx.createGain();
    this.mgGain.gain.value = 0;
    this.mgFilter = this.ctx.createBiquadFilter();
    this.mgFilter.type = 'lowpass';
    this.mgFilter.frequency.value = 340;
    this.mgPan = this._createPanner();
    this._connectSpatialChain(this.mgGain, this.mgFilter, this.mgPan);

    this.mgOsc1 = this.ctx.createOscillator();
    this.mgOsc1.type = 'sawtooth';
    this.mgOsc1.frequency.value = 60;
    this.mgOsc1.connect(this.mgGain);
    this.mgOsc1.start();

    this.mgOsc2 = this.ctx.createOscillator();
    this.mgOsc2.type = 'triangle';
    this.mgOsc2.frequency.value = 120;
    this.mgOsc2.connect(this.mgGain);
    this.mgOsc2.start();

    // 2. Otis #72 DC Gearless Hoist Motor & Commutator Whine (Machine Room)
    this.hoistGain = this.ctx.createGain();
    this.hoistGain.gain.value = 0;
    this.hoistFilter = this.ctx.createBiquadFilter();
    this.hoistFilter.type = 'bandpass';
    this.hoistFilter.frequency.value = 260;
    this.hoistFilter.Q.value = 1.4;
    this.hoistPan = this._createPanner();
    this._connectSpatialChain(this.hoistGain, this.hoistFilter, this.hoistPan);

    this.hoistOsc = this.ctx.createOscillator();
    this.hoistOsc.type = 'sawtooth';
    this.hoistOsc.frequency.value = 48;
    this.hoistOsc.connect(this.hoistGain);
    this.hoistOsc.start();

    // 2b. F-11: DC Commutator Brush Friction Hiss (shared white noise)
    this.brushGain = this.ctx.createGain();
    this.brushGain.gain.value = 0;
    this.brushFilter = this.ctx.createBiquadFilter();
    this.brushFilter.type = 'bandpass';
    this.brushFilter.frequency.value = 2200;
    this.brushFilter.Q.value = 2.2;
    this.brushPan = this._createPanner();
    this._connectSpatialChain(this.brushGain, this.brushFilter, this.brushPan);

    if (noiseBuf) {
      this.brushSource = this.ctx.createBufferSource();
      this.brushSource.buffer = noiseBuf;
      this.brushSource.loop = true;
      this.brushSource.connect(this.brushGain);
      this.brushSource.start();
    }

    // 3. F-11: Hoistway Wind Rush (v^2 scaled bandpass white noise)
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 220;
    this.windFilter.Q.value = 0.85;
    this.windPan = this._createPanner();
    this._connectSpatialChain(this.windGain, this.windFilter, this.windPan);

    if (noiseBuf) {
      this.windSource = this.ctx.createBufferSource();
      this.windSource.buffer = noiseBuf;
      this.windSource.loop = true;
      this.windSource.connect(this.windGain);
      this.windSource.start();
    }

    // 4. 6970A DC Door Operator Hum (speed-linked whine)
    this.doorGain = this.ctx.createGain();
    this.doorGain.gain.value = 0;
    this.doorFilter = this.ctx.createBiquadFilter();
    this.doorFilter.type = 'lowpass';
    this.doorFilter.frequency.value = 1800;
    this.doorPan = this._createPanner();
    this._connectSpatialChain(this.doorGain, this.doorFilter, this.doorPan);

    this.doorOsc = this.ctx.createOscillator();
    this.doorOsc.type = 'triangle';
    this.doorOsc.frequency.value = 155;
    this.doorOsc.connect(this.doorGain);
    this.doorOsc.start();

    // 4b. F-11: Door Sill Rolling Rumble (shared white noise -> lowpass)
    this.doorRumbleGain = this.ctx.createGain();
    this.doorRumbleGain.gain.value = 0;
    this.doorRumbleFilter = this.ctx.createBiquadFilter();
    this.doorRumbleFilter.type = 'lowpass';
    this.doorRumbleFilter.frequency.value = 190;
    this.doorRumblePan = this._createPanner();
    this._connectSpatialChain(this.doorRumbleGain, this.doorRumbleFilter, this.doorRumblePan);

    if (noiseBuf) {
      this.doorRumbleSource = this.ctx.createBufferSource();
      this.doorRumbleSource.buffer = noiseBuf;
      this.doorRumbleSource.loop = true;
      this.doorRumbleSource.connect(this.doorRumbleGain);
      this.doorRumbleSource.start();
    }

    // 4c. F-12: 6970A Pneumatic Dashpot End-of-Travel Hiss
    this.dashpotGain = this.ctx.createGain();
    this.dashpotGain.gain.value = 0;
    this.dashpotFilter = this.ctx.createBiquadFilter();
    this.dashpotFilter.type = 'bandpass';
    this.dashpotFilter.frequency.value = 3400;
    this.dashpotFilter.Q.value = 1.6;
    this.dashpotPan = this._createPanner();
    this._connectSpatialChain(this.dashpotGain, this.dashpotFilter, this.dashpotPan);

    if (noiseBuf) {
      this.dashpotSource = this.ctx.createBufferSource();
      this.dashpotSource.buffer = noiseBuf;
      this.dashpotSource.loop = true;
      this.dashpotSource.connect(this.dashpotGain);
      this.dashpotSource.start();
    }
  }

  _applyPan(panNode, panValue, now) {
    if (!panNode || !panNode.pan) return;
    panNode.pan.setTargetAtTime(panValue, now, 0.06);
  }

  _connectTransientOutput(node, mix) {
    if (!mix) {
      node.connect(this.masterGain);
      return;
    }
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = mix.cutoffHz;
    node.connect(filter);
    const panNode = this._createPanner();
    if (panNode && panNode.pan) {
      panNode.pan.value = mix.pan;
      filter.connect(panNode);
      panNode.connect(this.masterGain);
    } else {
      filter.connect(this.masterGain);
    }
  }

  _playTransient(freqStart, freqEnd, duration, gainPeak, type = 'triangle', mix = null) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const scaledPeak = gainPeak * (mix ? mix.gain : 1.0);
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    g.gain.setValueAtTime(Math.max(0.001, scaledPeak), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    this._connectTransientOutput(g, mix);
    osc.onended = () => {
      try { osc.disconnect(); } catch {}
      try { g.disconnect(); } catch {}
    };
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  _playNoiseBurst(duration, gainPeak, filterType = 'bandpass', freqHz = 2400, q = 1.5, mix = null) {
    if (!this.enabled || !this.ctx || !this._noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.value = freqHz;
    flt.Q.value = q;
    const g = this.ctx.createGain();
    const scaledPeak = Math.max(0.001, gainPeak * (mix ? mix.gain : 1.0));
    g.gain.setValueAtTime(scaledPeak, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    src.connect(flt);
    flt.connect(g);
    this._connectTransientOutput(g, mix);
    src.onended = () => {
      try { src.disconnect(); } catch {}
      try { flt.disconnect(); } catch {}
      try { g.disconnect(); } catch {}
    };
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  /**
   * F-11: 69UA contactor arc-discharge snap (short filtered white-noise burst).
   */
  _playArcSnap(isPick, mix = null) {
    this._playNoiseBurst(
      isPick ? 0.022 : 0.032,
      isPick ? 0.14 : 0.19,
      'bandpass',
      isPick ? 3600 : 2800,
      2.0,
      mix
    );
  }

  /**
   * F-12: 2-stage Otis #72 brake Pick (lift) vs Drop (cast-iron clamp) metallic clunk.
   */
  _playBrakeClunk(isPick, mix = null) {
    if (isPick) {
      // Energized lift: sharper magnetic solenoid pull + dampened leather stop
      this._playTransient(148, 52, 0.095, 0.34, 'triangle', mix);
      this._playNoiseBurst(0.04, 0.16, 'bandpass', 620, 1.8, mix);
    } else {
      // De-energized drop: heavier low-frequency cast-iron shoe clamp thud
      this._playTransient(96, 30, 0.16, 0.48, 'sine', mix);
      this._playTransient(280, 95, 0.06, 0.18, 'triangle', mix);
      this._playNoiseBurst(0.055, 0.22, 'lowpass', 480, 1.1, mix);
    }
  }

  /**
   * F-12: 5.0 m ISO guide rail joint clunk/thump driven by snap.mechanics.railJointImpulse.
   */
  _playRailJoint(absImpulse, mix = null) {
    const scale = Math.min(1.2, Math.max(0.25, absImpulse));
    this._playTransient(118, 42, 0.075, 0.26 * scale, 'triangle', mix);
    this._playNoiseBurst(0.04, 0.14 * scale, 'lowpass', 420, 1.0, mix);
  }

  /**
   * F-12: 6850BJ steel-tape floor selector mechanical click.
   */
  _playSelectorClick(mix = null) {
    this._playTransient(1180, 420, 0.022, 0.085, 'square', mix);
  }

  /**
   * F-12: 6970A nudging buzzer pulse (ready for PR-C2 snap.door.nudging).
   */
  _playNudgingBuzzer(mix = null) {
    this._playTransient(440, 432, 0.11, 0.15, 'sawtooth', mix);
  }

  /**
   * F-12: 1F brass arrival gong with realistic inharmonic partials (1.0, 2.76, 5.40)
   * and distinct exponential decay envelopes.
   */
  _playBrassGong(freqHz, delaySec = 0, mix = null) {
    if (!this.enabled || !this.ctx) return;
    const start = this.ctx.currentTime + delaySec;
    const gainScale = mix ? mix.gain : 1.0;

    // Classic tubular/bar chime inharmonic partials: [ratio, peakAmp, decaySec]
    const partials = [
      [1.0, 0.26, 1.15],
      [2.76, 0.11, 0.58],
      [5.4, 0.05, 0.28],
    ];

    for (const [mult, amp, duration] of partials) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqHz * mult, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(Math.max(0.001, amp * gainScale), start + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0008, start + duration);
      osc.connect(g);
      this._connectTransientOutput(g, mix);
      osc.onended = () => {
        try { osc.disconnect(); } catch {}
        try { g.disconnect(); } catch {}
      };
      osc.start(start);
      osc.stop(start + duration + 0.02);
    }
  }

  update(snap, listener = null) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const dt = this._lastUpdateTime > 0 ? Math.min(0.2, Math.max(0, now - this._lastUpdateTime)) : 0;
    this._lastUpdateTime = now;

    const { drive: drv, mechanics: m, selector: sel, controller: ctrl, door: d, safety: saf } = snap;
    const carY = m.carY ?? 0;
    const carV = m.carV ?? 0;
    const chimeFloor = ctrl.arrivalLanternFloor ?? sel?.currentFloor ?? 1;

    // F-10: Compute zone-based spatial mix (fallback to machine room if no listener given)
    const mixBundle = computeAllSourceMixes(listener, carY, { chimeFloor });
    this.activeZone = mixBundle.zone;
    this._lastMix = mixBundle;
    const s = mixBundle.sources;

    // 1. MG Set pitch & volume tracks exact RPM (0..1800) with MR spatial mix
    const mgRatio = Math.min(1.05, drv.mgRpm / 1800);
    this.mgOsc1.frequency.setTargetAtTime(22 + mgRatio * 38, now, 0.06);
    this.mgOsc2.frequency.setTargetAtTime(44 + mgRatio * 76, now, 0.06);
    this.mgFilter.frequency.setTargetAtTime(Math.min(340, s.mgSet.cutoffHz), now, 0.08);
    this._applyPan(this.mgPan, s.mgSet.pan, now);
    this.mgGain.gain.setTargetAtTime(
      (mgRatio > 0.02 ? 0.04 + mgRatio * 0.14 : 0) * s.mgSet.gain,
      now,
      0.08
    );

    // 2. #72 Hoist Motor pitch tracks exact drive RPM & armature current
    const rpmFrac = Math.min(1.3, Math.abs(m.driveRpm) / 127);
    const ampBoost = Math.min(1, Math.abs(drv.armatureCurrentA) / 160);
    this.hoistOsc.frequency.setTargetAtTime(45 + rpmFrac * 175, now, 0.04);
    this.hoistFilter.frequency.setTargetAtTime(
      Math.min(260 + rpmFrac * 240, s.hoistMachine.cutoffHz),
      now,
      0.06
    );
    this._applyPan(this.hoistPan, s.hoistMachine.pan, now);
    this.hoistGain.gain.setTargetAtTime(
      (rpmFrac > 0.01 ? 0.03 + rpmFrac * 0.11 + ampBoost * 0.06 : 0) * s.hoistMachine.gain,
      now,
      0.06
    );

    // 2b. F-11: DC commutator brush friction hiss scaled by |driveRpm| and armature current
    const brushLevel = rpmFrac > 0.01 ? Math.min(0.09, rpmFrac * 0.05 + ampBoost * 0.04) : 0;
    this.brushFilter.frequency.setTargetAtTime(
      Math.min(1400 + rpmFrac * 2600, s.hoistMachine.cutoffHz),
      now,
      0.06
    );
    this._applyPan(this.brushPan, s.hoistMachine.pan, now);
    this.brushGain.gain.setTargetAtTime(brushLevel * s.hoistMachine.gain, now, 0.07);

    // 3. F-11: Hoistway wind rush scaled by v^2 (carV * carV) with bandpass sweep
    const speedSq = carV * carV;
    const windLevel = Math.min(0.18, speedSq * 0.024);
    this.windFilter.frequency.setTargetAtTime(
      Math.min(160 + speedSq * 145, s.windRush.cutoffHz),
      now,
      0.08
    );
    this._applyPan(this.windPan, s.windRush.pan, now);
    this.windGain.gain.setTargetAtTime(windLevel * s.windRush.gain, now, 0.09);

    // 4. F-12: 6970A Door Operator speed-linked whine + F-11 sill rolling rumble + dashpot hiss
    const doorMoving = d.state === 'OPENING' || d.state === 'CLOSING';
    const doorHarmonicVel = doorMoving ? Math.sin(Math.PI * Math.max(0, Math.min(1, d.progress ?? 0))) : 0;
    const doorSpeedFactor = Math.max(0.25, doorHarmonicVel);
    this.doorOsc.frequency.setTargetAtTime(118 + doorSpeedFactor * 96, now, 0.04);
    this.doorFilter.frequency.setTargetAtTime(Math.min(1800, s.doorOperator.cutoffHz), now, 0.06);
    this._applyPan(this.doorPan, s.doorOperator.pan, now);
    this.doorGain.gain.setTargetAtTime(
      (doorMoving ? 0.028 + doorSpeedFactor * 0.042 : 0) * s.doorOperator.gain,
      now,
      0.05
    );

    this.doorRumbleFilter.frequency.setTargetAtTime(
      Math.min(150 + doorSpeedFactor * 140, s.doorOperator.cutoffHz),
      now,
      0.06
    );
    this._applyPan(this.doorRumblePan, s.doorOperator.pan, now);
    this.doorRumbleGain.gain.setTargetAtTime(
      (doorMoving ? 0.032 + doorSpeedFactor * 0.055 : 0) * s.doorOperator.gain,
      now,
      0.05
    );

    const dashpotRatio = Math.max(0, Math.min(1, d.dashpotStrokeRatio ?? 0));
    this.dashpotFilter.frequency.setTargetAtTime(
      Math.min(3200, s.doorOperator.cutoffHz),
      now,
      0.06
    );
    this._applyPan(this.dashpotPan, s.doorOperator.pan, now);
    this.dashpotGain.gain.setTargetAtTime(
      (doorMoving && dashpotRatio > 0.05 ? dashpotRatio * 0.055 : 0) * s.doorOperator.gain,
      now,
      0.05
    );

    // Seed edge-detection state on first frame after enabling audio (no stale clack burst)
    if (!this._syncSeeded) {
      this.prevRelays = {};
      for (const [key, val] of Object.entries(ctrl.relays)) {
        this.prevRelays[key] = Boolean(val);
      }
      this.prevBrakeStage = m.brakeStage ?? 'SET';
      this.prevInterlock = d.interlockClosed;
      this.prevFgc = Boolean(saf && saf.fgcEngaged);
      this.prevBufferHit = Boolean(saf && saf.bufferSwitchTripped);
      this.prevCwtBufferHit = Boolean(saf && saf.cwtBufferSwitchTripped);
      this.prevChimeSeq = ctrl.arrivalChimeSeq ?? 0;
      this.prevSafetyEdge = Boolean(d.safetyEdgeTriggered);
      this.prevRailImpulse = m.railJointImpulse ?? 0;
      this.prevSelectorFloor = sel?.currentFloor ?? 1;
      this.prevAdvanceStep = Math.floor((sel?.advanceAngleRad ?? 0) / (Math.PI * 0.5));
      this._nudgeTimer = 0;
      this._syncSeeded = true;
      return;
    }

    // 5. 69UA Contactor Clacks + F-11 Arc-Discharge Snap on relay edges
    let bkRelayEdgeFired = false;
    for (const [key, val] of Object.entries(ctrl.relays)) {
      const on = Boolean(val);
      if (this.prevRelays[key] !== undefined && this.prevRelays[key] !== on) {
        if (key === 'BK') {
          bkRelayEdgeFired = true;
          this._playBrakeClunk(on, s.brake);
        } else {
          this._playTransient(on ? 520 : 380, 140, 0.035, 0.16, 'square', s.relays69UA);
          this._playArcSnap(on, s.relays69UA);
        }
      }
      this.prevRelays[key] = on;
    }

    // A-19: Track brake stage transitions (including manual mechanical lever release when BK is false)
    const brakeStageNow = m.brakeStage ?? this.prevBrakeStage;
    if (brakeStageNow !== this.prevBrakeStage) {
      if (brakeStageNow === 'PICKING' && this.prevBrakeStage === 'SET' && !bkRelayEdgeFired) {
        this._playBrakeClunk(true, s.brake);
      } else if (
        brakeStageNow === 'SETTING' &&
        (this.prevBrakeStage === 'HOLDING' || this.prevBrakeStage === 'PICKING') &&
        !bkRelayEdgeFired
      ) {
        this._playBrakeClunk(false, s.brake);
      }
      this.prevBrakeStage = brakeStageNow;
    }

    // 6. F-12: 5.0 m ISO Rail-Joint clunk/thump (snap.mechanics.railJointImpulse)
    const railImp = m.railJointImpulse ?? 0;
    const absImp = Math.abs(railImp);
    const prevAbsImp = Math.abs(this.prevRailImpulse);
    const signFlipped = railImp !== 0 && this.prevRailImpulse !== 0 && Math.sign(railImp) !== Math.sign(this.prevRailImpulse);
    if (absImp > 0.08 && (absImp > prevAbsImp + 0.05 || signFlipped)) {
      this._playRailJoint(absImp, s.railJoints);
    }
    this.prevRailImpulse = railImp;

    // 7. F-12: 6850BJ Selector mechanical click on floor / advance step
    const curFloor = sel?.currentFloor ?? this.prevSelectorFloor;
    const advStep = Math.floor((sel?.advanceAngleRad ?? 0) / (Math.PI * 0.5));
    if (curFloor !== this.prevSelectorFloor || advStep !== this.prevAdvanceStep) {
      this._playSelectorClick(s.selector6850);
      this.prevSelectorFloor = curFloor;
      this.prevAdvanceStep = advStep;
    }

    // 8. 6940A Interlock mechanical latch click
    if (this.prevInterlock !== d.interlockClosed) {
      this._playTransient(760, 290, 0.04, 0.12, 'triangle', s.doorOperator);
      this.prevInterlock = d.interlockClosed;
    }

    // 9. Door safety edge reversal mechanical click
    const edgeNow = Boolean(d.safetyEdgeTriggered);
    if (edgeNow && !this.prevSafetyEdge) {
      this._playTransient(420, 180, 0.05, 0.18, 'square', s.doorOperator);
    }
    this.prevSafetyEdge = edgeNow;

    // 10. F-12: 6970A Nudging buzzer (safe optional chaining for PR-C2 door.nudging flag)
    if (Boolean(d?.nudging)) {
      this._nudgeTimer -= dt;
      if (this._nudgeTimer <= 0) {
        this._playNudgingBuzzer(s.nudgingBuzzer);
        this._nudgeTimer = 0.24;
      }
    } else {
      this._nudgeTimer = 0;
    }

    // 11. F-12: 1950s–70s Otis Mechanical Brass Hall Chimes (1-gong UP, 2-gong DOWN)
    const chimeSeq = ctrl.arrivalChimeSeq ?? 0;
    if (chimeSeq > this.prevChimeSeq) {
      if (ctrl.arrivalLanternDir < 0) {
        // DOWN arrival: double-gong DING-DONG
        this._playBrassGong(880, 0, s.arrivalGong);
        this._playBrassGong(659.25, 0.26, s.arrivalGong);
      } else {
        // UP arrival: single-gong DING
        this._playBrassGong(880, 0, s.arrivalGong);
      }
      this.prevChimeSeq = chimeSeq;
    }

    // 12. Type F Governor & Type B FGC Rail Clamp Screech
    if (saf && saf.fgcEngaged && !this.prevFgc) {
      this._playTransient(980, 240, 0.45, 0.42, 'sawtooth', s.railJoints);
      this._playNoiseBurst(0.42, 0.26, 'bandpass', 1800, 3.0, s.railJoints);
    }
    this.prevFgc = Boolean(saf && saf.fgcEngaged);

    // 13. Otis 2220 Oil Buffer (car & CWT) hydraulic impact thump
    if (saf && saf.bufferSwitchTripped && !this.prevBufferHit) {
      this._playTransient(120, 32, 0.32, 0.48, 'sine', s.railJoints);
    }
    this.prevBufferHit = Boolean(saf && saf.bufferSwitchTripped);

    if (saf && saf.cwtBufferSwitchTripped && !this.prevCwtBufferHit) {
      this._playTransient(110, 28, 0.3, 0.42, 'sine', s.railJoints);
    }
    this.prevCwtBufferHit = Boolean(saf && saf.cwtBufferSwitchTripped);
  }
}
