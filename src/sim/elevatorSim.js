import { WardLeonardDrive } from './wardLeonard.js';
import { Selector6850BJ } from './selector6850.js';
import { DoorOperator6970A } from './door6970.js';
import { Controller69UA } from './controller69UA.js';
import { TractionMechanics } from './mechanics.js';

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

    this.selector.update(this.mechanics.carY);
  }

  pressCarCall(floor) {
    this.controller.pressCarCall(floor);
  }

  pressHallCall(floor, dir) {
    this.controller.pressHallCall(floor, dir);
  }

  setPassengerLoad(kg) {
    this.mechanics.setPassengerLoad(kg);
  }

  setEmergencyStop(active) {
    this.controller.eStop = Boolean(active);
  }

  requestDoorOpen() {
    if (this.selector.isLeveled && Math.abs(this.mechanics.carV) < 0.05) {
      this.door.requestOpen();
    }
  }

  requestDoorClose() {
    this.door.requestClose();
  }

  /**
   * Advance exactly one fixed simulation substep (dt = 1/120 s).
   */
  stepFixed(dt = this.fixedDt) {
    this.simTime += dt;

    // 1. Update 6850BJ selector from current car Y
    this.selector.update(this.mechanics.carY);

    // 2. Evaluate 69UA relay logic
    this.controller.step(dt, {
      carY: this.mechanics.carY,
      carV: this.mechanics.carV,
      selector: this.selector,
      drive: this.drive,
      door: this.door,
    });

    // 3. Step 6970A door operator & 6940A interlock
    const allowOpen = this.selector.isLeveled && Math.abs(this.mechanics.carV) < 0.05;
    this.door.step(dt, allowOpen);

    // 4. Step MG set & Ward-Leonard UMV drive
    const dir = this.controller.relays.UP ? 1 : this.controller.relays.DOWN ? -1 : 0;
    this.drive.step(dt, {
      mgRunCmd: this.controller.relays.MG,
      direction: dir,
      targetVoltageRatio: this.controller.targetVoltageRatio,
      suicideClosed: this.controller.relays.SUICIDE,
      doorClosed: this.door.interlockClosed,
      driveOmegaRadS: this.mechanics.getDriveOmegaRadS(),
    });

    // 5. Step mechanical plant (#72 torque + brake + car/CWT dynamics)
    this.mechanics.step(dt, {
      emTorqueNm: this.drive.getElectromagneticTorque(),
      brakeEnergized: this.controller.relays.BK,
    });

    // Refresh selector post-step for consistent snapshot
    this.selector.update(this.mechanics.carY);
  }

  /**
   * Advance by arbitrary frame delta [s] using fixed-step accumulation.
   */
  update(frameDt) {
    const clamped = Math.min(0.1, Math.max(0, frameDt));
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
    };
  }
}
