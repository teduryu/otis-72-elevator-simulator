import * as THREE from 'three';
import { createMachineRoomMaterials } from '../machineRoom/materials.js';
import { buildCarSlingAndCab } from './carSlingAndCab.js';
import { buildDoorOperator6970A } from './door6970A.js';
import { buildLandingFixtures } from './landingFixtures.js';

/**
 * Phase 4 High-Detail Car Assembly, 6261C Roller Guides, Type B FGC Safety,
 * Otis 6970A/6940A Harmonic Door Operator & Interlocks, and 2040/TD74 + Rotodial Fixtures.
 */
export function buildCarAndLandingAssembly({ elev, mats: sharedMats }) {
  const mats = sharedMats || createMachineRoomMaterials();
  const root = new THREE.Group();
  root.name = 'CarAndLandingAssembly';

  const car = buildCarSlingAndCab(mats, { elev });
  const doorOp = buildDoorOperator6970A(mats);
  car.root.add(doorOp.root);

  const landings = buildLandingFixtures(mats, { elev });
  root.add(car.root, landings.root);

  return {
    root,
    update(snap) {
      car.update(snap);
      doorOp.update(snap);
      landings.update(snap);
    },
  };
}
