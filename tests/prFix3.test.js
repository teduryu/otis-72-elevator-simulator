import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('PR-Fix-3 A-20: createMachineRoomMaterials wires attachIndustrialPbrMaps', () => {
  const src = read('src/scene/machineRoom/materials.js');
  assert.match(src, /export function createMachineRoomMaterials\(\)[\s\S]*attachIndustrialPbrMaps\(mats\)/);
  assert.match(src, /export function attachIndustrialPbrMaps\(mats\)[\s\S]*typeof document === 'undefined'/);
});

test('PR-Fix-3 A-21: roping2to1 aligns dynamic legs to 2*pitch double-wrap grooves', () => {
  const src = read('src/scene/hoistway/roping2to1.js');
  assert.match(src, /const gxDriveEntry = driveWorldPos\.x - \(5\.5 \* pitch\) \+ \(i \* 2\) \* pitch;/);
  assert.match(src, /const gxSecExit = driveWorldPos\.x - \(5\.5 \* pitch\) \+ \(i \* 2 \+ 1\) \* pitch \+ secAxialOffset;/);
  assert.match(src, /pB\.set\(gxDriveEntry,\s*driveWorldPos\.y,/);
  assert.match(src, /pA\.set\(gxSecExit,\s*secWorldPos\.y,/);
});

test('PR-Fix-3 A-22: 6850BJ selector tape world (X, Z) aligned across slab, sprocket ratios unified, chain animated', () => {
  const ropingSrc = read('src/scene/hoistway/roping2to1.js');
  assert.match(ropingSrc, /tapeMesh\.position\.set\(1\.41,\s*tapeBotY \+ tapeLen \/ 2,\s*-1\.18\)/);

  const selSrc = read('src/scene/machineRoom/selector6850BJ.js');
  assert.match(selSrc, /sprocket\.rotation\.z = -sel\.piePlateAngleRad \* 0\.5;/);
  assert.match(selSrc, /lowerSprocket\.rotation\.z = -sel\.piePlateAngleRad \* 0\.5;/);
  assert.match(selSrc, /chainPhase[\s\S]*chainLinks\.setMatrixAt\(i,\s*cDummy\.matrix\);[\s\S]*chainLinks\.instanceMatrix\.needsUpdate = true;/);
});

test('PR-Fix-3 A-23: main disconnect handle rotates from snap.ops.mainDisconnectOpen', () => {
  const src = read('src/scene/machineRoom/index.js');
  assert.match(src, /discHandle\.name = 'MainDisconnectHandle';/);
  assert.match(src, /discHandle\.rotation\.z = snap\.ops\?\.mainDisconnectOpen \? -0\.65 : 0\.25;/);
});

test('PR-Fix-3 A-24: VerticalSliceScene exposes setFasciaVisible and HUD wires btn-fascia-mode', () => {
  const sceneSrc = read('src/scene/verticalSliceScene.js');
  assert.match(sceneSrc, /setFasciaVisible\(visible\)[\s\S]*this\.hoistway\.setFasciaVisible\(Boolean\(visible\)\)/);

  const html = read('index.html');
  assert.match(html, /id="btn-fascia-mode"/);

  const hudSrc = read('src/ui/telemetryHud.js');
  assert.match(hudSrc, /getElementById\('btn-fascia-mode'\)[\s\S]*setFasciaVisible\(this\.fasciaVisible\)/);
});

test('PR-Fix-3 A-25: High quality mode configures full-shaft shadow camera frustum and mesh shadow flags', () => {
  const src = read('src/scene/verticalSliceScene.js');
  assert.match(src, /dir\.shadow\.camera\.far = 110;/);
  assert.match(src, /dir\.shadow\.camera\.top = 34;/);
  assert.match(src, /_applyShadowFlags\(enabled\)[\s\S]*obj\.castShadow = enabled && !isTransparent;[\s\S]*obj\.receiveShadow = enabled;/);
  assert.match(src, /setQualityMode\(mode\)[\s\S]*this\._applyShadowFlags\(enableShadows\);/);
});
