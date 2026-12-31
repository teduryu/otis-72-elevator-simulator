import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const MR_DIR = path.resolve(process.cwd(), 'src/scene/machineRoom');
const EXPECTED_MODULES = [
  'materials.js',
  'otis72Machine.js',
  'mgSet.js',
  'controller69UA.js',
  'selector6850BJ.js',
  'governorTypeF.js',
  'index.js',
];

test('Phase 2 Machine Room: all 7 modular 3D builders exist and stay decoupled from src/sim/', () => {
  for (const file of EXPECTED_MODULES) {
    const fullPath = path.join(MR_DIR, file);
    assert.ok(fs.existsSync(fullPath), `Missing Phase 2 module: ${file}`);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.ok(
      !/from\s+['"][^'"]*\/sim\//.test(content),
      `Architecture violation: src/scene/machineRoom/${file} must not import src/sim/ directly (consume snapshots only)`
    );
  }
});

test('Phase 2 Machine Room: Otis #72 Machine builder references SPL 06-6912E SSOT parameters', () => {
  const content = fs.readFileSync(path.join(MR_DIR, 'otis72Machine.js'), 'utf8');
  for (const token of [
    'driveSheaveDiameter',
    'driveSheaveGrooves',
    'groovePitch',
    'secondarySheaveDiameter',
    'secondarySheaveAxialOffset',
    'mainBrakeSpringOD',
    'lowerBrakeSpringOD',
    'magnetLeatherWasherOD',
    'brushWidth',
  ]) {
    assert.ok(content.includes(token), `otis72Machine.js should derive geometry from MACHINE_72_SPEC.${token}`);
  }
});
