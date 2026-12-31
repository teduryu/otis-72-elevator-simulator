/**
 * SI unit conversion constants and provenance-tagged specification helpers.
 * All internal simulation and 3D coordinates use SI units (meters, kilograms, seconds, radians).
 */

export const IN_TO_M = 0.0254;
export const FT_TO_M = 0.3048;
export const FPM_TO_MPS = FT_TO_M / 60;
export const MPS_TO_FPM = 60 / FT_TO_M;
export const LB_TO_KG = 0.45359237;
export const G_STD = 9.80665;

export const inToM = (inches) => inches * IN_TO_M;
export const ftToM = (feet) => feet * FT_TO_M;
export const fpmToMps = (fpm) => fpm * FPM_TO_MPS;
export const lbToKg = (lb) => lb * LB_TO_KG;

/**
 * Create a provenance-tagged engineering parameter.
 * @param {number|string|boolean|number[]} value - Value in SI units (unless unit specifies otherwise)
 * @param {string} unit - Unit string (e.g., 'm', 'kg', 'm/s', 'ohm', 'V', 'A', 'rpm', 'count')
 * @param {'verified'|'estimated'|'derived'} status - Grounding classification
 * @param {string} source - Primary document / standard / ratio estimation rationale
 * @param {string} [imperial] - Original imperial figure from archival documents
 */
export function spec(value, unit, status, source, imperial = '') {
  return Object.freeze({
    value,
    unit,
    status,
    source,
    ...(imperial ? { imperial } : {}),
  });
}
