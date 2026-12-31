/**
 * Phase 5 + Stage 3 Web Audio API Physical-Sync Acoustic Synthesizer for the Otis #72 Elevator.
 * Zero external audio assets — procedurally synthesizes:
 * - 1,800 RPM MG Set induction motor hum & Y-Delta spin-up ramp
 * - #72 Gearless DC hoist motor & commutator whine
 * - Otis 69UA (6830 series) electromechanical contactor clacks
 * - #72 Magnet shoe brake heavy cast-iron lift/clamp thud
 * - 6940A door interlock latch click, 6970A harmonic door motor hum & safety-edge reversal click
 * - 1950s–70s Otis mechanical brass hall chimes (single-gong UP, double-gong DOWN)
 * - Type F overspeed governor jaw clank & Type B FGC rail clamping screech
 */
export class ElevatorAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.masterGain = null;

    // Continuous oscillators
    this.mgOsc1 = null;
    this.mgOsc2 = null;
    this.mgGain = null;

    this.hoistOsc = null;
    this.hoistGain = null;

    this.doorOsc = null;
    this.doorGain = null;

    // Edge-detection memory for transient mechanical clacks & chimes
    this._syncSeeded = false;
    this.prevRelays = {};
    this.prevInterlock = true;
    this.prevFgc = false;
    this.prevBufferHit = false;
    this.prevChimeSeq = 0;
    this.prevSafetyEdge = false;
  }

  toggle() {
    if (!this.enabled) {
      this._init();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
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
      }
    }
    return this.enabled;
  }

  _init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0;
    this.masterGain.connect(this.ctx.destination);

    // 1. MG Set 60 Hz / 120 Hz induction hum
    this.mgGain = this.ctx.createGain();
    this.mgGain.gain.value = 0;
    const mgFilter = this.ctx.createBiquadFilter();
    mgFilter.type = 'lowpass';
    mgFilter.frequency.value = 340;
    this.mgGain.connect(mgFilter);
    mgFilter.connect(this.masterGain);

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

    // 2. Otis #72 DC Gearless Hoist Motor & Commutator Whine
    this.hoistGain = this.ctx.createGain();
    this.hoistGain.gain.value = 0;
    const hoistFilter = this.ctx.createBiquadFilter();
    hoistFilter.type = 'bandpass';
    hoistFilter.frequency.value = 260;
    hoistFilter.Q.value = 1.4;
    this.hoistGain.connect(hoistFilter);
    hoistFilter.connect(this.masterGain);

    this.hoistOsc = this.ctx.createOscillator();
    this.hoistOsc.type = 'sawtooth';
    this.hoistOsc.frequency.value = 48;
    this.hoistOsc.connect(this.hoistGain);
    this.hoistOsc.start();

    // 3. 6970A DC Door Operator Hum
    this.doorGain = this.ctx.createGain();
    this.doorGain.gain.value = 0;
    this.doorOsc = this.ctx.createOscillator();
    this.doorOsc.type = 'triangle';
    this.doorOsc.frequency.value = 155;
    this.doorOsc.connect(this.doorGain);
    this.doorGain.connect(this.masterGain);
    this.doorOsc.start();
  }

  _playTransient(freqStart, freqEnd, duration, gainPeak, type = 'triangle') {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    g.gain.setValueAtTime(gainPeak, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  _playBrassGong(freqHz, delaySec = 0) {
    if (!this.enabled || !this.ctx) return;
    const start = this.ctx.currentTime + delaySec;
    const duration = 0.92;

    // Fundamental + metallic brass bar overtone
    for (const [mult, amp] of [[1.0, 0.24], [2.008, 0.09]]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqHz * mult, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(amp, start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, start + duration);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    }
  }

  update(snap) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const { drive: drv, mechanics: m, controller: ctrl, door: d, safety: saf } = snap;

    // 1. MG Set pitch & volume tracks exact RPM (0..1800)
    const mgRatio = Math.min(1.05, drv.mgRpm / 1800);
    this.mgOsc1.frequency.setTargetAtTime(22 + mgRatio * 38, now, 0.06);
    this.mgOsc2.frequency.setTargetAtTime(44 + mgRatio * 76, now, 0.06);
    this.mgGain.gain.setTargetAtTime(mgRatio > 0.02 ? 0.04 + mgRatio * 0.14 : 0, now, 0.08);

    // 2. #72 Hoist Motor pitch tracks exact drive RPM & armature current
    const rpmFrac = Math.min(1.3, Math.abs(m.driveRpm) / 127);
    const ampBoost = Math.min(1, Math.abs(drv.armatureCurrentA) / 160);
    this.hoistOsc.frequency.setTargetAtTime(45 + rpmFrac * 175, now, 0.04);
    this.hoistGain.gain.setTargetAtTime(rpmFrac > 0.01 ? 0.03 + rpmFrac * 0.11 + ampBoost * 0.06 : 0, now, 0.06);

    // 3. 6970A Door Operator motor hum during OPENING / CLOSING
    const doorMoving = d.state === 'OPENING' || d.state === 'CLOSING';
    this.doorGain.gain.setTargetAtTime(doorMoving ? 0.055 : 0, now, 0.05);

    // Seed edge-detection state on first frame after enabling audio (no stale clack burst)
    if (!this._syncSeeded) {
      this.prevRelays = {};
      for (const [key, val] of Object.entries(ctrl.relays)) {
        this.prevRelays[key] = Boolean(val);
      }
      this.prevInterlock = d.interlockClosed;
      this.prevFgc = Boolean(saf && saf.fgcEngaged);
      this.prevBufferHit = Boolean(saf && saf.bufferSwitchTripped);
      this.prevChimeSeq = ctrl.arrivalChimeSeq ?? 0;
      this.prevSafetyEdge = Boolean(d.safetyEdgeTriggered);
      this._syncSeeded = true;
      return;
    }

    // 4. 69UA Contactor Clacks on relay edges
    for (const [key, val] of Object.entries(ctrl.relays)) {
      const on = Boolean(val);
      if (this.prevRelays[key] !== undefined && this.prevRelays[key] !== on) {
        if (key === 'BK') {
          this._playTransient(on ? 115 : 88, 38, 0.11, 0.35, 'sine');
        } else {
          this._playTransient(on ? 520 : 380, 140, 0.035, 0.16, 'square');
        }
      }
      this.prevRelays[key] = on;
    }

    // 5. 6940A Interlock mechanical latch click
    if (this.prevInterlock !== d.interlockClosed) {
      this._playTransient(760, 290, 0.04, 0.12, 'triangle');
      this.prevInterlock = d.interlockClosed;
    }

    // 6. Door safety edge reversal mechanical click
    const edgeNow = Boolean(d.safetyEdgeTriggered);
    if (edgeNow && !this.prevSafetyEdge) {
      this._playTransient(420, 180, 0.05, 0.18, 'square');
    }
    this.prevSafetyEdge = edgeNow;

    // 7. 1950s–70s Otis Mechanical Brass Hall Chimes (1-gong UP, 2-gong DOWN)
    const chimeSeq = ctrl.arrivalChimeSeq ?? 0;
    if (chimeSeq > this.prevChimeSeq) {
      if (ctrl.arrivalLanternDir < 0) {
        // DOWN arrival: double-gong DING-DONG
        this._playBrassGong(880, 0);
        this._playBrassGong(659.25, 0.26);
      } else {
        // UP arrival: single-gong DING
        this._playBrassGong(880, 0);
      }
      this.prevChimeSeq = chimeSeq;
    }

    // 8. Type F Governor & Type B FGC Rail Clamp Screech
    if (saf && saf.fgcEngaged && !this.prevFgc) {
      this._playTransient(980, 240, 0.45, 0.42, 'sawtooth');
    }
    this.prevFgc = Boolean(saf && saf.fgcEngaged);

    // 9. Otis 2220 Oil Buffer hydraulic impact thump
    if (saf && saf.bufferSwitchTripped && !this.prevBufferHit) {
      this._playTransient(120, 32, 0.32, 0.48, 'sine');
    }
    this.prevBufferHit = Boolean(saf && saf.bufferSwitchTripped);
  }
}
