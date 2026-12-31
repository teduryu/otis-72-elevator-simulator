import { BUILDING_SPEC } from '../specs/index.js';

/**
 * Otis 69UA / UCL Electromechanical Relay Logic Controller + 2040/TD74 Touch Call Registry.
 * Upper panel: MG, UP, DOWN, BK, HS, ACCEL_1..4, SUICIDE
 * Lower panel: Y, DELTA, DO, DC, LU, LD, SF, DL, OL
 * Strictly Three.js-independent.
 */
export class Controller69UA {
  constructor() {
    this.floors = BUILDING_SPEC.floors.value;
    this.ratedSpeed = BUILDING_SPEC.ratedSpeed.value; // 2.54 m/s (500 fpm)

    // Otis 2040/TD74 cold-cathode Electronic Touch Button call latches
    this.carCalls = new Set();
    this.hallUpCalls = new Set();
    this.hallDownCalls = new Set();

    // Active dispatch & motion state
    this.targetFloor = null;
    this.travelDir = 0; // +1 UP, -1 DOWN, 0 IDLE
    this.phase = 'IDLE'; // 'IDLE' | 'WAIT_MG' | 'CLOSE_DOOR' | 'ACCEL' | 'CRUISE' | 'DECEL' | 'LEVELING' | 'STOPPED_DOOR'
    this.eStop = false;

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
      DL: true, // 6940A Door Interlock relay (true = all doors locked)
      OL: false, // Armature Overload / Current-Limit relay
    };

    this.targetVoltageRatio = 0;
    this.accelStepTimer = 0;
    this.arrivalLanternFloor = null;
    this.arrivalLanternDir = 0; // +1 UP (1-gong), -1 DOWN (2-gong)
    this.arrivalChimeSeq = 0;
  }

  pressCarCall(floor) {
    if (floor >= 1 && floor <= this.floors) {
      this.carCalls.add(floor);
    }
  }

  pressHallCall(floor, dir) {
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

    // Prefer continuing in current travel direction (collective selective)
    if (this.travelDir > 0) {
      const above = [...all].filter((f) => f >= currentFloor).sort((a, b) => a - b);
      if (above.length > 0) return above[0];
    } else if (this.travelDir < 0) {
      const below = [...all].filter((f) => f <= currentFloor).sort((a, b) => b - a);
      if (below.length > 0) return below[0];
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
    this.relays.ACCEL_1 = false;
    this.relays.ACCEL_2 = false;
    this.relays.ACCEL_3 = false;
    this.relays.ACCEL_4 = false;
    this.relays.HS = false;
    this.relays.SUICIDE = true;
    this.relays.LU = false;
    this.relays.LD = false;
    this.targetVoltageRatio = 0;
  }

  /**
   * Synchronize lower-panel auxiliary relays directly from physical drive, door,
   * selector, and safety-string states across all operating modes.
   */
  syncAuxiliaryRelays({ drive, door, selector, safetyStringOpen }) {
    this.relays.Y = drive.mgState === 'WYE_START';
    this.relays.DELTA = drive.mgState === 'DELTA_RUN';
    this.relays.DO = door.state === 'OPENING';
    this.relays.DC = door.state === 'CLOSING';
    this.relays.LU = this.phase === 'LEVELING' && (this.relays.UP || Boolean(selector && selector.upLevelContact));
    this.relays.LD = this.phase === 'LEVELING' && (this.relays.DOWN || Boolean(selector && selector.downLevelContact));
    this.relays.SF = !this.eStop && !safetyStringOpen;
    this.relays.DL = Boolean(door.interlockClosed);
    this.relays.OL = Math.abs(drive.armatureCurrentA) > 270;
  }

  /**
   * Step 69UA relay logic.
   */
  step(dt, { carY, carV, selector, drive, door }) {
    // Top-level safety string gate
    if (this.eStop) {
      this.setRelaysIdle(false);
      this.phase = 'IDLE';
      return;
    }

    const currentFloor = selector.currentFloor;

    // Keep MG awake if there are calls or active run
    const needMg = this.hasAnyCalls() || this.phase !== 'IDLE';

    if (this.phase === 'IDLE') {
      this.setRelaysIdle(needMg);
      const next = this.pickNextTarget(currentFloor);
      if (next !== null) {
        if (next === currentFloor && selector.isLeveled) {
          this.clearCallsAt(currentFloor);
          door.requestOpen();
          this.phase = 'STOPPED_DOOR';
          return;
        }
        this.targetFloor = next;
        this.travelDir = next > currentFloor ? 1 : -1;
        this.relays.MG = true;
        this.phase = drive.mgState === 'DELTA_RUN' ? 'CLOSE_DOOR' : 'WAIT_MG';
      }
      return;
    }

    if (this.phase === 'STOPPED_DOOR') {
      this.setRelaysIdle(needMg);
      // Pressing the current floor while doors are cycling re-opens/extends dwell without leaving a stale call
      if (
        selector.isLeveled &&
        (this.carCalls.has(currentFloor) || this.hallUpCalls.has(currentFloor) || this.hallDownCalls.has(currentFloor))
      ) {
        this.clearCallsAt(currentFloor);
        door.requestOpen();
      }
      if (door.state === 'CLOSED' && door.interlockClosed) {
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
      if (door.state !== 'CLOSED' || !door.interlockClosed) {
        door.requestClose();
        return;
      }
      this.accelStepTimer = 0;
      this.phase = 'ACCEL';
    }

    // Active run phases: ACCEL / CRUISE / DECEL / LEVELING
    if (!door.interlockClosed) {
      this.setRelaysIdle(true);
      this.phase = 'CLOSE_DOOR';
      return;
    }

    const brakeDecel = 1.05; // m/s^2 comfortable Otis UMV deceleration
    const absV = Math.abs(carV);
    const stoppingDist = (absV * absV) / (2 * brakeDecel) + 0.55;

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

    if (this.phase === 'ACCEL' || this.phase === 'CRUISE') {
      if (absDist <= stoppingDist) {
        this.phase = 'DECEL';
      } else {
        this.accelStepTimer += dt;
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

    if (this.phase === 'DECEL') {
      const desiredV = Math.min(this.ratedSpeed, Math.sqrt(Math.max(0, 2 * brakeDecel * absDist)));
      const ratio = Math.max(0.06, desiredV / this.ratedSpeed);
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

    if (this.phase === 'LEVELING') {
      this.relays.HS = false;
      this.relays.ACCEL_4 = false;
      this.relays.ACCEL_3 = false;
      this.relays.ACCEL_2 = false;
      this.relays.ACCEL_1 = true;

      const creepV = Math.min(0.22, Math.max(0.03, absDist * 1.4));
      this.targetVoltageRatio = creepV / this.ratedSpeed;

      if (absDist <= 0.008 && absV <= 0.08) {
        const arrivedFloor = this.targetFloor;
        const nextDir = arrivedFloor >= this.floors ? -1 : arrivedFloor <= 1 ? 1 : (this.travelDir || 1);
        this.arrivalLanternFloor = arrivedFloor;
        this.arrivalLanternDir = nextDir;
        this.arrivalChimeSeq += 1;
        this.setRelaysIdle(true);
        this.clearCallsAt(arrivedFloor);
        this.targetFloor = null;
        door.requestOpen();
        this.phase = 'STOPPED_DOOR';
      }
    }
  }

  getState() {
    return {
      phase: this.phase,
      targetFloor: this.targetFloor,
      travelDir: this.travelDir,
      eStop: this.eStop,
      relays: { ...this.relays },
      targetVoltageRatio: this.targetVoltageRatio,
      carCalls: [...this.carCalls].sort((a, b) => a - b),
      hallUpCalls: [...this.hallUpCalls].sort((a, b) => a - b),
      hallDownCalls: [...this.hallDownCalls].sort((a, b) => a - b),
      arrivalLanternFloor: this.arrivalLanternFloor,
      arrivalLanternDir: this.arrivalLanternDir,
      arrivalChimeSeq: this.arrivalChimeSeq,
    };
  }
}
