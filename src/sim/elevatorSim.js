import { WardLeonardDrive } from './wardLeonard.js';
import { Selector6850BJ } from './selector6850.js';
import { DoorOperator6970A } from './door6970.js';
import { Controller69UA } from './controller69UA.js';
import { TractionMechanics } from './mechanics.js';
import { SafetySystem } from './safetySystem.js';

/**
 * Top-level deterministic 120 Hz Headless Elevator Simulation Kernel.
 * Strictly Three.js-independent.
 */
export class ElevatorSimulation {
  constructor() {
    this.fixedDt = 1 / 120;
    this.accumulator = 0;
    this.simTime = 0;

    this.drive = new WardLeonardDrive();
    this.selector = new Selector6850BJ();
    this.door = new DoorOperator6970A();
    this.controller = new Controller69UA();
    this.mechanics = new TractionMechanics();
    this.safety = new SafetySystem();
    this.suicideCircuitOpen = false; // PR-C1 / F-15 hook ready for PR-E1 fault injection
    this.mainDisconnectOpen = false; // F-29: machine room main disconnect switch
    this.manualBrakeReleased = false; // F-29: #72 manual brake release lever

    this.selector.update(this.mechanics.carY, this.mechanics.carV);
    this.controller.syncAuxiliaryRelays({
      dt: 0,
      drive: this.drive,
      door: this.door,
      selector: this.selector,
      mechanics: this.mechanics,
      safetyStringOpen: false,
    });
  }

  pressCarCall(floor) {
    if (this.safety.testMode !== 'NORMAL') return;
    this.controller.pressCarCall(floor);
  }

  pressHallCall(floor, dir) {
    if (this.safety.testMode !== 'NORMAL') return;
    this.controller.pressHallCall(floor, dir);
  }

  setPassengerLoad(kg) {
    this.mechanics.setPassengerLoad(kg);
  }

  setEmergencyStop(active) {
    this.controller.eStop = Boolean(active);
  }

  setPitStopSwitch(open) {
    this.safety.pitStopOpen = Boolean(open);
  }

  // --- PR-A1 (F-03 / F-05): Individual Safety & Protection Contact Controls ---

  setLandingDoorLock(floor, locked) {
    this.door.setLandingLock(floor, locked);
  }

  setGateSwitchFault(open) {
    this.door.setGateSwitchFault(open);
  }

  setSelectorTapeBroken(broken) {
    this.selector.setTapeBroken(broken);
  }

  setCompSheaveSwitchOpen(open) {
    this.safety.compSheaveSwitchOpen = Boolean(open);
  }

  setGovTensionSwitchOpen(open) {
    this.safety.govTensionSwitchOpen = Boolean(open);
  }

  setPhaseFault(fault) {
    this.controller.phaseFault = Boolean(fault);
  }

  setSuicideCircuitOpen(open) {
    this.suicideCircuitOpen = Boolean(open);
  }

  // --- PR-C2 (F-17 / F-19 / F-20): Traction Slip & Door Controls ---

  setTractionOilContamination(active) {
    this.mechanics.setOilContamination(active);
  }

  setElectronicDetectorObstructed(active) {
    this.door.setElectronicDetectorObstructed(active);
  }

  triggerDoorNudging() {
    this.door.triggerNudging();
  }

  setLandingDoorManualOpen(floor, openRatio = 0.5, heldOpen = false) {
    this.door.setLandingDoorManualOpen(floor, openRatio, heldOpen);
  }

  // --- PR-E1 (F-26 / F-27 / F-28 / F-29): Service Modes, Fault Injection & Authentic Recovery ---

  setServiceMode(mode) {
    this.controller.setServiceMode(mode);
  }

  setLimits1LS2LSFault(fault) {
    this.safety.limits1LS2LSFault = Boolean(fault);
  }

  triggerOverloadFault() {
    this.controller.triggerThermalOverloadFault();
  }

  setMainDisconnectOpen(open) {
    this.mainDisconnectOpen = Boolean(open);
  }

  setManualBrakeReleased(released) {
    this.manualBrakeReleased = Boolean(released);
  }

  startAuthenticFgcRecovery() {
    this.safety.startAuthenticFgcRecovery(this.mechanics.carY);
    this.controller.phase = 'INSPECTION';
    this.controller.setRelaysIdle(true);
  }

  resetGovernorManual() {
    const ok = this.safety.resetGovernorManual();
    if (ok && this.safety.testMode === 'INSPECTION') {
      this.safety.setTestMode('NORMAL');
      this.controller.phase = 'IDLE';
    }
    return ok;
  }

  requestDoorOpen() {
    if (this.safety.testMode === 'NORMAL' && this.selector.isLeveled && Math.abs(this.mechanics.carV) < 0.05) {
      this.door.requestOpen();
    }
  }

  requestDoorClose() {
    this.door.requestClose();
  }

  triggerDoorSafetyEdge() {
    return this.door.triggerSafetyEdge();
  }

  // --- Phase 5 Safety Test Sandbox & Inspection Controls ---

  _prepareSandboxTest(testMode, startFloor, loadKg) {
    this.safety.setTestMode(testMode);
    this.controller.eStop = false;
    this.controller.resetFaults();
    this.controller.serviceMode = 'NORMAL';
    this.controller.fireRecallComplete = false;
    this.controller.targetFloor = null;
    this.suicideCircuitOpen = false;
    this.mainDisconnectOpen = false;
    this.manualBrakeReleased = false;
    this.mechanics.setOilContamination(false);
    this.selector.setTapeBroken(false);
    this.controller.carCalls.clear();
    this.controller.hallUpCalls.clear();
    this.controller.hallDownCalls.clear();
    this.controller.setRelaysIdle(true);
    this.controller.phase = testMode;
    this.door.resetLocks();
    this.mechanics.setPassengerLoad(loadKg);
    this.mechanics.carY = this.selector.getFloorY(startFloor);
    this.mechanics.carV = 0;
    this.drive.mgState = 'DELTA_RUN';
    this.drive.mgRpm = 1800;
    this.drive.armatureCurrentA = 0;
    this.drive.shuntFieldA = 0;
    this.drive.shuntFieldRate = 0;
    this.selector.update(this.mechanics.carY, this.mechanics.carV);
  }

  startOverspeedTest() {
    // Place full-load car at 9F and release brake for overspeed free-fall/runaway test
    this._prepareSandboxTest('OVERSPEED_TEST', 9, this.mechanics.ratedLoad);
  }

  startBufferTest() {
    // Place car at 3F, spin up MG, drive downward into Otis 2220 oil buffer at ~500 fpm
    this._prepareSandboxTest('BUFFER_TEST', 3, this.mechanics.ratedLoad);
  }

  startCwtBufferTest() {
    // Place empty car at 8F and drive upward past 10F so counterweight strikes CWT Otis 2220 buffer
    this._prepareSandboxTest('CWT_BUFFER_TEST', 8, 0);
  }

  setInspectionMode(enabled) {
    if (enabled) {
      this.safety.setTestMode('INSPECTION');
      this.controller.carCalls.clear();
      this.controller.hallUpCalls.clear();
      this.controller.hallDownCalls.clear();
      this.controller.setRelaysIdle(true);
      this.controller.phase = 'INSPECTION';
      this.door.requestClose();
    } else {
      this.resetSafety();
    }
  }

  setInspectionCommand(dir) {
    this.safety.insCmdDir = dir > 0 ? 1 : dir < 0 ? -1 : 0;
  }

  resetSafety() {
    this.safety.reset();
    this.suicideCircuitOpen = false;
    this.mainDisconnectOpen = false;
    this.manualBrakeReleased = false;
    this.mechanics.setOilContamination(false);
    this.drive.armatureCurrentA = 0;
    this.drive.shuntFieldA = 0;
    this.drive.shuntFieldRate = 0;
    this.selector.setTapeBroken(false);
    this.door.resetLocks();
    this.controller.eStop = false;
    this.controller.resetFaults();
    this.controller.setRelaysIdle(false);
    this.controller.phase = 'IDLE';
    this.controller.targetFloor = null;
    this.controller.arrivalLanternFloor = null;
    this.controller.arrivalLanternDir = 0;
    // If car was compressed into pit buffer or overtraveled into CWT buffer, return cleanly to terminal sill
    if (this.mechanics.carY < this.selector.bottomFloorY - 0.1) {
      this.mechanics.carY = this.selector.bottomFloorY;
      this.mechanics.carV = 0;
    } else if (this.mechanics.carY > this.selector.getFloorY(this.controller.floors) + 0.1) {
      this.mechanics.carY = this.selector.getFloorY(this.controller.floors);
      this.mechanics.carV = 0;
    }
    this.selector.update(this.mechanics.carY, this.mechanics.carV);
  }

  /**
   * Advance exactly one fixed simulation substep (dt = 1/120 s).
   */
  stepFixed(dt = this.fixedDt) {
    this.simTime += dt;

    // 1. Update 6850BJ selector from current car Y and velocity
    this.selector.update(this.mechanics.carY, this.mechanics.carV);

    // 2. Step Safety System (Type F Governor, Type B FGC, L7S Limits, Pit/Tension/TS Switches, Otis 2220 Buffer)
    const safetyOut = this.safety.step(dt, {
      carY: this.mechanics.carY,
      carV: this.mechanics.carV,
      carA: this.mechanics.carA,
      totalCarMass: this.mechanics.getTotalCarMass(),
      counterweightY: this.mechanics.getCounterweightY(),
      counterweightMass: this.mechanics.counterweightMass,
      slackTapeSwitchOpen: this.selector.slackTapeSwitchOpen,
    });

    // 3. Evaluate 69UA relay logic OR active Sandbox Test Mode
    let dir = 0;
    let targetVoltageRatio = 0;
    let brakeEnergized = false;
    let suicideClosed = true;
    let mgRunCmd = false;

    if (this.safety.testMode === 'NORMAL') {
      if (safetyOut.safetyStringOpen) {
        this.controller.setRelaysIdle(false);
        this.controller.phase = 'SAFETY_TRIP';
      } else {
        if (this.controller.phase === 'SAFETY_TRIP') {
          this.controller.phase = 'IDLE';
        }
        this.controller.step(dt, {
          carY: this.mechanics.carY,
          carV: this.mechanics.carV,
          selector: this.selector,
          drive: this.drive,
          door: this.door,
          safety: this.safety,
          mechanics: this.mechanics,
        });
      }
      dir = this.controller.relays.UP ? 1 : this.controller.relays.DOWN ? -1 : 0;
      targetVoltageRatio = this.controller.targetVoltageRatio;
      brakeEnergized = this.controller.relays.BK;
      suicideClosed = this.controller.relays.SUICIDE;
      mgRunCmd = this.controller.relays.MG;
    } else if (this.safety.testMode === 'OVERSPEED_TEST') {
      mgRunCmd = true;
      const tripped = this.safety.govMechanicalTripped;
      dir = tripped ? 0 : -1;
      targetVoltageRatio = tripped ? 0 : 1.25;
      brakeEnergized = true;
      suicideClosed = tripped;
      this.controller.relays.MG = true;
      this.controller.relays.DOWN = !tripped;
      this.controller.relays.UP = false;
      this.controller.relays.BK = brakeEnergized;
      this.controller.relays.HS = !tripped;
      this.controller.relays.SUICIDE = suicideClosed;
      this.controller.phase = tripped ? 'FGC_CLAMPED' : 'OVERSPEED_RUNAWAY';
    } else if (this.safety.testMode === 'BUFFER_TEST') {
      mgRunCmd = true;
      const hit = this.safety.bufferSwitchTripped;
      dir = hit ? 0 : -1;
      targetVoltageRatio = hit ? 0 : 1.0;
      brakeEnergized = !hit;
      suicideClosed = hit;
      this.controller.relays.MG = true;
      this.controller.relays.DOWN = !hit;
      this.controller.relays.UP = false;
      this.controller.relays.BK = brakeEnergized;
      this.controller.relays.HS = !hit;
      this.controller.relays.SUICIDE = suicideClosed;
      this.controller.phase = hit ? 'BUFFER_STRUCK' : 'BUFFER_APPROACH';
    } else if (this.safety.testMode === 'CWT_BUFFER_TEST') {
      mgRunCmd = true;
      const hit = this.safety.cwtBufferSwitchTripped;
      dir = hit ? 0 : 1;
      targetVoltageRatio = hit ? 0 : 1.0;
      brakeEnergized = !hit;
      suicideClosed = hit;
      this.controller.relays.MG = true;
      this.controller.relays.UP = !hit;
      this.controller.relays.DOWN = false;
      this.controller.relays.BK = brakeEnergized;
      this.controller.relays.HS = !hit;
      this.controller.relays.SUICIDE = suicideClosed;
      this.controller.phase = hit ? 'CWT_BUFFER_STRUCK' : 'CWT_BUFFER_APPROACH';
    } else if (this.safety.testMode === 'INSPECTION') {
      // Top-of-Car low-speed Inspection Mode (~75 fpm) gated by GS+DL, E-Stop & safety string
      const doorsSafe = this.door.gateSwitchClosed && this.door.allLandingLocksClosed;
      const allowFgcCreepUp =
        this.safety.recoveryStage === 'WEDGE_RELEASE_NEEDED' && this.safety.insCmdDir > 0;
      const govOrFgcClear =
        allowFgcCreepUp ||
        (!this.safety.govElectricalTripped &&
          !this.safety.govMechanicalTripped &&
          !this.safety.sosTripped &&
          !this.safety.fgcEngaged);
      const insElectricalOk =
        !this.controller.eStop &&
        !this.controller.phaseFault &&
        !this.controller.overloadTripped &&
        !this.safety.pitStopOpen &&
        !this.safety.compSheaveSwitchOpen &&
        !this.safety.govTensionSwitchOpen &&
        !this.selector.slackTapeSwitchOpen;
      const insSafe =
        doorsSafe &&
        insElectricalOk &&
        !this.safety.bufferSwitchTripped &&
        !this.safety.cwtBufferSwitchTripped &&
        govOrFgcClear;
      mgRunCmd = insElectricalOk && !this.safety.bufferSwitchTripped && !this.safety.cwtBufferSwitchTripped;
      const rawInsDir = insSafe ? this.safety.insCmdDir : 0;
      const blockedDown = rawInsDir < 0 && (this.mechanics.carY <= this.selector.bottomFloorY || this.safety.lowerFinalLimitTripped);
      const blockedUp = rawInsDir > 0 && (this.mechanics.carY >= this.selector.topFloorY || this.safety.upperFinalLimitTripped);
      const insDir = blockedDown || blockedUp ? 0 : rawInsDir;
      const canRun = insDir !== 0 && this.drive.mgState === 'DELTA_RUN';
      dir = canRun ? insDir : 0;
      targetVoltageRatio = canRun ? 0.16 : 0;
      brakeEnergized = canRun;
      suicideClosed = !canRun;
      this.controller.relays.MG = mgRunCmd;
      this.controller.relays.UP = canRun && insDir > 0;
      this.controller.relays.DOWN = canRun && insDir < 0;
      this.controller.relays.BK = brakeEnergized;
      this.controller.relays.ACCEL_1 = canRun;
      this.controller.relays.ACCEL_2 = false;
      this.controller.relays.ACCEL_3 = false;
      this.controller.relays.ACCEL_4 = false;
      this.controller.relays.HS = false;
      this.controller.relays.SUICIDE = suicideClosed;
      this.controller.phase = canRun ? (insDir > 0 ? 'INS_UP' : 'INS_DOWN') : 'INS_IDLE';
    }

    if (this.mainDisconnectOpen) {
      mgRunCmd = false;
      dir = 0;
      targetVoltageRatio = 0;
      brakeEnergized = false;
      suicideClosed = true;
      this.controller.setRelaysIdle(false);
      this.controller.phase = 'SAFETY_TRIP';
    }
    const manualBrakeReleased = this.manualBrakeReleased;

        // 4. Step 6970A door operator & 6940A per-floor interlocks
    const allowOpen = this.safety.testMode === 'NORMAL' && this.selector.isLeveled && Math.abs(this.mechanics.carV) < 0.08;
    this.door.step(dt, allowOpen, this.selector.currentFloor);

    // 5. Step MG set & Ward-Leonard UMV drive
    this.drive.step(dt, {
      mgRunCmd,
      direction: dir,
      targetVoltageRatio,
      suicideClosed,
      suicideCircuitOpen: this.suicideCircuitOpen,
      softStopActive: this.controller.softStopActive,
      allowRelevel: this.controller.relevelingActive,
      doorClosed: this.door.gateSwitchClosed && this.door.allLandingLocksClosed,
      driveOmegaRadS: this.mechanics.getDriveOmegaRadS(),
    });

    // 6. Step mechanical plant (#72 torque + 2-stage brake + FGC clamp + Otis 2220 oil buffer + governor rope clamp)
    this.mechanics.step(dt, {
      emTorqueNm: this.drive.getElectromagneticTorque(),
      brakeEnergized,
      manualBrakeReleased,
      fgcForceUpN: safetyOut.fgcForceUpN,
      bufferForceUpN: safetyOut.bufferForceUpN,
      cwtBufferForceDownCarN: safetyOut.cwtBufferForceDownCarN,
      allowBufferTravel: this.safety.testMode === 'BUFFER_TEST' || this.safety.testMode === 'CWT_BUFFER_TEST',
      govJawClamped: this.safety.govMechanicalTripped,
    });

    this.selector.update(this.mechanics.carY, this.mechanics.carV, this.controller.targetFloor);

    // 7. Sync lower-panel & protection 69UA relays (Y, DELTA, DO, DC, LU, LD, SF, DL, GS, OL, P, B1, PR, TS)
    this.controller.syncAuxiliaryRelays({
      dt,
      drive: this.drive,
      door: this.door,
      selector: this.selector,
      mechanics: this.mechanics,
      safetyStringOpen: safetyOut.safetyStringOpen,
      mainDisconnectOpen: this.mainDisconnectOpen,
    });
  }

  update(frameDt) {
    if (!Number.isFinite(frameDt) || frameDt <= 0) return;
    const clamped = Math.min(0.1, frameDt);
    this.accumulator += clamped;
    while (this.accumulator >= this.fixedDt) {
      this.stepFixed(this.fixedDt);
      this.accumulator -= this.fixedDt;
    }
  }

  getSnapshot() {
    return {
      simTime: this.simTime,
      drive: this.drive.getState(),
      selector: this.selector.getState(),
      door: this.door.getState(),
      controller: this.controller.getState(),
      mechanics: this.mechanics.getState(),
      safety: this.safety.getState(),
      ops: {
        mainDisconnectOpen: this.mainDisconnectOpen,
        manualBrakeReleased: this.manualBrakeReleased,
        suicideCircuitOpen: this.suicideCircuitOpen,
      },
    };
  }
}
