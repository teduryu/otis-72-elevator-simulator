import * as THREE from 'three';
import { createMachineRoomMaterials } from '../machineRoom/materials.js';
import { buildHoistwayShaft } from './hoistwayShaft.js';
import { buildGuideRails } from './guideRails.js';
import { buildPitEquipment } from './pitEquipment.js';
import { buildCounterweight } from './counterweight.js';
import { buildRoping2to1 } from './roping2to1.js';

/**
 * Phase 3 High-Detail Hoistway, Pit, ISO Guide Rails, Counterweight & 2:1 Double-Wrap Roping Assembly.
 */
export function buildHoistwayAssembly({ elev, mats: sharedMats, driveWorldPos, driveRadius, secWorldPos, secRadius }) {
  const mats = sharedMats || createMachineRoomMaterials();
  const root = new THREE.Group();
  root.name = 'HoistwayAndPitAssembly';

  const shaft = buildHoistwayShaft(mats, { elev });
  const rails = buildGuideRails(mats, { elev });
  const pit = buildPitEquipment(mats, { elev });
  const cwt = buildCounterweight(mats, { elev });
  const roping = buildRoping2to1(mats, {
    elev,
    driveWorldPos,
    driveRadius,
    secWorldPos,
    secRadius,
    compSheavePos: pit.compSheavePos,
    compRadius: pit.compRadius,
  });

  root.add(shaft.root, rails.root, pit.root, cwt.root, roping.root);

  return {
    root,
    setShaftMode(mode) {
      shaft.setShaftMode(mode);
    },
    setFasciaVisible(visible) {
      shaft.setFasciaVisible(visible);
    },
    update(snap) {
      rails.update(snap);
      pit.update(snap);
      cwt.update(snap);
      roping.update(snap, {
        cwtSheaveLocalY: cwt.sheaveLocalY,
        cwtSheaveRadius: cwt.sheaveRadius,
        cwtBottomLocalY: cwt.bottomLocalY,
      });
    },
  };
}
