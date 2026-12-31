import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BUILDING_SPEC,
  MACHINE_72_SPEC,
  POWER_CONTROL_SPEC,
  computeBuildingElevations,
} from '../src/specs/index.js';
import { ElevatorSimulation } from '../src/sim/elevatorSim.js';
import { WardLeonardDrive } from '../src/sim/wardLeonard.js';

test('PR-C1 F-13: 1F door-open load 0->1,588 kg causes rope elastic sink & Micro-Drive LU re-leveling within <= 3 mm', () => {
  const sim = new ElevatorSimulation();
  const elev = computeBuildingElevations(BUILDING_SPEC);

  // Open doors at 1F with empty car
  sim.setPassengerLoad(0);
  sim.requestDoorOpen();
  for (let i = 0; i < 4 * 120; i += 1) sim.stepFixed();
  assert.equal(sim.getSnapshot().door.state, 'OPEN');

  // Verify elastic rope stretch is longest at 1F vs 10F for full load
  const stretch1F = sim.mechanics.computeElasticDeflection(elev.bottomFloorY, BUILDING_SPEC.ratedLoad.value);
  const stretch10F = sim.mechanics.computeElasticDeflection(elev.topFloorY, BUILDING_SPEC.ratedLoad.value);
  assert.ok(stretch1F.ropeStretchM > stretch10F.ropeStretchM * 5, 'Suspended rope stretch must be much larger at 1F than 10F');
  assert.ok(stretch1F.totalDeflectionM >= 0.012, `Expected >= 12 mm total elastic sink at 1F, got ${(stretch1F.totalDeflectionM * 1000).toFixed(2)} mm`);

  // Add full rated load (1,588 kg) while doors are open at 1F -> car sinks below deadband, LU re-leveling activates
  sim.setPassengerLoad(BUILDING_SPEC.ratedLoad.value);
  let maxSinkMm = 0;
  let sawRelevelActive = false;
  let sawOpenDuringRelevel = false;
  let sawLU = false;
  for (let i = 0; i < 8 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    const errMm = s.selector.levelErrorM * 1000;
    if (errMm > maxSinkMm) maxSinkMm = errMm;
    if (s.controller.relevelingActive) {
      sawRelevelActive = true;
      if (s.door.state === 'OPEN') sawOpenDuringRelevel = true;
    }
    if (s.controller.relays.LU) sawLU = true;
  }

  const finalSnap = sim.getSnapshot();
  assert.ok(maxSinkMm >= MACHINE_72_SPEC.relevelDeadband.value * 1000, `Load must induce sink >= 6 mm deadband, got ${maxSinkMm.toFixed(2)} mm`);
  assert.equal(sawRelevelActive, true, 'Micro-Drive automatic re-leveling must engage even with doors open');
  assert.equal(sawOpenDuringRelevel, true, 'Doors must remain open during active Micro-Drive re-leveling');
  assert.equal(sawLU, true, 'LU up-leveling relay must energize to lift loaded car back to 1F sill');
  assert.ok(
    Math.abs(finalSnap.selector.levelErrorM) <= MACHINE_72_SPEC.relevelTargetTolerance.value + 0.001,
    `Re-leveling must converge within <= 3 mm (with small brake-set tolerance), got ${(finalSnap.selector.levelErrorM * 1000).toFixed(2)} mm`
  );
});

test('PR-C1 F-14: Parallel series shunt division, copper winding thermal drift (+0.393%/C), and acceleration speed hump', () => {
  const wl = new WardLeonardDrive();
  const mg = POWER_CONTROL_SPEC.mgSet;

  // 1. Verify parallel series shunt current division (0.009 || 0.027 -> 75% / 25%)
  const expectedRSeriesEff =
    (mg.genSeriesFieldResistance.value * mg.genSeriesShuntResistance.value) /
    (mg.genSeriesFieldResistance.value + mg.genSeriesShuntResistance.value);
  assert.ok(Math.abs(wl.rGenSeriesEff75 - expectedRSeriesEff) < 1e-6);
  assert.ok(Math.abs(wl.seriesFieldCurrentFraction - 0.75) < 1e-6);
  assert.ok(Math.abs(wl.seriesShuntCurrentFraction - 0.25) < 1e-6);

  // 2. Verify copper thermal drift (+0.393%/C) increases both loop & shunt field resistance from cold to hot
  const rCold = wl.getEffectiveLoopResistance(25);
  const rRef = wl.getEffectiveLoopResistance(75);
  const rHot = wl.getEffectiveLoopResistance(115);
  assert.ok(rCold < rRef && rRef < rHot, `Expected R(25C) < R(75C) < R(115C), got ${rCold.toFixed(4)}, ${rRef.toFixed(4)}, ${rHot.toFixed(4)}`);
  const expectedRatio = 1 + 0.00393 * (115 - 75);
  assert.ok(Math.abs(rHot / rRef - expectedRatio) < 1e-6, 'Thermal drift must follow +0.393%/C exactly');

  // 3. Run under sustained load -> winding temperature rises, shunt/series current division holds, speed hump appears
  wl.mgState = 'DELTA_RUN';
  wl.mgRpm = 1800;
  const startTempC = wl.windingTempC;
  let maxSpeedHumpV = 0;
  let sawDividedCurrent = false;
  for (let i = 0; i < 10 * 120; i += 1) {
    wl.step(1 / 120, {
      mgRunCmd: true,
      direction: 1,
      targetVoltageRatio: 1.0,
      suicideClosed: false,
      doorClosed: true,
      driveOmegaRadS: 2.0,
    });
    const st = wl.getState();
    if (Math.abs(st.speedHumpV) > maxSpeedHumpV) maxSpeedHumpV = Math.abs(st.speedHumpV);
    if (Math.abs(st.armatureCurrentA) > 20) {
      assert.ok(
        Math.abs(st.seriesFieldCurrentA + st.seriesShuntCurrentA - st.armatureCurrentA) < 1e-6,
        'Series field + shunt currents must sum to total armature current'
      );
      sawDividedCurrent = true;
    }
  }
  assert.equal(sawDividedCurrent, true);
  assert.ok(wl.windingTempC > startTempC + 1.0, `Winding temp must rise under I^2*R load, delta=${(wl.windingTempC - startTempC).toFixed(2)} C`);
  assert.ok(maxSpeedHumpV > 1.0, `Acceleration magnetic saturation speed hump must appear, got ${maxSpeedHumpV.toFixed(2)} V`);
});

test('PR-C1 F-15: 2nd-order S-curve field damping & suicide-open residual positive feedback', () => {
  // 1. Normal operation: 2nd-order S-curve response (zero initial step discontinuity in fieldCurrent)
  const wl = new WardLeonardDrive();
  wl.mgState = 'DELTA_RUN';
  wl.mgRpm = 1800;
  wl.step(1 / 120, {
    mgRunCmd: true,
    direction: 1,
    targetVoltageRatio: 1.0,
    suicideClosed: false,
    doorClosed: true,
    driveOmegaRadS: 0,
  });
  assert.ok(wl.shuntFieldA < 0.05, '2nd-order damped field must start smoothly without step shock');
  assert.ok(wl.shuntFieldRate > 0, 'shuntFieldRate must build smoothly on step input');

  // 2. Suicide circuit intact: normal stop keeps residual voltage < 1.5 V and zero buildup
  wl.step(1 / 120, {
    mgRunCmd: true,
    direction: 0,
    targetVoltageRatio: 0,
    suicideClosed: true,
    suicideCircuitOpen: false,
    doorClosed: true,
    driveOmegaRadS: 0,
  });
  assert.equal(wl.suicideFaultBuildUpActive, false);
  assert.ok(Math.abs(wl.generatorVoltageV) < POWER_CONTROL_SPEC.mgSet.suicideResidualVoltageMax.value);

  // 3. Suicide circuit OPEN fault: residual flux + series positive feedback builds circulating current
  const wlFault = new WardLeonardDrive();
  wlFault.mgState = 'DELTA_RUN';
  wlFault.mgRpm = 1800;
  let peakFaultCurrentA = 0;
  for (let i = 0; i < 6 * 120; i += 1) {
    wlFault.step(1 / 120, {
      mgRunCmd: true,
      direction: 0,
      targetVoltageRatio: 0,
      suicideClosed: true,
      suicideCircuitOpen: true,
      doorClosed: true,
      driveOmegaRadS: 0,
    });
    const st = wlFault.getState();
    if (Math.abs(st.armatureCurrentA) > peakFaultCurrentA) peakFaultCurrentA = Math.abs(st.armatureCurrentA);
  }
  assert.equal(wlFault.suicideFaultBuildUpActive, true, 'Suicide-open fault must activate self-excitation buildup');
  assert.ok(peakFaultCurrentA > 15, `Circulating armature current must build up via positive feedback, got ${peakFaultCurrentA.toFixed(1)} A`);
});

test('PR-C1 F-16: Brake Switch (BS) interlock clamps excitation before brake clears & MG Y-Delta Kloss torque/inrush', () => {
  // 1. MG Kloss torque & Y-Delta starting (33.3% torque in Y vs Delta)
  const wl = new WardLeonardDrive();
  const yStart = wl.computeMgKloss(0, 'WYE_START');
  const dStart = wl.computeMgKloss(0, 'DELTA_RUN');
  assert.ok(Math.abs(yStart.torqueNm / dStart.torqueNm - 1 / 3) < 1e-6, 'Y-start torque must be exactly 1/3 (33.3%) of Delta torque');
  assert.ok(yStart.currentA < dStart.currentA * 0.45, 'Y-start inrush current must be substantially lower than Delta locked-rotor inrush');
  assert.ok(yStart.currentA > wl.mgRatedCurrentA, 'Y-start inrush must still exceed rated full-load current');

  // Verify breakdown peak near critical slip (s = 0.14)
  const rpmCrit = wl.syncRpm * (1 - wl.mgKlossCriticalSlip);
  const peak = wl.computeMgKloss(rpmCrit, 'DELTA_RUN');
  assert.ok(peak.torqueNm > dStart.torqueNm, 'Kloss curve must peak at critical slip above locked-rotor torque');

  // 2. BS excitation interlock holds voltage <= 15% until brakeFullyOpenSwitch closes
  const sim = new ElevatorSimulation();
  sim.pressCarCall(6);
  let sawBsClamp = false;
  let sawBsReleased = false;
  for (let i = 0; i < 6 * 120; i += 1) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (s.controller.relays.BK && !s.mechanics.brakeFullyOpenSwitch) {
      assert.ok(
        s.controller.targetVoltageRatio <= POWER_CONTROL_SPEC.mgSet.initialStartExcitationMaxRatio.value + 1e-6,
        `BS interlock must clamp excitation <= 15% while brake is opening, got ${s.controller.targetVoltageRatio}`
      );
      sawBsClamp = true;
    }
    if (s.controller.relays.BK && s.mechanics.brakeFullyOpenSwitch && s.controller.targetVoltageRatio > 0.25) {
      sawBsReleased = true;
      break;
    }
  }
  assert.equal(sawBsClamp, true, 'BS interlock must activate during brake pick before shoes clear');
  assert.equal(sawBsReleased, true, 'Excitation must ramp above 15% once BS confirms brake fully open');
});

test('PR-C1 F-16: 6850BJ discrete cam-step slowdown & soft-stop level accurately across multiple floors', () => {
  const sim = new ElevatorSimulation();
  const elev = computeBuildingElevations(BUILDING_SPEC);
  sim.setPassengerLoad(BUILDING_SPEC.ratedLoad.value * 0.425);

  const targets = [2, 5, 10, 7, 1];
  let sawSoftStop = false;
  const seenCamSteps = new Set();

  for (const target of targets) {
    sim.pressCarCall(target);
    let arrived = false;
    for (let i = 0; i < 30 * 120; i += 1) {
      sim.stepFixed();
      const s = sim.getSnapshot();
      seenCamSteps.add(s.selector.slowdownCamStep);
      if (s.controller.softStopActive) sawSoftStop = true;
      if (s.selector.currentFloor === target && s.selector.isLeveled && Math.abs(s.mechanics.carV) < 0.02 && s.controller.carCalls.length === 0) {
        arrived = true;
        const expectedY = elev.floorElevations[target - 1];
        assert.ok(Math.abs(s.mechanics.carY - expectedY) <= 0.012, `Floor ${target} leveling error ${(s.mechanics.carY - expectedY).toFixed(4)} m`);
        break;
      }
    }
    assert.equal(arrived, true, `Car must arrive and level accurately at ${target}F`);
  }

  assert.equal(sawSoftStop, true, 'Soft-stop resistance step must engage prior to landing');
  assert.ok(seenCamSteps.size >= 4, `6850BJ discrete cam slowdown must visit multiple stages, saw ${[...seenCamSteps].join(',')}`);
});
