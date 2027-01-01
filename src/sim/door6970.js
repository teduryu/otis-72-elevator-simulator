import { BUILDING_SPEC, CAR_LANDING_SPEC } from '../specs/index.js';

/**
 * Otis 6970A DC Harmonic Door Operator + Otis 6940A Hoistway Door Interlocks.
 * Strictly Three.js-independent.
 *
 * Stage 3 + PR-A1 (F-03) Authentic Operation:
 * - Separate Car Gate Switch (GS) and per-floor series 6940A Hoistway Door Interlocks (DL[1..N])
 * - Strict 2-stage 6940A unlock sequence: retiring cam vane spreads pick-up rollers ->
 *   interlock hook lifts & active-floor DL opens -> ONLY THEN do panels slide & GS opens
 * - Reverse 2-stage relock sequence: panels close & GS closes -> hook drops & DL closes -> vane retracts
 * - Any landing door unlocked (e.g. emergency drop/lunar key) opens the series DL chain immediately
 * - 6970A DC motor pulley shaft rotation & hydraulic oil-check dashpot end-of-stroke cushioning
 * - Safety edge (re-opening shoe) instant reversal during CLOSING
 */
export class DoorOperator6970A {
  constructor() {
    const d = CAR_LANDING_SPEC.doorOperator;
    this.floors = BUILDING_SPEC.floors.value;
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
    this.activeFloor = 1;

    // F-03: Separate Car Gate Switch (GS) and per-floor 6940A Hoistway Door Interlocks (DL)
    this.gateSwitchFaultOpen = false;
    this.forcedUnlockedFloors = new Set(); // External unlocks (e.g. emergency drop/lunar key on any floor)
    this.gateSwitchClosed = true;
    this.landingLocks = Array(this.floors).fill(true);
    this.allLandingLocksClosed = true;
    this.interlockClosed = true; // Composite GS && all(DL) for backward compatibility
    this.vaneEngaged = false;

    // Stage 3 fine mechanical states
    this.vaneSpreadRatio = 0; // 0 = retracted, 1 = fully spread against 6940A pick-up rollers
    this.lockHookLiftRatio = 0; // 0 = latched, 1 = lifted clear of keeper
    this.motorShaftAngleRad = 0; // 6970A DC motor pulley rotation
    this.dashpotStrokeRatio = 0; // 0 = neutral, 1 = end-of-stroke hydraulic cushioning active
    this.safetyEdgeTimer = 0; // >0 briefly after safety edge reversal

    // F-18: Door panel inertia, motor voltage & ASME A17.1 kinetic energy tracking
    this.panelEffectiveMassBaseKg = d.panelEffectiveMassKg.value;
    this.lobbyPanelExtraMassKg = d.lobbyPanelExtraMassKg.value;
    this.asmeMaxAvgKeFtLbf = d.asmeMaxAvgKineticEnergyFtLbf.value;
    this.asmeMaxPeakKeFtLbf = d.asmeMaxPeakKineticEnergyFtLbf.value;
    this.asmeNudgingMaxKeFtLbf = d.asmeNudgingMaxKeFtLbf.value;
    this.nudgingTriggerDelayS = d.nudgingTriggerDelayS.value;
    this.spiratorCloseRate = d.spiratorCloseSpeedPerSec.value;
    this.doorSpeedMps = 0;
    this.doorMotorVoltageV = 0;
    this.effectiveMassKg = this.panelEffectiveMassBaseKg;
    this.kineticEnergyJ = 0;
    this.kineticEnergyFtLbf = 0;
    this.avgKineticEnergyFtLbf = 0;
    this.peakKineticEnergyFtLbf = 0;
    this._keSamples = [];
    this.asmeKeCompliant = true;

    // F-19: Electronic Detector (non-contact) & Nudging mode
    this.electronicDetectorObstructed = false;
    this.obstructionTimer = 0;
    this.nudging = false;

    // F-20: Independent per-floor 6940A / Spirator landing door states
    this.landingDoors = Array.from({ length: this.floors }, () => ({
      openRatio: 0,
      panelOffsetM: 0,
      latchLiftRatio: 0,
      spiratorTorqueNm: 0,
      coupledToCar: false,
      manualHeldOpen: false,
    }));
  }

  _recomputeSafetyContacts() {
    for (let f = 1; f <= this.floors; f += 1) {
      const idx = f - 1;
      if (this.forcedUnlockedFloors.has(f)) {
        this.landingLocks[idx] = false;
      } else if (f !== this.activeFloor) {
        this.landingLocks[idx] = true;
      }
    }
    if (this.gateSwitchFaultOpen) {
      this.gateSwitchClosed = false;
    }
    this.allLandingLocksClosed = this.landingLocks.every(Boolean);
    this.interlockClosed = this.gateSwitchClosed && this.allLandingLocksClosed;
  }

  /**
   * Simulate external unlock/relock of any floor's 6940A hoistway door interlock (e.g. drop/lunar key).
   */
  setLandingLock(floor, locked) {
    if (floor < 1 || floor > this.floors) return;
    if (locked) {
      if (this.landingDoors[floor - 1].openRatio > 0.01) {
        this.forcedUnlockedFloors.add(floor);
        this.landingLocks[floor - 1] = false;
      } else {
        this.forcedUnlockedFloors.delete(floor);
        if (floor !== this.activeFloor || this.state === 'CLOSED') {
          this.landingLocks[floor - 1] = true;
        }
      }
    } else {
      this.forcedUnlockedFloors.add(floor);
      this.landingLocks[floor - 1] = false;
    }
    this._recomputeSafetyContacts();
  }

  /**
   * Simulate a car-door Gate Switch (GS) open fault independent of hoistway DL locks.
   */
  setGateSwitchFault(open) {
    this.gateSwitchFaultOpen = Boolean(open);
    if (!this.gateSwitchFaultOpen && (this.state === 'CLOSED' || this.state === 'UNLOCKING' || this.state === 'LOCKING')) {
      this.gateSwitchClosed = true;
    }
    this._recomputeSafetyContacts();
  }

  resetLocks() {
    this.forcedUnlockedFloors.clear();
    this.gateSwitchFaultOpen = false;
    this.state = 'CLOSED';
    this.progress = 0;
    this.phaseTimer = 0;
    this.vaneEngaged = false;
    this.vaneSpreadRatio = 0;
    this.lockHookLiftRatio = 0;
    this.gateSwitchClosed = true;
    this.landingLocks.fill(true);
    this.electronicDetectorObstructed = false;
    this.obstructionTimer = 0;
    this.nudging = false;
    this.doorSpeedMps = 0;
    this.doorMotorVoltageV = 0;
    this.kineticEnergyJ = 0;
    this.kineticEnergyFtLbf = 0;
    this._keSamples = [];
    for (const ld of this.landingDoors) {
      ld.openRatio = 0;
      ld.panelOffsetM = 0;
      ld.latchLiftRatio = 0;
      ld.spiratorTorqueNm = 0;
      ld.coupledToCar = false;
      ld.manualHeldOpen = false;
    }
    this._recomputeSafetyContacts();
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
    // F-19 fix: if still UNLOCKING (panels haven't slid), reverse cleanly to LOCKING instead of CLOSING
    if (this.state === 'UNLOCKING') {
      this.state = 'LOCKING';
      this.phaseTimer = Math.max(0, this.unlockDuration - this.phaseTimer);
    } else if (this.state === 'OPEN' || this.state === 'OPENING') {
      this.state = 'CLOSING';
    }
  }

  setElectronicDetectorObstructed(active) {
    this.electronicDetectorObstructed = Boolean(active);
    if (!this.electronicDetectorObstructed && this.state === 'CLOSED') {
      this.obstructionTimer = 0;
      this.nudging = false;
    }
  }

  triggerNudging() {
    this.nudging = true;
    this.obstructionTimer = this.nudgingTriggerDelayS;
    if (this.state === 'OPEN' || this.state === 'OPENING') {
      this.state = 'CLOSING';
      this.phaseTimer = 0;
    }
  }

  setLandingDoorManualOpen(floor, openRatio = 0.5, heldOpen = false) {
    if (floor < 1 || floor > this.floors) return;
    const ld = this.landingDoors[floor - 1];
    ld.openRatio = Math.max(0, Math.min(1, openRatio));
    ld.panelOffsetM = ld.openRatio * this.maxPanelTravel;
    ld.latchLiftRatio = ld.openRatio > 0.01 ? 1 : 0;
    ld.manualHeldOpen = Boolean(heldOpen);
    if (ld.openRatio > 0.01) {
      this.forcedUnlockedFloors.add(floor);
      this.landingLocks[floor - 1] = false;
    } else if (!heldOpen) {
      this.forcedUnlockedFloors.delete(floor);
    }
    this._recomputeSafetyContacts();
  }

  /**
   * Simulate passenger or obstruction pressing the rubber safety edge astragal while closing.
   * Immediately reverses doors to OPENING unless nudging mode is active (F-19).
   */
  triggerSafetyEdge() {
    if (this.nudging) {
      return false;
    }
    if (this.state === 'CLOSING') {
      this.state = 'OPENING';
      this.safetyEdgeTimer = 0.65;
      this.obstructionTimer += 5.0;
      if (this.obstructionTimer >= this.nudgingTriggerDelayS) {
        this.nudging = true;
      }
      return true;
    }
    return false;
  }

  step(dt, allowOpen, currentFloor = this.activeFloor) {
    const floorClamped = Math.max(1, Math.min(this.floors, Math.round(currentFloor)));
    if (floorClamped !== this.activeFloor) {
      // Previous floor relocks when car leaves (unless externally forced unlocked)
      const prevIdx = this.activeFloor - 1;
      this.landingLocks[prevIdx] = !this.forcedUnlockedFloors.has(this.activeFloor);
      this.activeFloor = floorClamped;
    }
    const activeIdx = this.activeFloor - 1;

    if (this.safetyEdgeTimer > 0) {
      this.safetyEdgeTimer = Math.max(0, this.safetyEdgeTimer - dt);
    }

    if (!allowOpen && this.state !== 'CLOSED' && this.state !== 'LOCKING') {
      // Safety interlock: force closed if car is not leveled (avoid LOCKING<->CLOSING livelock)
      if (this.state === 'UNLOCKING') {
        this.state = 'LOCKING';
        this.phaseTimer = Math.max(0, this.unlockDuration - this.phaseTimer);
      } else {
        this.state = 'CLOSING';
      }
    }

    const prevProgress = this.progress;

    switch (this.state) {
      case 'CLOSED':
        this.progress = 0;
        this.gateSwitchClosed = !this.gateSwitchFaultOpen;
        this.landingLocks[activeIdx] = !this.forcedUnlockedFloors.has(this.activeFloor);
        this.vaneEngaged = false;
        this.vaneSpreadRatio = 0;
        this.lockHookLiftRatio = 0;
        this.nudging = false;
        this.obstructionTimer = 0;
        break;

      case 'UNLOCKING': {
        this.vaneEngaged = true;
        this.progress = 0; // Strict rule: panels NEVER slide while unlocking
        this.gateSwitchClosed = !this.gateSwitchFaultOpen; // Car door still closed during unlock
        this.phaseTimer += dt;
        const u = Math.min(1, this.phaseTimer / this.unlockDuration);
        // Stage 1 (0..0.5): retiring cam vane spreads pick-up rollers
        this.vaneSpreadRatio = Math.min(1, u * 2.0);
        // Stage 2 (0.45..1.0): 6940A hook lifts clear & active floor DL opens
        this.lockHookLiftRatio = u > 0.45 ? Math.min(1, (u - 0.45) / 0.55) : 0;
        if (this.lockHookLiftRatio >= 0.5) {
          this.landingLocks[activeIdx] = false;
        }
        if (this.phaseTimer >= this.unlockDuration) {
          this.vaneSpreadRatio = 1;
          this.lockHookLiftRatio = 1;
          this.landingLocks[activeIdx] = false;
          this.state = 'OPENING';
          this.phaseTimer = 0;
        }
        break;
      }

      case 'OPENING':
        this.vaneEngaged = true;
        this.vaneSpreadRatio = 1;
        this.lockHookLiftRatio = 1;
        this.landingLocks[activeIdx] = false;
        this.effectiveMassKg = this.panelEffectiveMassBaseKg + (this.activeFloor === 1 ? this.lobbyPanelExtraMassKg : 0);
        const openMassFactor = Math.sqrt(this.panelEffectiveMassBaseKg / this.effectiveMassKg);
        this.progress = Math.min(1, this.progress + (dt / this.openDuration) * openMassFactor);
        this.gateSwitchClosed = !this.gateSwitchFaultOpen && this.progress <= 0.02;
        if (this.progress >= 1) {
          this.state = 'OPEN';
          this.phaseTimer = 0;
        }
        break;

      case 'OPEN':
        this.vaneEngaged = true;
        this.vaneSpreadRatio = 1;
        this.lockHookLiftRatio = 1;
        this.landingLocks[activeIdx] = false;
        this.gateSwitchClosed = false;
        this.progress = 1;
        this.phaseTimer += dt;
        if (this.electronicDetectorObstructed) {
          this.obstructionTimer += dt;
          if (this.obstructionTimer >= this.nudgingTriggerDelayS) {
            this.nudging = true;
            this.state = 'CLOSING';
            this.phaseTimer = 0;
          } else {
            this.phaseTimer = Math.min(this.phaseTimer, this.dwellDuration * 0.5);
          }
        } else if (this.phaseTimer >= this.dwellDuration) {
          this.state = 'CLOSING';
          this.phaseTimer = 0;
        }
        break;

      case 'CLOSING':
        this.vaneEngaged = true;
        this.vaneSpreadRatio = 1;
        this.lockHookLiftRatio = 1;
        this.landingLocks[activeIdx] = false;
        this.effectiveMassKg = this.panelEffectiveMassBaseKg + (this.activeFloor === 1 ? this.lobbyPanelExtraMassKg : 0);
        if (this.electronicDetectorObstructed && !this.nudging) {
          this.obstructionTimer += dt;
          if (this.obstructionTimer >= this.nudgingTriggerDelayS) {
            this.nudging = true;
          } else {
            this.state = 'OPENING';
            this.phaseTimer = 0;
            break;
          }
        }
        const closeMassFactor = Math.sqrt(this.panelEffectiveMassBaseKg / this.effectiveMassKg);
        const nudgeScale = this.nudging ? 0.42 : 1.0;
        this.progress = Math.max(0, this.progress - (dt / this.closeDuration) * closeMassFactor * nudgeScale);
        this.gateSwitchClosed = !this.gateSwitchFaultOpen && this.progress <= 0.02;
        if (this.progress <= 0) {
          this.gateSwitchClosed = !this.gateSwitchFaultOpen;
          this.state = 'LOCKING';
          this.phaseTimer = 0;
        }
        break;

      case 'LOCKING': {
        this.progress = 0;
        this.gateSwitchClosed = !this.gateSwitchFaultOpen; // Car door closed -> GS closed before DL latches
        this.phaseTimer += dt;
        const u = Math.min(1, this.phaseTimer / this.unlockDuration);
        // Reverse Stage 1 (0..0.55): 6940A hook drops into keeper & active floor DL closes
        this.lockHookLiftRatio = Math.max(0, 1 - u / 0.55);
        if (this.lockHookLiftRatio <= 0.15) {
          this.landingLocks[activeIdx] = !this.forcedUnlockedFloors.has(this.activeFloor);
        }
        // Reverse Stage 2 (0.5..1.0): retiring cam vane retracts cleanly away from landing rollers
        this.vaneSpreadRatio = u > 0.5 ? Math.max(0, 1 - (u - 0.5) * 2.0) : 1;
        if (this.phaseTimer >= this.unlockDuration) {
          this.vaneEngaged = false;
          this.vaneSpreadRatio = 0;
          this.lockHookLiftRatio = 0;
          this.landingLocks[activeIdx] = !this.forcedUnlockedFloors.has(this.activeFloor);
          this.state = 'CLOSED';
          this.phaseTimer = 0;
        }
        break;
      }
    }

    this._recomputeSafetyContacts();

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

    // F-18: Door panel velocity, motor voltage & ASME A17.1 kinetic energy (J & ft-lbf)
    const openRatioNow = this.getDoorOpenRatio();
    const prevOpenRatio = 0.5 * (1 - Math.cos(Math.PI * prevProgress));
    const panelTravelDeltaM = Math.abs(openRatioNow - prevOpenRatio) * this.maxPanelTravel;
    this.doorSpeedMps = dt > 0 ? panelTravelDeltaM / dt : 0;
    this.effectiveMassKg = this.panelEffectiveMassBaseKg + (this.activeFloor === 1 ? this.lobbyPanelExtraMassKg : 0);
    // Motor voltage proportional to speed command (reduced in nudging mode)
    this.doorMotorVoltageV =
      this.state === 'OPENING'
        ? 115
        : this.state === 'CLOSING'
          ? this.nudging ? 48 : 95
          : 0;
    this.kineticEnergyJ = 0.5 * this.effectiveMassKg * this.doorSpeedMps * this.doorSpeedMps;
    this.kineticEnergyFtLbf = this.kineticEnergyJ * 0.737562;
    if (this.state === 'CLOSING' && this.doorSpeedMps > 0.005) {
      this._keSamples.push(this.kineticEnergyFtLbf);
      if (this._keSamples.length > 240) this._keSamples.shift();
      let sum = 0;
      let peak = 0;
      for (const v of this._keSamples) {
        sum += v;
        if (v > peak) peak = v;
      }
      this.avgKineticEnergyFtLbf = sum / this._keSamples.length;
      this.peakKineticEnergyFtLbf = Math.max(this.peakKineticEnergyFtLbf, peak);
    } else if (this.state === 'OPEN' || this.state === 'OPENING') {
      this._keSamples = [];
      this.peakKineticEnergyFtLbf = 0;
      this.avgKineticEnergyFtLbf = 0;
    }
    this.asmeKeCompliant = this.nudging
      ? this.kineticEnergyFtLbf <= this.asmeNudgingMaxKeFtLbf + 0.05
      : this.avgKineticEnergyFtLbf <= this.asmeMaxAvgKeFtLbf && this.peakKineticEnergyFtLbf <= this.asmeMaxPeakKeFtLbf;

    // F-20: Update independent per-floor 6940A / Spirator landing door dynamics
    for (let f = 1; f <= this.floors; f += 1) {
      const ld = this.landingDoors[f - 1];
      const coupled = f === this.activeFloor && allowOpen && this.vaneEngaged;
      ld.coupledToCar = coupled;
      if (coupled) {
        ld.openRatio = openRatioNow;
        ld.panelOffsetM = openRatioNow * this.maxPanelTravel;
        ld.latchLiftRatio = this.lockHookLiftRatio;
        ld.manualHeldOpen = false;
      } else if (!ld.manualHeldOpen && ld.openRatio > 0) {
        // Spirator torsion spring pulls uncoupled landing door closed independently
        ld.openRatio = Math.max(0, ld.openRatio - this.spiratorCloseRate * dt);
        ld.panelOffsetM = ld.openRatio * this.maxPanelTravel;
        if (ld.openRatio <= 0.002) {
          ld.openRatio = 0;
          ld.panelOffsetM = 0;
          ld.latchLiftRatio = 0;
          this.forcedUnlockedFloors.delete(f);
          this.landingLocks[f - 1] = true;
        } else {
          ld.latchLiftRatio = 1;
        }
      }
      ld.spiratorTorqueNm = 4.2 + ld.openRatio * 7.8;
    }
    this._recomputeSafetyContacts();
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
      gateSwitchClosed: this.gateSwitchClosed,
      allLandingLocksClosed: this.allLandingLocksClosed,
      landingLocks: [...this.landingLocks],
      interlockClosed: this.interlockClosed,
      vaneEngaged: this.vaneEngaged,
      vaneSpreadRatio: this.vaneSpreadRatio,
      lockHookLiftRatio: this.lockHookLiftRatio,
      motorShaftAngleRad: this.motorShaftAngleRad,
      dashpotStrokeRatio: this.dashpotStrokeRatio,
      safetyEdgeTriggered: this.safetyEdgeTimer > 0,
      nudging: this.nudging,
      nudgingBuzzer: this.nudging && this.state === 'CLOSING',
      obstructionTimer: this.obstructionTimer,
      electronicDetectorObstructed: this.electronicDetectorObstructed,
      doorSpeedMps: this.doorSpeedMps,
      doorMotorVoltageV: this.doorMotorVoltageV,
      effectiveMassKg: this.effectiveMassKg,
      kineticEnergyJ: this.kineticEnergyJ,
      kineticEnergyFtLbf: this.kineticEnergyFtLbf,
      avgKineticEnergyFtLbf: this.avgKineticEnergyFtLbf,
      peakKineticEnergyFtLbf: this.peakKineticEnergyFtLbf,
      asmeKeCompliant: this.asmeKeCompliant,
      landingDoors: this.landingDoors.map((ld) => ({ ...ld })),
    };
  }
}
