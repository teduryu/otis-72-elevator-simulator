import { BUILDING_SPEC, computeBuildingElevations } from '../specs/index.js';

/**
 * Pure, unit-testable Spatial Audio & Zone-based Mixing helpers for PR-B1 (F-10).
 * Strictly decoupled from src/sim/ and Three.js — derives all zone boundaries and
 * sound source world coordinates from BUILDING_SPEC / computeBuildingElevations (SSOT).
 */

export const ACOUSTIC_ZONES = Object.freeze({
  MACHINE_ROOM: 'MACHINE_ROOM',
  CAB_INTERIOR: 'CAB_INTERIOR',
  TOP_OF_CAR: 'TOP_OF_CAR',
  HOISTWAY: 'HOISTWAY',
  PIT: 'PIT',
  LOBBY_1F: 'LOBBY_1F',
});

/**
 * Build world-space sound source positions [m] from SSOT elevations and current carY.
 */
export function getAcousticSourcePositions(carY = 0, { spec = BUILDING_SPEC, chimeFloor = 1 } = {}) {
  const elev = computeBuildingElevations(spec);
  const mrY = elev.machineRoomFloorY;
  const halfD = spec.hoistwayDepthZ.value * 0.5;
  const clampedFloorIdx = Math.max(
    0,
    Math.min(elev.floorElevations.length - 1, (Math.round(chimeFloor) || 1) - 1)
  );
  const chimeY = elev.floorElevations[clampedFloorIdx] + 2.35;

  return {
    mgSet: { x: -1.15, y: mrY + 0.9, z: -0.35, zone: ACOUSTIC_ZONES.MACHINE_ROOM },
    hoistMachine: { x: 0.0, y: mrY + 0.95, z: -0.15, zone: ACOUSTIC_ZONES.MACHINE_ROOM },
    brake: { x: 0.25, y: mrY + 0.95, z: -0.15, zone: ACOUSTIC_ZONES.MACHINE_ROOM },
    relays69UA: { x: 1.55, y: mrY + 1.2, z: -0.12, zone: ACOUSTIC_ZONES.MACHINE_ROOM },
    selector6850: { x: 1.05, y: mrY + 1.05, z: 0.65, zone: ACOUSTIC_ZONES.MACHINE_ROOM },

    windRush: { x: 0.0, y: carY + 1.35, z: 0.0, zone: ACOUSTIC_ZONES.HOISTWAY },
    railJoints: { x: 0.0, y: carY + 0.35, z: 0.0, zone: ACOUSTIC_ZONES.HOISTWAY },
    doorOperator: { x: 0.0, y: carY + 2.35, z: halfD - 0.15, zone: ACOUSTIC_ZONES.TOP_OF_CAR },
    nudgingBuzzer: { x: 0.35, y: carY + 1.65, z: halfD - 0.25, zone: ACOUSTIC_ZONES.CAB_INTERIOR },

    arrivalGong: { x: 0.0, y: chimeY, z: halfD + 0.35, zone: ACOUSTIC_ZONES.LOBBY_1F },
  };
}

/**
 * Classify a 3D listener position into an elevator acoustic zone using SSOT elevations.
 * Accepts `{ position: {x, y, z}, cameraMode? }`, `{ x, y, z }`, or null/undefined.
 */
export function classifyAcousticZone(listener, carY = 0, spec = BUILDING_SPEC) {
  if (!listener) return ACOUSTIC_ZONES.MACHINE_ROOM;
  const pos = listener.position || listener;
  const x = Number.isFinite(pos.x) ? pos.x : 0;
  const y = Number.isFinite(pos.y) ? pos.y : 0;
  const z = Number.isFinite(pos.z) ? pos.z : 0;

  const elev = computeBuildingElevations(spec);
  const halfW = spec.hoistwayWidthX.value * 0.5;
  const halfD = spec.hoistwayDepthZ.value * 0.5;
  const mrFloor = elev.machineRoomFloorY;
  const mrSlabBottom = mrFloor - spec.machineRoomFloorThickness.value;
  const lobbyFloor = elev.bottomFloorY;
  const floorHeight = spec.floorHeight.value;

  // 1. Machine room (above the reinforced concrete slab)
  if (y >= mrSlabBottom) {
    return ACOUSTIC_ZONES.MACHINE_ROOM;
  }

  // 2. Pit (below 1F landing sill elevation)
  if (y < lobbyFloor) {
    return ACOUSTIC_ZONES.PIT;
  }

  // 3. Explicit 1F lobby region (outside shaft front wall +Z near bottom floor)
  if (z > halfD + 0.15 && y >= lobbyFloor && y <= lobbyFloor + floorHeight) {
    return ACOUSTIC_ZONES.LOBBY_1F;
  }

  // 4. Inside cab or directly above cab roof (top of car)
  const inHorizShaft = Math.abs(x) <= halfW + 0.75 && Math.abs(z) <= halfD + 1.35;
  if (inHorizShaft && y >= carY - 0.1 && y < carY + 2.55) {
    return ACOUSTIC_ZONES.CAB_INTERIOR;
  }
  if (inHorizShaft && y >= carY + 2.55 && y <= carY + 4.35) {
    return ACOUSTIC_ZONES.TOP_OF_CAR;
  }

  // 5. Fallback for shaft follow / cutaway / exterior inspection
  return ACOUSTIC_ZONES.HOISTWAY;
}

/**
 * Compute per-source occlusion lowpass cutoff (Hz) between sourceZone and listenerZone.
 * Concrete slab (MR <-> non-MR) provides the strongest high-frequency attenuation.
 */
export function computeOcclusionCutoffHz(sourceZone, listenerZone) {
  if (sourceZone === listenerZone) return 14000;

  const isMrSrc = sourceZone === ACOUSTIC_ZONES.MACHINE_ROOM;
  const isMrLst = listenerZone === ACOUSTIC_ZONES.MACHINE_ROOM;

  // Heavy concrete machine-room slab between MR and shaft/cab/lobby/pit
  if (isMrSrc !== isMrLst) {
    if (listenerZone === ACOUSTIC_ZONES.LOBBY_1F || sourceZone === ACOUSTIC_ZONES.LOBBY_1F) {
      return 420;
    }
    if (listenerZone === ACOUSTIC_ZONES.CAB_INTERIOR || sourceZone === ACOUSTIC_ZONES.CAB_INTERIOR) {
      return 520;
    }
    return 780;
  }

  // Cab enclosure attenuates hoistway wind/rail noise slightly, keeps door & chime audible
  if (listenerZone === ACOUSTIC_ZONES.CAB_INTERIOR) {
    if (sourceZone === ACOUSTIC_ZONES.HOISTWAY) return 1900;
    if (sourceZone === ACOUSTIC_ZONES.TOP_OF_CAR) return 2600;
    if (sourceZone === ACOUSTIC_ZONES.LOBBY_1F) return 3800;
  }

  // Lobby door/wall attenuates hoistway sources
  if (listenerZone === ACOUSTIC_ZONES.LOBBY_1F) {
    if (sourceZone === ACOUSTIC_ZONES.HOISTWAY) return 1300;
    if (sourceZone === ACOUSTIC_ZONES.TOP_OF_CAR) return 1800;
    if (sourceZone === ACOUSTIC_ZONES.CAB_INTERIOR) return 2400;
  }

  return 4500;
}

/**
 * Compute distance attenuation gain, wall-occlusion lowpass cutoff Hz, and stereo pan [-1..1]
 * for a single 3D sound source relative to the active camera listener.
 */
export function computeSourceMix(sourcePos, listener, listenerZone, opts = {}) {
  const refDistance = opts.refDistance ?? 2.2;
  const rolloff = opts.rolloff ?? 0.55;
  const minGain = opts.minGain ?? 0.04;
  const maxGain = opts.maxGain ?? 1.0;

  const pos = (listener && listener.position) || listener || { x: 0, y: 0, z: 0 };
  const fwd = (listener && listener.forward) || { x: 0, y: 0, z: -1 };

  const sx = Number.isFinite(sourcePos?.x) ? sourcePos.x : 0;
  const sy = Number.isFinite(sourcePos?.y) ? sourcePos.y : 0;
  const sz = Number.isFinite(sourcePos?.z) ? sourcePos.z : 0;
  const lx = Number.isFinite(pos?.x) ? pos.x : 0;
  const ly = Number.isFinite(pos?.y) ? pos.y : 0;
  const lz = Number.isFinite(pos?.z) ? pos.z : 0;
  const dx = sx - lx;
  const dy = sy - ly;
  const dz = sz - lz;
  const distance = Math.hypot(dx, dy, dz);

  // Smooth inverse-distance attenuation clamped to [minGain, maxGain]
  const rawGain = 1 / (1 + rolloff * Math.max(0, distance - refDistance) / Math.max(0.5, refDistance));
  let zoneGain = 1.0;
  if (sourcePos.zone !== listenerZone) {
    const isMrMismatch =
      (sourcePos.zone === ACOUSTIC_ZONES.MACHINE_ROOM) !==
      (listenerZone === ACOUSTIC_ZONES.MACHINE_ROOM);
    zoneGain = isMrMismatch ? 0.28 : 0.72;
  }
  const gain = Math.max(minGain, Math.min(maxGain, rawGain * zoneGain));
  const cutoffHz = computeOcclusionCutoffHz(sourcePos.zone, listenerZone);

  // Stereo pan via listener right vector: cross(forward, up(0,1,0)) = (-fwd.z, 0, fwd.x)
  const fx = Number.isFinite(fwd.x) ? fwd.x : 0;
  const fz = Number.isFinite(fwd.z) ? fwd.z : -1;
  const fLen = Math.hypot(fx, fz) || 1;
  const rightX = -fz / fLen;
  const rightZ = fx / fLen;
  const hDist = Math.hypot(dx, dz) || 1;
  const pan = Math.max(-1, Math.min(1, (dx * rightX + dz * rightZ) / Math.max(1.2, hDist)));

  return {
    distance,
    gain,
    cutoffHz,
    pan,
  };
}

/**
 * Compute zone classification and spatial mix parameters for all simulator audio sources.
 */
export function computeAllSourceMixes(listener, carY = 0, opts = {}) {
  const spec = opts.spec || BUILDING_SPEC;
  const zone = classifyAcousticZone(listener, carY, spec);
  const positions = getAcousticSourcePositions(carY, {
    spec,
    chimeFloor: opts.chimeFloor ?? 1,
  });

  const sources = {};
  for (const [key, srcPos] of Object.entries(positions)) {
    sources[key] = computeSourceMix(srcPos, listener, zone, {
      refDistance: key === 'mgSet' || key === 'hoistMachine' ? 2.8 : 2.0,
      rolloff: key === 'windRush' || key === 'railJoints' ? 0.45 : 0.6,
      minGain: key === 'arrivalGong' ? 0.08 : 0.04,
    });
  }

  return { zone, sources };
}
