import { CAR_LANDING_SPEC } from '../specs/index.js';

/**
 * Otis 6970A DC Harmonic Door Operator + Otis 6940A Hoistway Door Interlock.
 * Strictly Three.js-independent.
 *
 * Harmonic crank sweeps 0..170 deg with sinusoidal displacement x(u) = (1 - cos(pi * u)) / 2
 * naturally emulating harmonic linkage & hydraulic oil-check end cushioning.
 */
export class DoorOperator6970A {
  constructor() {
    const d = CAR_LANDING_SPEC.doorOperator;
    this.clearOpeningWidth = d.clearOpeningWidth.value; // ~1.067 m (42 in)
    this.maxPanelTravel = this.clearOpeningWidth / 2; // Center-opening: W/2 per panel
    this.maxCrankRad = (d.crankSweepAngleDeg.value * Math.PI) / 180;
    this.openDuration = d.openCycleDurationEst.value; // 2.2 s
    this.closeDuration = d.closeCycleDurationEst.value; // 3.0 s
    this.unlockDuration = 0.25; // 6940A vane engagement & latch release
    this.dwellDuration = 3.2; // Passenger boarding dwell

    this.state = 'CLOSED'; // 'CLOSED' | 'UNLOCKING' | 'OPENING' | 'OPEN' | 'CLOSING' | 'LOCKING'
    this.progress = 0; // 0 (closed) .. 1 (fully open)
    this.phaseTimer = 0;
    this.interlockClosed = true; // 6940A electrical & mechanical safety lock
    this.vaneEngaged = false;
  }

  requestOpen() {
    if (this.state === 'CLOSED' || this.state === 'LOCKING') {
      this.state = 'UNLOCKING';
      this.phaseTimer = 0;
    } else if (this.state === 'CLOSING') {
      this.state = 'OPENING';
    } else if (this.state === 'OPEN') {
      this.phaseTimer = 0;
    }
  }

  requestClose() {
    if (this.state === 'OPEN' || this.state === 'OPENING' || this.state === 'UNLOCKING') {
      this.state = 'CLOSING';
    }
  }

  step(dt, allowOpen) {
    if (!allowOpen && this.state !== 'CLOSED') {
      // Safety interlock: force closed if car is not leveled
      this.state = 'CLOSING';
    }

    switch (this.state) {
      case 'CLOSED':
        this.progress = 0;
        this.interlockClosed = true;
        this.vaneEngaged = false;
        break;

      case 'UNLOCKING':
        this.vaneEngaged = true;
        this.phaseTimer += dt;
        if (this.phaseTimer >= this.unlockDuration * 0.5) {
          // 6940A latch clears & safety string opens BEFORE panel moves
          this.interlockClosed = false;
        }
        if (this.phaseTimer >= this.unlockDuration) {
          this.state = 'OPENING';
          this.phaseTimer = 0;
        }
        break;

      case 'OPENING':
        this.vaneEngaged = true;
        this.interlockClosed = false;
        this.progress = Math.min(1, this.progress + dt / this.openDuration);
        if (this.progress >= 1) {
          this.state = 'OPEN';
          this.phaseTimer = 0;
        }
        break;

      case 'OPEN':
        this.vaneEngaged = true;
        this.interlockClosed = false;
        this.progress = 1;
        this.phaseTimer += dt;
        if (this.phaseTimer >= this.dwellDuration) {
          this.state = 'CLOSING';
          this.phaseTimer = 0;
        }
        break;

      case 'CLOSING':
        this.vaneEngaged = true;
        this.interlockClosed = false;
        this.progress = Math.max(0, this.progress - dt / this.closeDuration);
        if (this.progress <= 0) {
          this.state = 'LOCKING';
          this.phaseTimer = 0;
        }
        break;

      case 'LOCKING':
        this.progress = 0;
        this.phaseTimer += dt;
        if (this.phaseTimer >= this.unlockDuration) {
          this.vaneEngaged = false;
          this.interlockClosed = true;
          this.state = 'CLOSED';
          this.phaseTimer = 0;
        }
        break;
    }
  }

  /**
   * Harmonic linkage displacement ratio (0..1) from linear crank progress (0..1).
   */
  getDoorOpenRatio() {
    return 0.5 * (1 - Math.cos(Math.PI * this.progress));
  }

  getState() {
    const openRatio = this.getDoorOpenRatio();
    return {
      state: this.state,
      progress: this.progress,
      openRatio,
      panelOffsetM: openRatio * this.maxPanelTravel,
      crankAngleRad: this.progress * this.maxCrankRad,
      interlockClosed: this.interlockClosed,
      vaneEngaged: this.vaneEngaged,
    };
  }
}
