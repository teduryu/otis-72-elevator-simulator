import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ElevatorSimulation } from '../src/sim/elevatorSim.js';
import { WardLeonardDrive } from '../src/sim/wardLeonard.js';
import { BUILDING_SPEC, computeBuildingElevations } from '../src/specs/index.js';

test('Ward-Leonard saturation curve matches Elevator World anchor points (0.1 A -> 10 V, 2.8 A -> 225 V)', () => {
  const wl = new WardLeonardDrive();
  assert.ok(Math.abs(wl.fieldCurrentToVoltage(0.1) - 10.0) < 0.01);
  assert.ok(Math.abs(wl.fieldCurrentToVoltage(2.8) - 225.0) < 0.01);
  // Inverse round-trip consistency
  const f = wl.voltageToFieldCurrent(225.0);
  assert.ok(Math.abs(f - 2.8) < 0.01, `Inverse 225 V -> ${f} A`);
});

test('Full 1F -> 10F -> 1F vertical slice cycle hits ~500 fpm / ~127 RPM, levels accurately, and cycles 6970A doors', () => {
  const sim = new ElevatorSimulation();
  const elev = computeBuildingElevations(BUILDING_SPEC);

  // Start at 1F with 50% load (balanced near 42.5% CWT overbalance)
  sim.setPassengerLoad(BUILDING_SPEC.ratedLoad.value * 0.425);
  sim.pressCarCall(10);

  let sawWye = false;
  let sawDelta = false;
  let maxFpm = 0;
  let maxDriveRpm = 0;
  let reached10F = false;
  let sawDoorOpenAt10F = false;

  // Simulate up to 35 seconds at 120 Hz
  for (let i = 0; i < 35 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (s.drive.mgState === 'WYE_START') sawWye = true;
    if (s.drive.mgState === 'DELTA_RUN') sawDelta = true;
    if (s.mechanics.carSpeedFpm > maxFpm) maxFpm = s.mechanics.carSpeedFpm;
    if (s.mechanics.driveRpm > maxDriveRpm) maxDriveRpm = s.mechanics.driveRpm;

    if (!reached10F && s.selector.currentFloor === 10 && s.selector.isLeveled && Math.abs(s.mechanics.carV) < 0.02) {
      reached10F = true;
      assert.ok(Math.abs(s.mechanics.carY - elev.topFloorY) < 0.015, `Level error at 10F: ${s.mechanics.carY - elev.topFloorY}`);
      assert.equal(s.controller.carCalls.includes(10), false, '10F call should clear on arrival');
      assert.ok(s.drive.suicideActive, 'Suicide circuit must engage on stop');
      assert.ok(Math.abs(s.drive.generatorVoltageV) < 1.5, `Residual voltage ${s.drive.generatorVoltageV} >= 1.5 V`);
    }
    if (reached10F && s.door.state === 'OPEN') {
      sawDoorOpenAt10F = true;
      assert.ok(s.door.openRatio > 0.99);
      assert.equal(s.door.interlockClosed, false, '6940A interlock must be open when door is open');
      break;
    }
  }

  assert.equal(sawWye, true, 'MG set must transition through WYE_START');
  assert.equal(sawDelta, true, 'MG set must reach DELTA_RUN');
  assert.ok(maxFpm >= 475 && maxFpm <= 525, `Peak speed should be ~500 fpm, got ${maxFpm.toFixed(1)} fpm`);
  assert.ok(maxDriveRpm >= 121 && maxDriveRpm <= 134, `Peak #72 RPM should be ~127 RPM, got ${maxDriveRpm.toFixed(1)} RPM`);
  assert.equal(reached10F, true, 'Car must reach and level at 10F');
  assert.equal(sawDoorOpenAt10F, true, '6970A doors must open upon arrival at 10F');

  // Now return to 1F with FULL rated load (1,588 kg) to verify regenerative braking!
  sim.setPassengerLoad(BUILDING_SPEC.ratedLoad.value);
  sim.pressCarCall(1);

  let sawRegen = false;
  let reached1F = false;
  for (let i = 0; i < 40 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (s.drive.isRegenerating) sawRegen = true;
    if (s.selector.currentFloor === 1 && s.selector.isLeveled && Math.abs(s.mechanics.carV) < 0.02 && s.controller.carCalls.length === 0) {
      reached1F = true;
      break;
    }
  }

  assert.equal(sawRegen, true, 'Full-load descent must trigger Ward-Leonard regenerative braking');
  assert.equal(reached1F, true, 'Car must return and level cleanly at 1F');
});

test('Safety Gate: car cannot move while 6940A door interlock is open or E-Stop is active', () => {
  const sim = new ElevatorSimulation();
  sim.requestDoorOpen();
  for (let i = 0; i < 2 * 120; i += 1) sim.stepFixed();
  assert.equal(sim.getSnapshot().door.interlockClosed, false);

  // Trigger E-Stop and call 5F -> car must stay stationary
  sim.setEmergencyStop(true);
  sim.pressCarCall(5);
  const startY = sim.getSnapshot().mechanics.carY;
  for (let i = 0; i < 3 * 120; i += 1) sim.stepFixed();
  assert.equal(sim.getSnapshot().mechanics.carY, startY, 'Car must not move while E-Stop is active');
});

test('Phase 5 Safety Sandbox: Type F Governor overspeed trips electrical (563 fpm) & mechanical FGC (600 fpm) and stops within ASME 20–68 in', () => {
  const sim = new ElevatorSimulation();
  sim.startOverspeedTest();

  let sawElec = false;
  let sawMech = false;
  let stopped = false;
  for (let i = 0; i < 12 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (s.safety.govElectricalTripped) sawElec = true;
    if (s.safety.govMechanicalTripped) sawMech = true;
    if (s.safety.fgcEngaged && Math.abs(s.mechanics.carV) < 0.02) {
      stopped = true;
      break;
    }
  }

  const finalSnap = sim.getSnapshot();
  assert.equal(sawElec, true, 'Type F governor must trip electrical overspeed switch at <= 563 fpm');
  assert.equal(sawMech, true, 'Type F governor must trip mechanical rope jaws at ~600 fpm');
  assert.equal(finalSnap.safety.fgcEngaged, true, 'Type B FGC must engage on rails');
  assert.equal(stopped, true, 'Type B FGC must bring overspeeding car to a complete halt');
  assert.ok(
    finalSnap.safety.fgcStopDistanceIn >= 20 && finalSnap.safety.fgcStopDistanceIn <= 68,
    `FGC stopping distance must fall within ASME 20–68 in, got ${finalSnap.safety.fgcStopDistanceIn.toFixed(1)} in`
  );
});

test('Phase 5 Safety Sandbox: Otis 2220 Oil Buffer absorbs strike within 17 in stroke and trips 3 in switch', () => {
  const sim = new ElevatorSimulation();
  sim.startBufferTest();

  let hitSwitch = false;
  let maxCompIn = 0;
  for (let i = 0; i < 12 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (s.safety.bufferSwitchTripped) hitSwitch = true;
    if (s.safety.bufferCompressionIn > maxCompIn) maxCompIn = s.safety.bufferCompressionIn;
    if (hitSwitch && Math.abs(s.mechanics.carV) < 0.02) break;
  }

  const finalSnap = sim.getSnapshot();
  assert.equal(hitSwitch, true, 'Otis 2220 buffer switch must trip at >= 3 in compression');
  assert.ok(maxCompIn >= 3.0 && maxCompIn <= 17.05, `Otis 2220 compression must stay within 17 in stroke, got ${maxCompIn.toFixed(2)} in`);
  assert.ok(Math.abs(finalSnap.mechanics.carV) < 0.05, 'Car must come to rest on Otis 2220 buffer');
  assert.ok(finalSnap.mechanics.carY >= 1.345 && finalSnap.mechanics.carY < 1.78, `Car striker must sit physically on Otis 2220 plunger (1.345..1.78 m), got ${finalSnap.mechanics.carY.toFixed(3)} m`);

  sim.resetSafety();
  const resetSnap = sim.getSnapshot();
  assert.equal(resetSnap.safety.testMode, 'NORMAL');
  assert.equal(resetSnap.safety.bufferSwitchTripped, false);
});

test('Phase 5 Safety Sandbox: Top-of-Car Inspection Mode (INS) moves at low speed only while held and stops on release', () => {
  const sim = new ElevatorSimulation();
  sim.setInspectionMode(true);
  // Spin up MG set to DELTA_RUN
  for (let i = 0; i < 6 * 120; i += 1) sim.stepFixed();

  const startY = sim.getSnapshot().mechanics.carY;
  sim.setInspectionCommand(1);
  let maxInsFpm = 0;
  for (let i = 0; i < 3 * 120; i += 1) {
    sim.stepFixed();
    const fpm = sim.getSnapshot().mechanics.carSpeedFpm;
    if (fpm > maxInsFpm) maxInsFpm = fpm;
  }
  const midY = sim.getSnapshot().mechanics.carY;
  assert.ok(midY > startY + 0.3, `INS UP must lift car, deltaY=${(midY - startY).toFixed(3)} m`);
  assert.ok(maxInsFpm > 20 && maxInsFpm < 150, `INS speed must remain below 150 fpm statutory limit, got ${maxInsFpm.toFixed(1)} fpm`);

  // Release button -> car must stop promptly
  sim.setInspectionCommand(0);
  for (let i = 0; i < 2 * 120; i += 1) sim.stepFixed();
  assert.ok(Math.abs(sim.getSnapshot().mechanics.carV) < 0.02, 'Car must stop when INS button is released');

  // INS DOWN must respect bottom normal terminal limit (L7S) and never enter pit buffer
  sim.setInspectionCommand(-1);
  for (let i = 0; i < 8 * 120; i += 1) sim.stepFixed();
  assert.ok(sim.getSnapshot().mechanics.carY >= 2.24, `INS DOWN must stop at L7S terminal limit, got ${sim.getSnapshot().mechanics.carY.toFixed(3)} m`);
});

test('Architecture Guardrail: src/sim/ has zero imports of three.js', () => {
  const simDir = path.resolve('src/sim');
  const files = fs.readdirSync(simDir).filter((f) => f.endsWith('.js'));
  assert.ok(files.length >= 7);
  for (const file of files) {
    const content = fs.readFileSync(path.join(simDir, file), 'utf8');
    assert.equal(/\bfrom\s+['"]three['"]/.test(content), false, `${file} must not import three`);
  }
});

test('Stage 1 Machine Room Authentic Ops: 2-stage #72 brake, 69UA lower-panel relays, 6850BJ advance, grid resistor heat & Type F rope clamp', () => {
  const sim = new ElevatorSimulation();
  sim.setPassengerLoad(1200);
  sim.pressCarCall(6);

  let sawPicking = false;
  let sawHolding = false;
  let sawSetting = false;
  let sawY = false;
  let sawDelta = false;
  let sawDO = false;
  let sawDLOpen = false;
  let sawAdvanceLead = false;
  let maxResistorTemp = 0;

  for (let i = 0; i < 28 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (s.mechanics.brakeStage === 'PICKING' && s.mechanics.brakeCoilCurrentA > 5.0) sawPicking = true;
    if (s.mechanics.brakeStage === 'HOLDING' && s.mechanics.brakeCoilCurrentA < 4.5) sawHolding = true;
    if (s.mechanics.brakeStage === 'SETTING') sawSetting = true;
    if (s.controller.relays.Y) sawY = true;
    if (s.controller.relays.DELTA) sawDelta = true;
    if (s.controller.relays.DO) sawDO = true;
    if (!s.controller.relays.DL) sawDLOpen = true;
    if (s.mechanics.carV > 1.0 && s.selector.advanceAngleRad > s.selector.piePlateAngleRad + 0.2) {
      sawAdvanceLead = true;
    }
    if (s.drive.gridResistorTempNorm > maxResistorTemp) maxResistorTemp = s.drive.gridResistorTempNorm;
    if (sawDO && sawSetting) break;
  }

  assert.equal(sawPicking, true, '#72 brake must enter PICKING stage with high coil current');
  assert.equal(sawHolding, true, '#72 brake must drop to HOLDING economy current once lifted');
  assert.equal(sawSetting, true, '#72 brake must transition smoothly through SETTING stage');
  assert.equal(sawY, true, '69UA lower-panel Y relay must energize during WYE_START');
  assert.equal(sawDelta, true, '69UA lower-panel DELTA relay must energize during DELTA_RUN');
  assert.equal(sawDO, true, '69UA lower-panel DO relay must energize while 6970A opens doors');
  assert.equal(sawDLOpen, true, '69UA lower-panel DL relay must open when 6940A interlock unlocks');
  assert.equal(sawAdvanceLead, true, '6850BJ Pie Plate must lead car elevation during upward travel');
  assert.ok(maxResistorTemp > 0.15, `Cast-iron grid resistors must heat under load, got ${maxResistorTemp.toFixed(3)}`);

  // E-Stop must drop SF (Safety String) relay immediately
  sim.setEmergencyStop(true);
  sim.stepFixed();
  assert.equal(sim.getSnapshot().controller.relays.SF, false, 'SF relay must drop when E-Stop is active');

  // Type F Governor jaw trip must arrest 3/8" governor rope speed while car still decelerates
  sim.resetSafety();
  sim.startOverspeedTest();
  let sawRopeClampedWhileCarMoving = false;
  for (let i = 0; i < 8 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (s.mechanics.govJawClamped && Math.abs(s.mechanics.carV) > 0.5 && Math.abs(s.mechanics.governorRopeV) < 0.2) {
      sawRopeClampedWhileCarMoving = true;
      break;
    }
  }
  assert.equal(sawRopeClampedWhileCarMoving, true, 'Type F jaws must clamp governor rope to zero while car still moves to pull FGC');
});

test('Stage 2 Hoistway/Pit/FGC Authentic Ops: Pit Stop Switch, Type B FGC wedge/sparks, 6261C rail joints, L7S/1LS limits & pad compression', () => {
  const sim = new ElevatorSimulation();

  // 1. Pit Stop Switch opens safety string & drops 69UA SF relay, blocking departure
  sim.setPitStopSwitch(true);
  sim.pressCarCall(5);
  const y0 = sim.getSnapshot().mechanics.carY;
  for (let i = 0; i < 3 * 120; i += 1) sim.stepFixed();
  const sPit = sim.getSnapshot();
  assert.equal(sPit.safety.pitStopOpen, true);
  assert.equal(sPit.safety.safetyStringOpen, true);
  assert.equal(sPit.controller.relays.SF, false);
  assert.equal(sPit.mechanics.carY, y0, 'Car must not move while Pit Stop Switch is open');

  // Restore Pit Stop Switch, add full passenger load -> rubber pads compress, 1LS -> 2LS & rail joint impulses trigger
  sim.setPitStopSwitch(false);
  sim.setPassengerLoad(1588);
  sim.pressCarCall(10);
  let sawJointImpulse = false;
  let sawCompFloat = false;
  let saw1LS = false;
  let saw2LS = false;
  for (let i = 0; i < 30 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (Math.abs(s.mechanics.railJointImpulse) > 0.25) sawJointImpulse = true;
    if (Math.abs(s.mechanics.compSheaveFloatM) > 0.005) sawCompFloat = true;
    if (s.safety.normalLimit1LS) saw1LS = true;
    if (s.safety.normalLimit2LS) saw2LS = true;
    if (saw2LS && s.selector.currentFloor === 10 && s.selector.isLeveled) break;
  }
  const sTop = sim.getSnapshot();
  assert.ok(sTop.mechanics.padCompressionM > 0.012, `Full load must compress anti-vibration pads, got ${sTop.mechanics.padCompressionM.toFixed(4)} m`);
  assert.equal(sawJointImpulse, true, '6261C spring arms must register 5.0 m ISO rail joint impulses');
  assert.equal(sawCompFloat, true, 'Pit compensating sheave must float subtly during acceleration');
  assert.equal(saw1LS, true, '1LS bottom normal terminal slowdown switch must activate near 1F');
  assert.equal(saw2LS, true, '2LS top normal terminal slowdown switch must activate near 10F');

  // 2. Type B FGC mechanical clamping drives sync shaft, wedges, and sliding sparks then extinguishes at standstill
  sim.startOverspeedTest();
  let sawSparks = false;
  let maxSyncAngle = 0;
  for (let i = 0; i < 12 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (s.safety.fgcSparkIntensity > 0.2) sawSparks = true;
    if (s.safety.fgcSyncShaftAngleRad > maxSyncAngle) maxSyncAngle = s.safety.fgcSyncShaftAngleRad;
    if (s.safety.fgcEngaged && Math.abs(s.mechanics.carV) < 0.02) break;
  }
  const sFgc = sim.getSnapshot();
  assert.equal(sawSparks, true, 'Type B FGC must emit rail-friction sparks during sliding arrest');
  assert.ok(maxSyncAngle > 3.0, `FGC sync shaft must rotate during wedge clamping, got ${maxSyncAngle.toFixed(2)} rad`);
  assert.equal(sFgc.safety.fgcClampProgress, 1, 'FGC wedges must reach full clamp');
  assert.equal(sFgc.safety.fgcSparkIntensity, 0, 'FGC sparks must extinguish once car stops');

  // 3. Lower L7S final limit trips when car descends below 1F sill during buffer test
  sim.startBufferTest();
  let sawLowerL7S = false;
  for (let i = 0; i < 10 * 120; i += 1) {
    sim.stepFixed();
    if (sim.getSnapshot().safety.lowerFinalLimitTripped) {
      sawLowerL7S = true;
      break;
    }
  }
  assert.equal(sawLowerL7S, true, 'Lower L7S final limit switch must trip when car travels past 1F terminal');
});

test('Stage 3 Doors/Interlock/Landings Authentic Ops: strict 2-stage 6940A unlock, 6970A motor/dashpot, safety edge reversal & arrival chimes', () => {
  const sim = new ElevatorSimulation();

  // 1. Strict 2-stage 6940A unlock: vane spreads -> hook lifts & interlock opens -> ONLY THEN panels slide
  sim.requestDoorOpen();
  let sawVaneBeforeHook = false;
  let sawUnlockedZeroSlide = false;
  let sawDashpot = false;
  let maxMotorAngle = 0;

  for (let i = 0; i < 4 * 120; i += 1) {
    sim.stepFixed();
    const d = sim.getSnapshot().door;
    if (d.state === 'UNLOCKING') {
      assert.equal(d.panelOffsetM, 0, 'Door panels must NEVER slide during UNLOCKING phase');
      if (d.vaneSpreadRatio > 0.3 && d.lockHookLiftRatio === 0) sawVaneBeforeHook = true;
      if (!d.interlockClosed && d.panelOffsetM === 0) sawUnlockedZeroSlide = true;
    }
    if (d.dashpotStrokeRatio > 0.2) sawDashpot = true;
    if (Math.abs(d.motorShaftAngleRad) > maxMotorAngle) maxMotorAngle = Math.abs(d.motorShaftAngleRad);
    if (d.state === 'OPEN') break;
  }

  assert.equal(sawVaneBeforeHook, true, 'Retiring cam vane must spread before 6940A hook lifts');
  assert.equal(sawUnlockedZeroSlide, true, '6940A interlock must open before panels begin sliding');
  assert.equal(sawDashpot, true, '6970A hydraulic oil-check dashpot must stroke during end-of-stroke cushioning');
  assert.ok(maxMotorAngle > 10, `6970A DC door motor pulley must rotate during open cycle, got ${maxMotorAngle.toFixed(1)} rad`);

  // 2. Safety edge reversal during CLOSING immediately reverses to OPENING
  sim.requestDoorClose();
  for (let i = 0; i < 0.8 * 120; i += 1) sim.stepFixed();
  assert.equal(sim.getSnapshot().door.state, 'CLOSING');
  const reversed = sim.triggerDoorSafetyEdge();
  assert.equal(reversed, true);
  sim.stepFixed();
  assert.equal(sim.getSnapshot().door.state, 'OPENING', 'Safety edge must immediately reverse closing door to OPENING');
  assert.equal(sim.getSnapshot().door.safetyEdgeTriggered, true);

  // 3. Arrival lantern & chime sequence fires upon arriving at 3F (UP) and clears after door closes
  sim.requestDoorClose();
  for (let i = 0; i < 5 * 120; i += 1) sim.stepFixed();
  sim.pressCarCall(3);
  let sawArrivalAt3F = false;
  for (let i = 0; i < 20 * 120; i += 1) {
    sim.stepFixed();
    const c = sim.getSnapshot().controller;
    if (c.arrivalLanternFloor === 3 && c.arrivalChimeSeq >= 1) {
      sawArrivalAt3F = true;
      assert.equal(c.arrivalLanternDir, 1, 'Arriving at 3F going UP should light UP lantern (1-gong)');
      break;
    }
  }
  assert.equal(sawArrivalAt3F, true, 'Arrival lantern & mechanical hall chime must trigger on 3F arrival');
});
