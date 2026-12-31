import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function readSrc(rel) {
  return fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
}

test('PR-D2 F-23: Car safety equipment (1,220 mm toe guard, exit hatch, railing, GFCI) & interior details exist', () => {
  const src = readSrc('src/scene/carLanding/carSlingAndCab.js');
  for (const tag of [
    'ToeGuard_1220mm',
    'CrossheadDataPlate',
    'EmergencyExitHatch',
    'CarTopSafetyRailing',
    'CarTopWorkLight',
    'CarTopGFCI_Outlet',
    'CabKickplates',
    'CabWallSeams',
    'CabCeilingGrid',
    'CabVentFan',
    'CabCapacityPlate',
    'CabInspectionCertFrame',
    'CabInteriorWarmLight',
  ]) {
    assert.ok(src.includes(tag), `Missing F-23 group/name tag: ${tag}`);
  }
  assert.ok(src.includes('const toeGuardH = 1.22;'), 'Toe guard height must match ASME 1,220 mm');
});

test('PR-D2 F-24: 6970A V-belt/sync link/GS housing and landing sill/flat track/3-side frame/drop keyhole exist', () => {
  const doorSrc = readSrc('src/scene/carLanding/door6970A.js');
  for (const tag of ['Operator_VBelt', 'DoorSyncLink_Left', 'Operator_CamSwitchBox', 'CarGateSwitch_GS']) {
    assert.ok(doorSrc.includes(tag), `Missing F-24 6970A tag: ${tag}`);
  }
  assert.ok(doorSrc.includes('dState.gateSwitchClosed'), 'GS housing should track gateSwitchClosed snapshot key');

  const landingSrc = readSrc('src/scene/carLanding/landingFixtures.js');
  for (const tag of ['LandingSill_Grooved_', 'LandingFlatTrack_6178A_', 'LandingFrame_3Side_', 'LandingDropKeyhole_']) {
    assert.ok(landingSrc.includes(tag), `Missing F-24 landing tag: ${tag}`);
  }
});

test('PR-D2 F-25: COP aux controls, 1F Fire Recall, 2F-10F HPI, MR overhead light, shadow toggle & PBR maps exist', () => {
  const cabSrc = readSrc('src/scene/carLanding/carSlingAndCab.js');
  for (const tag of ['COP_DoorOpenBtn', 'COP_DoorCloseBtn', 'COP_EStopBtn', 'COP_AlarmBtn', 'COP_PhoneBox', 'COP_KeySwitchGroup']) {
    assert.ok(cabSrc.includes(tag), `Missing F-25 COP tag: ${tag}`);
  }

  const landingSrc = readSrc('src/scene/carLanding/landingFixtures.js');
  assert.ok(landingSrc.includes('FireRecall_Phase1_Switch'), 'Missing 1F Fire Recall switch');
  assert.ok(landingSrc.includes('HallPositionIndicator_'), 'Missing 2F-10F HPI');

  const sceneSrc = readSrc('src/scene/verticalSliceScene.js');
  assert.ok(sceneSrc.includes('MachineRoomOverheadLight'), 'Missing machine room overhead light');
  assert.ok(sceneSrc.includes("mode === 'high'"), 'Shadow map should be gated to high quality mode');

  const matSrc = readSrc('src/scene/machineRoom/materials.js');
  assert.ok(matSrc.includes('attachIndustrialPbrMaps'), 'Missing procedural PBR bump/roughness helper');
  assert.ok(matSrc.includes('bumpMap') && matSrc.includes('roughnessMap'), 'Missing bumpMap/roughnessMap assignment');
});

test('PR-D2 Decoupling Guardrail: zero src/sim/ imports in modified PR-D2 scene files', () => {
  const files = [
    'src/scene/carLanding/carSlingAndCab.js',
    'src/scene/carLanding/door6970A.js',
    'src/scene/carLanding/landingFixtures.js',
    'src/scene/verticalSliceScene.js',
    'src/scene/machineRoom/materials.js',
  ];
  for (const f of files) {
    const src = readSrc(f);
    assert.equal(/from\s+['"][^'"]*\/sim\//.test(src), false, `${f} must not import src/sim/`);
  }
});
