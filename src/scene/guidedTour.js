/**
 * Phase 6 Interactive 6-Stop Engineering Guided Tour for the Otis #72 Machine Elevator Simulator.
 * Pure metadata + state controller — strictly decoupled from src/sim/.
 */
export const GUIDED_TOUR_STOPS = [
  {
    id: 'machine72',
    cam: 'machine',
    title: '1/6 • Otis #72 Gearless Traction Machine (SPL 06-6912E)',
    detail:
      'φ30" 12-groove drive sheave & φ28" secondary sheave (1/2-pitch axial offset) for 2:1 double-wrap traction. 240 V / 135 A / 127 RPM direct-drive DC motor with cast-iron magnet shoe brake.',
  },
  {
    id: 'controller69ua',
    cam: 'controller',
    title: '2/6 • Otis 69UA Relay Panel, 6850BJ "Pie Plate" & MG Set',
    detail:
      'Ward-Leonard UMV 4-step acceleration + HS + suicide circuit (<1.5 V residual), 1,800 RPM Y-Δ MG set, 6850BJ synchronous floor selector, and Type F flyball overspeed governor.',
  },
  {
    id: 'hoistwayCutaway',
    cam: 'cutaway',
    title: '3/6 • 10-Story Hoistway, ISO T-Rails & 2:1 Double-Wrap Roping',
    detail:
      '32.4 m travel, 6× φ1/2" hoist ropes (5/8" pitch), ISO T140-1/B car rails & T127-2/B CWT rails, 22-subweight counterweight at 42.5% overbalance, and architectural cutaway shaft.',
  },
  {
    id: 'cartop6970a',
    cam: 'cartop',
    title: '4/6 • Car Top: Otis 6970A Harmonic Door Operator & 6261C Rollers',
    detail:
      '1/2 HP DC harmonic crank (0–170° sinusoidal motion), Type AU / 6178A φ3-1/4" hanger rollers, 4× Otis 6261C 3-wheel roller guides (φ7-7/8"), and TOC Inspection (INS) station.',
  },
  {
    id: 'pit2220',
    cam: 'pit',
    title: '5/6 • Pit: Otis 2220 Spring-Return Oil Buffers & Tension Sheaves',
    detail:
      '17 in stroke Otis 2220 oil buffers (bayonet dipstick, no glass sight gauge, 3 in switch), weighted compensating rope tension sheave, and governor pit tension sheave.',
  },
  {
    id: 'lobby1f',
    cam: 'landing',
    title: '6/6 • 1F Lobby: Otis 2040/TD74 Touch Buttons & Brass Rotodial',
    detail:
      'Cold-cathode trigger tube (59×28 mm cutaway on 1F) glowing neon-orange on touch, Otis 6940A landing interlock with φ6" spirator closer, and half-moon brass Rotodial indicator.',
  },
];

export class GuidedTourController {
  constructor({ onStopChange, intervalSec = 7.5 }) {
    this.onStopChange = onStopChange;
    this.intervalSec = intervalSec;
    this.active = false;
    this.index = 0;
    this.elapsed = 0;
  }

  start() {
    this.active = true;
    this.index = 0;
    this.elapsed = 0;
    this._emit();
  }

  stop() {
    this.active = false;
    this.elapsed = 0;
    this._emit();
  }

  toggle() {
    if (this.active) this.stop();
    else this.start();
    return this.active;
  }

  next() {
    this.index = (this.index + 1) % GUIDED_TOUR_STOPS.length;
    this.elapsed = 0;
    this._emit();
  }

  prev() {
    this.index = (this.index - 1 + GUIDED_TOUR_STOPS.length) % GUIDED_TOUR_STOPS.length;
    this.elapsed = 0;
    this._emit();
  }

  update(dt) {
    if (!this.active) return;
    this.elapsed += dt;
    if (this.elapsed >= this.intervalSec) {
      this.next();
    }
  }

  getCurrentStop() {
    return GUIDED_TOUR_STOPS[this.index];
  }

  _emit() {
    if (this.onStopChange) {
      this.onStopChange(this.active ? this.getCurrentStop() : null, this.active, this.index);
    }
  }
}
