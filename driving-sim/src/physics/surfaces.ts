import type { SurfaceType } from './types';

export interface SurfaceProperties {
  /** Peak tire-road friction coefficient (mu) */
  grip: number;
  /** Rolling resistance coefficient */
  rollingResistance: number;
  /** Lateral stiffness multiplier */
  corneringStiffness: number;
  /** Micro-bumpiness amplitude (m) */
  roughness: number;
}

export const SURFACE_TABLE: Record<SurfaceType, SurfaceProperties> = {
  asphalt: {
    grip: 1.05,
    rollingResistance: 0.015,
    corneringStiffness: 1.0,
    roughness: 0.002,
  },
  wet: {
    grip: 0.62,
    rollingResistance: 0.022,
    corneringStiffness: 0.72,
    roughness: 0.004,
  },
  gravel: {
    grip: 0.54,
    rollingResistance: 0.055,
    corneringStiffness: 0.55,
    roughness: 0.028,
  },
};

export interface SpeedBump {
  x: number;
  z: number;
  halfWidth: number;
  halfLength: number;
  height: number;
}

export const SPEED_BUMPS: readonly SpeedBump[] = [
  { x: 0, z: -45, halfWidth: 7.5, halfLength: 0.75, height: 0.12 },
  { x: 0, z: -55, halfWidth: 7.5, halfLength: 0.75, height: 0.12 },
  { x: 0, z: -65, halfWidth: 7.5, halfLength: 0.75, height: 0.14 },
];

export const TRACK_BOUNDS = {
  halfSize: 130,
};

/**
 * Determines the road surface type at world coordinates (x, z).
 * - Wet patch: straightaway on the east side (x in [28..58], z in [-70..10])
 * - Gravel zone: outer/south-west skidpad (x in [-75..-25], z in [-40..40])
 * - Default: dry asphalt
 */
export function getSurfaceAt(x: number, z: number): SurfaceType {
  if (x >= 28 && x <= 58 && z >= -70 && z <= 10) {
    return 'wet';
  }
  if (x >= -75 && x <= -25 && z >= -40 && z <= 40) {
    return 'gravel';
  }
  return 'asphalt';
}

/**
 * Returns ground elevation (meters) at world coordinates (x, z),
 * including smooth sinusoidal speed bumps and subtle surface roughness.
 */
export function getGroundHeightAt(x: number, z: number): number {
  let height = 0;

  for (const bump of SPEED_BUMPS) {
    if (
      Math.abs(x - bump.x) <= bump.halfWidth &&
      Math.abs(z - bump.z) <= bump.halfLength
    ) {
      const normalized = (z - bump.z) / bump.halfLength;
      height += bump.height * Math.cos((normalized * Math.PI) / 2);
    }
  }

  const surface = getSurfaceAt(x, z);
  const roughness = SURFACE_TABLE[surface].roughness;
  if (roughness > 0.005) {
    height += roughness * Math.sin(x * 1.9) * Math.cos(z * 2.1);
  }

  return height;
}
