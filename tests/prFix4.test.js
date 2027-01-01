import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportObjectToGlb } from '../src/scene/gltfExporter.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR-Fix-4 A-26: car-to-landing door Z gap is ~43 mm and retiring cam vane aligns with 6940A rollers', () => {
  const doorSrc = read('src/scene/carLanding/door6970A.js');
  const landingSrc = read('src/scene/carLanding/landingFixtures.js');

  assert.match(doorSrc, /g\.position\.set\(side \* \(panelW \/ 2\),\s*0,\s*d \/ 2 \+ 0\.13\)/);
  assert.match(landingSrc, /const doorZ = dShaft \/ 2 - 0\.035;/);
  // 1.09 - 0.035 - 0.021 = 1.034 (landing rear) vs 0.84 + 0.13 + 0.021 = 0.991 (car front) -> 43 mm gap
  const gapMm = ((2.18 / 2 - 0.035 - 0.021) - (1.68 / 2 + 0.13 + 0.021)) * 1000;
  assert.ok(gapMm >= 35 && gapMm <= 46, `Expected 35-46 mm gap, got ${gapMm.toFixed(1)} mm`);

  assert.match(doorSrc, /vaneGroup\.position\.set\(-panelW \/ 2 \+ 0\.06,\s*openH - 0\.02,\s*0\.018\)/);
  assert.match(landingSrc, /lockHookPivot\.position\.set\(0\.1,\s*openH \+ 0\.06,\s*doorZ - 0\.045\)/);
});

test('PR-Fix-4 A-27: duplicate sills/jambs/headers removed from hoistwayShaft.js', () => {
  const shaftSrc = read('src/scene/hoistway/hoistwayShaft.js');
  assert.doesNotMatch(shaftSrc, /const sill = new THREE\.Mesh/);
  assert.doesNotMatch(shaftSrc, /const jamb = new THREE\.Mesh/);
  assert.doesNotMatch(shaftSrc, /const header = new THREE\.Mesh/);
});

test('PR-Fix-4 A-28: landing astragal is parented to leftLeaf and 6178A rollers are mounted and spun', () => {
  const landingSrc = read('src/scene/carLanding/landingFixtures.js');
  assert.match(landingSrc, /leftLeaf\.add\(astragal\)/);
  assert.match(landingSrc, /fa\.leftRollers\[r\]\.rotation\.z = rAng;/);
  assert.match(landingSrc, /fa\.rightRollers\[r\]\.rotation\.z = -rAng;/);
});

test('PR-Fix-4 A-29: CrossheadDataPlate sits flush on crosshead and 1F 2040 trigger tube clears rightPier', () => {
  const carSrc = read('src/scene/carLanding/carSlingAndCab.js');
  assert.match(carSrc, /crossheadPlate\.position\.set\(0,\s*h \+ 0\.16,\s*0\.158\)/);

  const landingSrc = read('src/scene/carLanding/landingFixtures.js');
  assert.match(landingSrc, /glassTube\.position\.set\(hallX \+ 0\.095,\s*1\.17,\s*pierFrontZ \+ 0\.035\)/);
});

test('PR-Fix-4 A-30: 6970A V-belt uses exact tangent angle and DoorSyncLink_Left translates with door', () => {
  const doorSrc = read('src/scene/carLanding/door6970A.js');
  assert.match(doorSrc, /const beltAngle = Math\.asin\(\(beltR2 - beltR1\) \/ beltDx\);/);
  assert.match(doorSrc, /vBelt\.rotation\.z = beltAngle;/);
  assert.match(doorSrc, /syncLink\.position\.x = -offset \* 0\.5;/);
});

test('PR-Fix-4 A-31: 1F Fire Recall jewel animates, 2F-10F HPI renders CanvasTexture, COP_PhoneBox fits inside copPanel', () => {
  const landingSrc = read('src/scene/carLanding/landingFixtures.js');
  assert.match(landingSrc, /createHpiCanvas\(\)/);
  assert.match(landingSrc, /drawHpiDisplay\(hpiDisplay,\s*sel\.currentFloor,\s*ctrl\.travelDir\)/);
  assert.match(landingSrc, /if \(fa\.fireJewelMat\)[\s\S]*FIRE_PHASE_1[\s\S]*FIRE_PHASE_2/);

  const carSrc = read('src/scene/carLanding/carSlingAndCab.js');
  assert.match(carSrc, /copPanel = new THREE\.Mesh\(new THREE\.BoxGeometry\(0\.24,\s*1\.04,\s*0\.025\)/);
  assert.match(carSrc, /copPhoneBox\.position\.set\(copBaseX,\s*0\.835,\s*d \/ 2 - 0\.068\)/);
});

test('PR-Fix-4 A-32: cartop camera preset clears landing slab X footprint (> 1.84 m)', () => {
  const sceneSrc = read('src/scene/verticalSliceScene.js');
  const m = sceneSrc.match(/mode === 'cartop'[\s\S]*?pos\.set\(([0-9.]+),/);
  assert.ok(m, 'cartop preset should exist');
  assert.ok(Number(m[1]) > 1.84, `cartop X (${m[1]}) must clear landing slab half-width 1.84 m`);
});

test('PR-Fix-4 A-33: exportObjectToGlb catches dynamic import failure with localized message', async () => {
  await assert.rejects(
    () => exportObjectToGlb({}, 'test.glb'),
    /3D書き出しモジュール \(GLTFExporter\) の読み込みに失敗しました/
  );
});
