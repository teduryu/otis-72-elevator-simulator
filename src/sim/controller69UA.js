import { BUILDING_SPEC, MACHINE_72_SPEC, POWER_CONTROL_SPEC } from '../specs/index.js';

/**
 * Otis 69UA / UCL Electromechanical Relay Logic Controller + 2040/TD74 Touch Call Registry.
 * Upper panel: MG, UP, DOWN, BK, HS, ACCEL_1..4, SUICIDE
 * Lower panel: Y, DELTA, DO, DC, LU, LD, SF, DL, OL
 * Protection & auxiliary contacts (PR-A1): GS, P, B1, PR, TS + I^2*t thermal OL latch
 * PR-C1: Micro-Drive LU/LD auto re-leveling, BS excitation interlock, soft-stop step
 * Strictly Three.js-independent.
 */
export class Controller69UA {
  constructor() {
    this.floors = BUILDING_SPEC.floors.value;
    this.ratedSpeed = BUILDING_SPEC.ratedSpeed.value; // 2.54 m/s (500 fpm)
    this.olPickupCurrentA = POWER_CONTROL_SPEC.controller.overloadTripCurrent.value; // 270 A
    this.olThermalLimitI2t = POWER_CONTROL_SPEC.controller.overloadThermalLimitI2t.value; // 18000 A^2*s
    this.initialStartMaxRatio = POWER_CONTROL_SPEC.mgSet.initialStartExcitationMaxRatio.value; // 0.15
    this.softStopVoltageRatio = POWER_CONTROL_SPEC.mgSet.softStopVoltageRatio.value; // 0.08
    this.relevelDeadbandM = MACHINE_72_SPEC.relevelDeadband.value; // 0.006 m (6 mm)
    this.relevelTargetTolM = MACHINE_72_SPEC.relevelTargetTolerance.value; // 0.003 m (3 mm)
    this.relevelSpeedMps = MACHINE_72_SPEC.relevelSpeed.value; // 0.06 m/s

    // Otis 2040/TD74 cold-cathode Electronic Touch Button call latches
    this.carCalls = new Set();
    this.hallUpCalls = new Set();
    this.hallDownCalls = new Set();

    // Active dispatch & motion state
    this.targetFloor = null;
    this.travelDir = 0; // +1 UP, -1 DOWN, 0 IDLE
    this.phase = 'IDLE'; // 'IDLE' | 'WAIT_MG' | 'CLOSE_DOOR' | 'ACCEL' | 'CRUISE' | 'DECEL' | 'LEVELING' | 'STOPPED_DOOR'
    this.eStop = false;

    // F-05: Latched thermal overload (I^2*t) and 3-phase reversal / open-phase protection
    this.phaseFault = false;
    this.overloadThermalEnergy = 0;
    this.overloadTripped = false;

    // Physical relay states (drives 3D upper & lower 69UA slate panel contactors)
    this.relays = {
      // Upper slate panel (10 primary drive/brake/acceleration contactors)
      MG: false,
      UP: false,
      DOWN: false,
      BK: false, // Brake solenoid energized (true = brake lifted)
      ACCEL_1: false,
      ACCEL_2: false,
      ACCEL_3: false,
      ACCEL_4: false,
      HS: false, // High Speed relay
      SUICIDE: true, // NC suicide contacts (true = closed / killing residual voltage)

      // Lower slate panel (9 starter, door, leveling, safety & overload relays)
      Y: false, // Y-Delta starter Wye contactor
      DELTA: false, // Y-Delta starter Delta run contactor
      DO: false, // 6970A Door Open relay
      DC: false, // 6970A Door Close relay
      LU: false, // 6850BJ Up-Leveling relay
      LD: false, // 6850BJ Down-Leveling relay
      SF: true, // Safety String relay (true = intact)
      DL: true, // 6940A Hoistway Door Interlock series relay (true = all 10 landings locked)
      OL: false, // Armature Overload / Thermal Trip relay

      // PR-A1 (F-03 / F-05): Separated Gate Switch & 69UA protection relays
      GS: true, // Car Gate Switch (true = car door closed)
      P: true, // Potential Switch (true = control power & safety string intact)
      B1: false, // Brake Auxiliary / Holding Resistor relay (true = brake in holding stage)
      PR: true, // Phase Reversal / Open-Phase relay (true = normal 3-phase supply)
      TS: true, // 6850BJ Slack Tape Switch (true = selector tape intact)
    };

    this.targetVoltageRatio = 0;
    this.terminalSlowdownClamped = false; // F-06: true when 1LS/2LS actively enforces terminal speed envelope
    this.relevelingActive = false; // F-13: Micro-Drive auto re-leveling active (LU/LD)
    this.bsInterlockActive = false; // F-16: BS brake-open switch clamping excitation
    this.softStopActive = false; // F-16: Soft-stop resistance step prior to brake drop
    this.accelStepTimer = 0;
    this.arrivalLanternFloor = null;
    this.arrivalLanternDir = 0; // +1 UP (1-gong), -1 DOWN (2-gong)
    this.arrivalChimeSeq = 0;

    // F-26: Service Modes (NORMAL | FIRE_PHASE_1 | FIRE_PHASE_2 | INDEPENDENT) & MG Auto-Shutdown
    this.serviceMode = 'NORMAL';
    this.fireRecallFloor = POWER_CONTROL_SPEC.controller.fireRecallFloor.value; // 1F
    this.fireRecallComplete = false;
    this.mgIdleShutdownSec = POWER_CONTROL_SPEC.mgSet.mgIdleShutdownSec.value; // 45 s
    this.mgIdleTimer = 0;
    this.mgAutoShutdownActive = false;
  }

  resetFaults() {
    this.phaseFault = false;
    this.overloadThermalEnergy = 0;
    this.overloadTripped = false;
    this.relays.OL = false;
  }

  setServiceMode(mode) {
    const valid = ['NORMAL', 'FIRE_PHASE_1', 'FIRE_PHASE_2', 'INDEPENDENT'];
    if (!valid.includes(mode)) return;
    this.serviceMode = mode;
    this.fireRecallComplete = false;
    if (mode === 'FIRE_PHASE_1') {
      this.carCalls.clear();
      this.hallUpCalls.clear();
      this.hallDownCalls.clear();
      this.carCalls.add(this.fireRecallFloor);
    } else if (mode === 'FIRE_PHASE_2' || mode === 'INDEPENDENT') {
      this.hallUpCalls.clear();
      this.hallDownCalls.clear();
    }
  }

  triggerThermalOverloadFault() {
    this.overloadThermalEnergy = this.olThermalLimitI2t;
    this.overloadTripped = true;
    this.relays.OL = true;
  }

  pressCarCall(floor) {
    if (this.serviceMode === 'FIRE_PHASE_1') return;
    if (floor >= 1 && floor <= this.floors) {
      this.carCalls.add(floor);
    }
  }

  pressHallCall(floor, dir) {
    if (this.serviceMode !== 'NORMAL') return;
    if (floor < 1 || floor > this.floors) return;
    if (dir >= 0 && floor < this.floors) this.hallUpCalls.add(floor);
    if (dir <= 0 && floor > 1) this.hallDownCalls.add(floor);
  }

  hasAnyCalls() {
    return this.carCalls.size > 0 || this.hallUpCalls.size > 0 || this.hallDownCalls.size > 0;
  }

  clearCallsAt(floor) {
    this.carCalls.delete(floor);
    this.hallUpCalls.delete(floor);
    this.hallDownCalls.delete(floor);
  }

  pickNextTarget(currentFloor) {
    const all = new Set([...this.carCalls, ...this.hallUpCalls, ...this.hallDownCalls]);
    if (all.size === 0) return null;

    // Prefer continuing in current travel direction with same-direction hall calls first (collective selective)
    if (this.travelDir > 0) {
      const sameDirAbove = [...new Set([...this.carCalls, ...this.hallUpCalls])]
        .filter((f) => f >= currentFloor)
        .sort((a, b) => a - b);
      if (sameDirAbove.length > 0) return sameDirAbove[0];
      const above = [...all].filter((f) => f >= currentFloor).sort((a, b) => a - b);
      if (above.length > 0) return above[above.length - 1];
    } else if (this.travelDir < 0) {
      const sameDirBelow = [...new Set([...this.carCalls, ...this.hallDownCalls])]
        .filter((f) => f <= currentFloor)
        .sort((a, b) => b - a);
      if (sameDirBelow.length > 0) return sameDirBelow[0];
      const below = [...all].filter((f) => f <= currentFloor).sort((a, b) => b - a);
      if (below.length > 0) return below[below.length - 1];
    }

    // Otherwise nearest floor
    let best = null;
    let bestDist = Infinity;
    for (const f of all) {
      const d = Math.abs(f - currentFloor);
      if (d < bestDist) {
        bestDist = d;
        best = f;
      }
    }
    return best;
  }

  setRelaysIdle(mgOn) {
    this.relays.MG = mgOn;
    this.relays.UP = false;
    this.relays.DOWN = false;
    this.relays.BK = false;
    this.relays.B1 = false;
    this.relays.ACCEL_1 = false;
    this.relays.ACCEL_2 = false;
    this.relays.ACCEL_3 = false;
    this.relays.ACCEL_4 = false;
    this.relays.HS = false;
    this.relays.SUICIDE = true;
    this.relays.LU = false;
    this.relays.LD = false;
    this.targetVoltageRatio = 0;
    this.terminalSlowdownClamped = false;
    this.relevelingActive = false;
    this.bsInterlockActive = false;
    this.softStopActive = false;
  }

  /**
   * Synchronize lower-panel & protection relays directly from physical drive, door,
   * selector, mechanics, and safety-string states across all operating modes.
   */
  syncAuxiliaryRelays({
    dt = 0,
    drive,
    door,
    selector,
    mechanics = null,
    safetyStringOpen,
    mainDisconnectOpen = false,
  }) {
    const absI = Math.abs(drive.armatureCurrentA || 0);
    if (dt > 0) {
      if (absI > this.olPickupCurrentA) {
        const excess = absI - this.olPickupCurrentA;
        this.overloadThermalEnergy += excess * excess * dt;
        if (this.overloadThermalEnergy >= this.olThermalLimitI2t) {
          this.overloadThermalEnergy = this.olThermalLimitI2t;
          this.overloadTripped = true;
        }
      } else if (!this.overloadTripped && this.overloadThermalEnergy > 0) {
        // Thermal bimetal cool-down when current is within rating
        this.overloadThermalEnergy = Math.max(0, this.overloadThermalEnergy - 1200 * dt);
      }
    }

    const tsIntact = !selector || !selector.slackTapeSwitchOpen;
    const gsClosed = door.gateSwitchClosed !== undefined ? Boolean(door.gateSwitchClosed) : Boolean(door.interlockClosed);
    const dlClosed = door.allLandingLocksClosed !== undefined ? Boolean(door.allLandingLocksClosed) : Boolean(door.interlockClosed);

    this.relays.Y = drive.mgState === 'WYE_START';
    this.relays.DELTA = drive.mgState === 'DELTA_RUN';
    this.relays.DO = door.state === 'OPENING';
    this.relays.DC = door.state === 'CLOSING';
    this.relays.LU =
      (this.phase === 'LEVELING' && (this.relays.UP || Boolean(selector && selector.upLevelContact))) ||
      (this.relevelingActive && this.relays.UP);
    this.relays.LD =
      (this.phase === 'LEVELING' && (this.relays.DOWN || Boolean(selector && selector.downLevelContact))) ||
      (this.relevelingActive && this.relays.DOWN);
    this.relays.GS = gsClosed;
    this.relays.DL = dlClosed;
    this.relays.TS = tsIntact;
    if (mainDisconnectOpen) {
      this.relays.Y = false;
      this.relays.DELTA = false;
      this.relays.DO = false;
      this.relays.DC = false;
      this.relays.LU = false;
      this.relays.LD = false;
      this.relays.PR = false;
      this.relays.B1 = false;
      this.relays.OL = this.overloadTripped;
      this.relays.SF = false;
      this.relays.P = false;
    } else {
      this.relays.PR = !this.phaseFault;
      this.relays.B1 = Boolean(
        mechanics && mechanics.brakeStage === 'HOLDING' && mechanics.brakeCoilCurrentA > 0.5
      );
      this.relays.OL = this.overloadTripped || absI > this.olPickupCurrentA;
      this.relays.SF = !this.eStop && !safetyStringOpen && !this.phaseFault && !this.overloadTripped && tsIntact;
      this.relays.P = this.relays.SF && this.relays.PR;
    }
  }

  _doorsProvedClosedAndLocked(door) {
    const gsClosed = door.gateSwitchClosed !== undefined ? Boolean(door.gateSwitchClosed) : Boolean(door.interlockClosed);
    const dlClosed = door.allLandingLocksClosed !== undefined ? Boolean(door.allLandingLocksClosed) : Boolean(door.interlockClosed);
    return gsClosed && dlClosed;
  }

  /**
   * Step 69UA relay logic.
   */
  step(dt, { carY, carV, selector, drive, door, safety = null, mechanics = null }) {
    // Top-level safety string / electrical protection gate (E-Stop, Phase Reversal, Latched Thermal OL, TS)
    if (this.eStop || this.phaseFault || this.overloadTripped || (selector && selector.slackTapeSwitchOpen)) {
      this.setRelaysIdle(false);
      this.phase = this.eStop ? 'IDLE' : 'SAFETY_TRIP';
      return;
    }

    const currentFloor = selector.currentFloor;
    const doorsSafe = this._doorsProvedClosedAndLocked(door);

    // Keep MG awake if there are calls or active run
    const needMg = this.hasAnyCalls() || this.phase !== 'IDLE' || this.relevelingActive;

    // F-13: Micro-Drive Automatic Re-Leveling (LU/LD) inside leveling zone even with doors open!
    const handleMicroDriveRelevel = () => {
      const absErr = Math.abs(selector.levelErrorM);
      const shouldStart = selector.inLevelingZone && absErr >= this.relevelDeadbandM;
      const shouldContinue = this.relevelingActive && selector.inLevelingZone && absErr > this.relevelTargetTolM;

      if (!shouldStart && !shouldContinue) {
        this.relevelingActive = false;
        this._relevelIntegral = 0;
        return false;
      }

      this.relevelingActive = true;
      this.relays.MG = true;
      if (drive.mgState !== 'DELTA_RUN') {
        this.relays.UP = false;
        this.relays.DOWN = false;
        this.relays.BK = false;
        this.relays.SUICIDE = true;
        this.relays.LU = false;
        this.relays.LD = false;
        this.targetVoltageRatio = 0;
        this._relevelIntegral = 0;
        return true;
      }

      // Overdamped Micro-Drive velocity + integral load-compensation (zero steady-state droop at 1,588 kg)
      this._relevelIntegral = Math.max(-0.08, Math.min(0.08, (this._relevelIntegral || 0) + selector.levelErrorM * dt * 18.0));
      const cmdV = selector.levelErrorM * 3.0 + this._relevelIntegral;
      const desiredV = Math.max(-this.relevelSpeedMps * 1.4, Math.min(this.relevelSpeedMps * 1.4, cmdV));
      const dir = desiredV >= 0 ? 1 : -1;
      this.relays.UP = dir > 0;
      this.relays.DOWN = dir < 0;
      this.relays.LU = dir > 0;
      this.relays.LD = dir < 0;
      this.relays.BK = true;
      this.relays.SUICIDE = false;
      this.relays.ACCEL_1 = true;
      this.relays.ACCEL_2 = false;
      this.relays.ACCEL_3 = false;
      this.relays.ACCEL_4 = false;
      this.relays.HS = false;
      this.bsInterlockActive = Boolean(mechanics && !mechanics.brakeFullyOpenSwitch);
      this.softStopActive = false;
      const rawRatio = Math.abs(desiredV) / this.ratedSpeed;
      this.targetVoltageRatio = this.bsInterlockActive
        ? Math.min(this.initialStartMaxRatio, rawRatio)
        : rawRatio;
      return true;
    };

    if (this.phase === 'IDLE') {
      if (handleMicroDriveRelevel()) {
        this.mgIdleTimer = 0;
        this.mgAutoShutdownActive = false;
        return;
      }
      const next = this.pickNextTarget(currentFloor);
      if (next !== null) {
        this.mgIdleTimer = 0;
        this.mgAutoShutdownActive = false;
        if (next === currentFloor && selector.isLeveled) {
          this.clearCallsAt(currentFloor);
          if (this.serviceMode === 'FIRE_PHASE_1' && currentFloor === this.fireRecallFloor) {
            this.fireRecallComplete = true;
          }
          door.requestOpen();
          this.phase = 'STOPPED_DOOR';
          return;
        }
        this.targetFloor = next;
        this.travelDir = next > currentFloor ? 1 : -1;
        this.relays.MG = true;
        this.phase = drive.mgState === 'DELTA_RUN' ? 'CLOSE_DOOR' : 'WAIT_MG';
        return;
      }
      // F-26: MG idle auto-shutdown after no-load standby delay
      if (drive.mgState === 'DELTA_RUN') {
        this.mgIdleTimer += dt;
        if (this.mgIdleTimer >= this.mgIdleShutdownSec) {
          this.mgAutoShutdownActive = true;
        }
      } else {
        this.mgIdleTimer = 0;
      }
      this.setRelaysIdle(needMg && !this.mgAutoShutdownActive);
      return;
    }

    if (this.phase === 'STOPPED_DOOR') {
      if (handleMicroDriveRelevel()) return;
      this.setRelaysIdle(needMg);
      // Pressing the current floor while doors are cycling re-opens/extends dwell without leaving a stale call
      if (
        selector.isLeveled &&
        (this.carCalls.has(currentFloor) || this.hallUpCalls.has(currentFloor) || this.hallDownCalls.has(currentFloor))
      ) {
        this.clearCallsAt(currentFloor);
        door.requestOpen();
      }
      if (this.serviceMode === 'FIRE_PHASE_1' && currentFloor === this.fireRecallFloor && selector.isLeveled) {
        this.fireRecallComplete = true;
        if (door.state === 'OPEN') door.phaseTimer = 0;
        else if (door.state === 'CLOSED' || door.state === 'CLOSING') door.requestOpen();
        return;
      }
      // A-39: Suppress auto-close dwell in FIRE_PHASE_2 & INDEPENDENT modes (hold doors open until commanded)
      if ((this.serviceMode === 'FIRE_PHASE_2' || this.serviceMode === 'INDEPENDENT') && door.state === 'OPEN') {
        door.phaseTimer = 0;
      }
      if (door.state === 'CLOSED' && doorsSafe) {
        this.arrivalLanternFloor = null;
        this.arrivalLanternDir = 0;
        this.phase = 'IDLE';
      }
      return;
    }

    if (this.phase === 'WAIT_MG') {
      this.setRelaysIdle(true);
      if (drive.mgState === 'DELTA_RUN') {
        this.phase = 'CLOSE_DOOR';
      }
      return;
    }

    if (this.phase === 'CLOSE_DOOR') {
      this.setRelaysIdle(true);
      if (door.state !== 'CLOSED' || !doorsSafe) {
        door.requestClose();
        return;
      }
      this.accelStepTimer = 0;
      this.phase = 'ACCEL';
    }

    // Active run phases: ACCEL / CRUISE / DECEL / LEVELING
    if (!doorsSafe) {
      this.setRelaysIdle(true);
      this.phase = 'CLOSE_DOOR';
      return;
    }

    const brakeDecel = 1.05; // m/s^2 comfortable Otis UMV deceleration
    const absV = Math.abs(carV);
    const stoppingDist = (absV * absV) / (2 * brakeDecel) + 0.55;

    // A-04: FIRE_PHASE_1 immediately interrupts runs away from recall floor to stop at nearest safe floor
    if (
      this.serviceMode === 'FIRE_PHASE_1' &&
      (this.phase === 'ACCEL' || this.phase === 'CRUISE') &&
      this.targetFloor !== this.fireRecallFloor
    ) {
      const recallY = selector.getFloorY(this.fireRecallFloor);
      const movingTowardRecall =
        (this.travelDir > 0 && recallY >= carY) || (this.travelDir < 0 && recallY <= carY);
      if (movingTowardRecall && Math.abs(recallY - carY) >= stoppingDist) {
        this.targetFloor = this.fireRecallFloor;
      } else if (this.travelDir > 0) {
        for (let f = currentFloor; f <= this.floors; f += 1) {
          if (selector.getFloorY(f) - carY >= stoppingDist) {
            this.targetFloor = Math.min(this.targetFloor, f);
            break;
          }
        }
      } else if (this.travelDir < 0) {
        for (let f = currentFloor; f >= 1; f -= 1) {
          if (carY - selector.getFloorY(f) >= stoppingDist) {
            this.targetFloor = Math.max(this.targetFloor, f);
            break;
          }
        }
      }
    }

    // Collective-selective intermediate stop pickup during ACCEL/CRUISE if safe braking distance remains
    if (this.phase === 'ACCEL' || this.phase === 'CRUISE') {
      const candidates =
        this.travelDir > 0
          ? new Set([...this.carCalls, ...this.hallUpCalls])
          : new Set([...this.carCalls, ...this.hallDownCalls]);
      for (const f of candidates) {
        const fy = selector.getFloorY(f);
        const dToF = fy - carY;
        const inDirection = this.travelDir > 0 ? dToF > stoppingDist : dToF < -stoppingDist;
        const closerThanTarget =
          this.travelDir > 0 ? f < this.targetFloor : f > this.targetFloor;
        if (inDirection && closerThanTarget) {
          this.targetFloor = f;
        }
      }
    }

    const targetY = selector.getFloorY(this.targetFloor);
    const distToTarget = targetY - carY;
    const absDist = Math.abs(distToTarget);
    const dirToTarget = distToTarget >= 0 ? 1 : -1;

    this.relays.MG = true;
    this.relays.UP = dirToTarget > 0;
    this.relays.DOWN = dirToTarget < 0;
    this.relays.BK = true;
    this.relays.SUICIDE = false;

    this.bsInterlockActive = false;
    this.softStopActive = false;

    if (this.phase === 'ACCEL' || this.phase === 'CRUISE') {
      if (absDist <= stoppingDist) {
        this.phase = 'DECEL';
      } else {
        this.accelStepTimer += dt;
        // F-16: Brake Fully Open Switch (BS) excitation interlock
        // Holds excitation at <= 15% step 1 until brake shoes clear drum
        if (mechanics && !mechanics.brakeFullyOpenSwitch) {
          this.bsInterlockActive = true;
          this.relays.ACCEL_1 = true;
          this.relays.ACCEL_2 = false;
          this.relays.ACCEL_3 = false;
          this.relays.ACCEL_4 = false;
          this.relays.HS = false;
          this.targetVoltageRatio = this.initialStartMaxRatio;
        } else {
          // Sequential resistance shorting steps 1 -> 2 -> 3 -> 4 -> HS (Ward-Leonard UMV)
          this.relays.ACCEL_1 = this.accelStepTimer >= 0.0;
          this.relays.ACCEL_2 = this.accelStepTimer >= 0.35;
          this.relays.ACCEL_3 = this.accelStepTimer >= 0.75;
          this.relays.ACCEL_4 = this.accelStepTimer >= 1.15;
          this.relays.HS = this.accelStepTimer >= 1.55;

          if (this.relays.HS) {
            this.phase = 'CRUISE';
            this.targetVoltageRatio = 1.0;
          } else if (this.relays.ACCEL_4) {
            this.targetVoltageRatio = 0.82;
          } else if (this.relays.ACCEL_3) {
            this.targetVoltageRatio = 0.60;
          } else if (this.relays.ACCEL_2) {
            this.targetVoltageRatio = 0.36;
          } else {
            // Elevator World rule: Step 1 <= 15% of full-speed voltage
            this.targetVoltageRatio = 0.15;
          }
        }
      }
    }

    if (this.phase === 'DECEL') {
      const desiredV = Math.min(this.ratedSpeed, Math.sqrt(Math.max(0, 2 * brakeDecel * absDist)));
      const contRatio = Math.max(0.06, desiredV / this.ratedSpeed);
      // F-16: 6850BJ discrete cam-step slowdown ceiling blended smoothly with stopping curve
      const camRatioMap = [0.14, 0.36, 0.60, 0.82, 1.0];
      const camStep =
        selector.slowdownCamStep !== undefined ? Math.max(0, Math.min(4, selector.slowdownCamStep)) : 4;
      const camCap = camRatioMap[camStep];
      const ratio = Math.min(contRatio, Math.max(contRatio * 0.85, camCap));
      this.targetVoltageRatio = ratio;
      this.relays.HS = false;
      this.relays.ACCEL_4 = ratio > 0.72;
      this.relays.ACCEL_3 = ratio > 0.48;
      this.relays.ACCEL_2 = ratio > 0.25;
      this.relays.ACCEL_1 = true;

      if (absDist <= 0.18) {
        this.phase = 'LEVELING';
      }
    }

    // F-06: 1LS (bottom) / 2LS (top) Normal Terminal Slowdown forced speed clamp
    this.terminalSlowdownClamped = false;
    if (safety && (this.phase === 'ACCEL' || this.phase === 'CRUISE' || this.phase === 'DECEL')) {
      const approachingBottom = dirToTarget < 0 && Boolean(safety.normalLimit1LS);
      const approachingTop = dirToTarget > 0 && Boolean(safety.normalLimit2LS);
      if (approachingBottom || approachingTop) {
        const terminalY = approachingBottom ? selector.bottomFloorY : selector.getFloorY(this.floors);
        const distToTerminal = Math.max(0, approachingBottom ? carY - terminalY : terminalY - carY);
        const maxEnvV = Math.min(this.ratedSpeed, Math.max(0.12, Math.sqrt(2 * brakeDecel * distToTerminal)));
        const maxEnvRatio = maxEnvV / this.ratedSpeed;
        if (this.targetVoltageRatio > maxEnvRatio || (this.relays.HS && distToTerminal <= safety.normalSlowdownDistM) || absV > maxEnvV) {
          this.targetVoltageRatio = Math.min(this.targetVoltageRatio, maxEnvRatio);
          this.relays.HS = false;
          this.terminalSlowdownClamped = true;
          if (this.phase === 'ACCEL' || this.phase === 'CRUISE') {
            this.phase = 'DECEL';
          }
        }
      }
    }

    if (this.phase === 'LEVELING') {
      this.relays.HS = false;
      this.relays.ACCEL_4 = false;
      this.relays.ACCEL_3 = false;
      this.relays.ACCEL_2 = false;
      this.relays.ACCEL_1 = true;

      const creepV = Math.min(0.22, Math.max(0.03, absDist * 1.4));
      this.targetVoltageRatio = creepV / this.ratedSpeed;
      // F-16: Soft-stop resistance step prior to brake drop
      if (absDist <= 0.045 && absV > 0.02) {
        this.softStopActive = true;
        this.targetVoltageRatio = Math.min(this.targetVoltageRatio, this.softStopVoltageRatio);
      }

      if (absDist <= 0.008 && absV <= 0.045) {
        const arrivedFloor = this.targetFloor;
        const nextDir = arrivedFloor >= this.floors ? -1 : arrivedFloor <= 1 ? 1 : (this.travelDir || 1);
        this.arrivalLanternFloor = arrivedFloor;
        this.arrivalLanternDir = nextDir;
        this.arrivalChimeSeq += 1;
        this.setRelaysIdle(true);
        this.clearCallsAt(arrivedFloor);
        this.targetFloor = null;
        if (this.serviceMode === 'FIRE_PHASE_1' && arrivedFloor !== this.fireRecallFloor) {
          // A-04: Suppress door opening at intermediate non-recall floors and immediately reverse to recall floor
          this.carCalls.add(this.fireRecallFloor);
          this.phase = 'IDLE';
        } else {
          door.requestOpen();
          this.phase = 'STOPPED_DOOR';
        }
      }
    }
  }

  getState() {
    return {
      phase: this.phase,
      targetFloor: this.targetFloor,
      travelDir: this.travelDir,
      eStop: this.eStop,
      phaseFault: this.phaseFault,
      overloadTripped: this.overloadTripped,
      overloadThermalRatio: Math.min(1, this.overloadThermalEnergy / this.olThermalLimitI2t),
      relays: { ...this.relays },
      targetVoltageRatio: this.targetVoltageRatio,
      terminalSlowdownClamped: this.terminalSlowdownClamped,
      relevelingActive: this.relevelingActive,
      bsInterlockActive: this.bsInterlockActive,
      softStopActive: this.softStopActive,
      serviceMode: this.serviceMode,
      fireRecallComplete: this.fireRecallComplete,
      mgIdleTimer: this.mgIdleTimer,
      mgAutoShutdownActive: this.mgAutoShutdownActive,
      carCalls: [...this.carCalls].sort((a, b) => a - b),
      hallUpCalls: [...this.hallUpCalls].sort((a, b) => a - b),
      hallDownCalls: [...this.hallDownCalls].sort((a, b) => a - b),
      arrivalLanternFloor: this.arrivalLanternFloor,
      arrivalLanternDir: this.arrivalLanternDir,
      arrivalChimeSeq: this.arrivalChimeSeq,
    };
  }
}
