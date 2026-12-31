import { CAR_LANDING_SPEC } from '../specs/index.js';

/**
 * Otis 6970A DC Harmonic Door Operator + Otis 6940A Hoistway Door Interlock.
 * Strictly Three.js-independent.
 *
 * Stage 3 Authentic Operation:
 * - Strict 2-stage 6940A unlock sequence: retiring cam vane spreads pick-up rollers ->
 *   interlock hook lifts & DL opens -> ONLY THEN do panels begin harmonic slide
 * - Reverse 2-stage relock sequence: panels close -> hook drops & DL closes -> vane retracts
 * - 6970A DC motor pulley shaft rotation & hydraulic oil-check dashpot end-of-stroke cushioning
 * - Safety edge (re-opening shoe) instant reversal during CLOSING
 */
export class DoorOperator6970A {
  constructor() {
    const d = CAR_LANDING_SPEC.doorOperator;
    this.clearOpeningWidth = d.clearOpeningWidth.value; // ~1.067 m (42 in)
    this.maxPanelTravel = this.clearOpeningWidth / 2; // Center-opening: W/2 per panel
    this.maxCrankRad = (d.crankSweepAngleDeg.value * Math.PI) / 180;
    this.openDuration = d.openCycleDurationEst.value; // 2.2 s
    this.closeDuration = d.closeCycleDurationEst.value; // 3.0 s
    this.unlockDuration = 0.28; // 6940A vane engagement & latch release
    this.dwellDuration = 3.2; // Passenger boarding dwell

    this.state = 'CLOSED'; // 'CLOSED' | 'UNLOCKING' | 'OPENING' | 'OPEN' | 'CLOSING' | 'LOCKING'
    this.progress = 0; // 0 (closed) .. 1 (fully open)
    this.phaseTimer = 0;
    this.interlockClosed = true; // 6940A electrical & mechanical safety lock
    this.vaneEngaged = false;

    // Stage 3 fine mechanical states
    this.vaneSpreadRatio = 0; // 0 = retracted, 1 = fully spread against 6940A pick-up rollers
    this.lockHookLiftRatio = 0; // 0 = latched, 1 = lifted clear of keeper
    this.motorShaftAngleRad = 0; // 6970A DC motor pulley rotation
    this.dashpotStrokeRatio = 0; // 0 = neutral, 1 = end-of-stroke hydraulic cushioning active
    this.safetyEdgeTimer = 0; // >0 briefly after safety edge reversal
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

  /**
   * Simulate passenger or obstruction pressing the rubber safety edge astragal while closing.
   * Immediately reverses doors to OPENING.
   */
  triggerSafetyEdge() {
    if (this.state === 'CLOSING') {
      this.state = 'OPENING';
      this.safetyEdgeTimer = 0.65;
      return true;
    }
    return false;
  }

  step(dt, allowOpen) {
    if (this.safetyEdgeTimer > 0) {
      this.safetyEdgeTimer = Math.max(0, this.safetyEdgeTimer - dt);
    }

    if (!allowOpen && this.state !== 'CLOSED') {
      // Safety interlock: force closed if car is not leveled
      this.state = 'CLOSING';
    }

    const prevProgress = this.progress;

    switch (this.state) {
      case 'CLOSED':
        this.progress = 0;
        this.interlockClosed = true;
        this.vaneEngaged = false;
        this.vaneSpreadRatio = 0;
        this.lockHookLiftRatio = 0;
        break;

      case 'UNLOCKING': {
        this.vaneEngaged = true;
        this.progress = 0; // Strict rule: panels NEVER slide while unlocking
        this.phaseTimer += dt;
        const u = Math.min(1, this.phaseTimer / this.unlockDuration);
        // Stage 1 (0..0.5): retiring cam vane spreads pick-up rollers
        this.vaneSpreadRatio = Math.min(1, u * 2.0);
        // Stage 2 (0.45..1.0): 6940A hook lifts clear & electrical interlock opens
        this.lockHookLiftRatio = u > 0.45 ? Math.min(1, (u - 0.45) / 0.55) : 0;
        if (this.lockHookLiftRatio >= 0.5) {
          this.interlockClosed = false;
        }
        if (this.phaseTimer >= this.unlockDuration) {
          this.vaneSpreadRatio = 1;
          this.lockHookLiftRatio = 1;
          this.interlockClosed = false;
          this.state = 'OPENING';
          this.phaseTimer = 0;
        }
        break;
      }

      case 'OPENING':
        this.vaneEngaged = true;
        this.vaneSpreadRatio = 1;
        this.lockHookLiftRatio = 1;
        this.interlockClosed = false;
        this.progress = Math.min(1, this.progress + dt / this.openDuration);
        if (this.progress >= 1) {
          this.state = 'OPEN';
          this.phaseTimer = 0;
        }
        break;

      case 'OPEN':
        this.vaneEngaged = true;
        this.vaneSpreadRatio = 1;
        this.lockHookLiftRatio = 1;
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
        this.vaneSpreadRatio = 1;
        this.lockHookLiftRatio = 1;
        this.interlockClosed = false;
        this.progress = Math.max(0, this.progress - dt / this.closeDuration);
        if (this.progress <= 0) {
          this.state = 'LOCKING';
          this.phaseTimer = 0;
        }
        break;

      case 'LOCKING': {
        this.progress = 0;
        this.phaseTimer += dt;
        const u = Math.min(1, this.phaseTimer / this.unlockDuration);
        // Reverse Stage 1 (0..0.55): 6940A hook drops into keeper & electrical interlock closes
        this.lockHookLiftRatio = Math.max(0, 1 - u / 0.55);
        if (this.lockHookLiftRatio <= 0.15) {
          this.interlockClosed = true;
        }
        // Reverse Stage 2 (0.5..1.0): retiring cam vane retracts cleanly away from landing rollers
        this.vaneSpreadRatio = u > 0.5 ? Math.max(0, 1 - (u - 0.5) * 2.0) : 1;
        if (this.phaseTimer >= this.unlockDuration) {
          this.vaneEngaged = false;
          this.vaneSpreadRatio = 0;
          this.lockHookLiftRatio = 0;
          this.interlockClosed = true;
          this.state = 'CLOSED';
          this.phaseTimer = 0;
        }
        break;
      }
    }

    // 6970A DC door motor pulley spins ~18:1 gear reduction relative to harmonic crank travel
    const dProg = this.progress - prevProgress;
    this.motorShaftAngleRad += dProg * this.maxCrankRad * 18.0;

    // Hydraulic oil-check dashpot compresses during end-of-stroke deceleration zones
    let targetDashpot = 0;
    if (this.state === 'OPENING' && this.progress > 0.78) {
      targetDashpot = (this.progress - 0.78) / 0.22;
    } else if (this.state === 'CLOSING' && this.progress < 0.22) {
      targetDashpot = (0.22 - this.progress) / 0.22;
    }
    this.dashpotStrokeRatio += (targetDashpot - this.dashpotStrokeRatio) * Math.min(1, dt * 14.0);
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
      vaneSpreadRatio: this.vaneSpreadRatio,
      lockHookLiftRatio: this.lockHookLiftRatio,
      motorShaftAngleRad: this.motorShaftAngleRad,
      dashpotStrokeRatio: this.dashpotStrokeRatio,
      safetyEdgeTriggered: this.safetyEdgeTimer > 0,
    };
  }
}
