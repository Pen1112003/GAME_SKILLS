import type { VehicleConfig } from './types';

export const IDLE_RPM = 850;
export const REDLINE_RPM = 7200;

/**
 * Evaluates a realistic naturally-aspirated sports-sedan torque curve.
 * Peaks around 4500-5500 RPM and tapers smoothly near redline.
 */
export function evaluateTorqueCurve(rpm: number, peakTorque: number): number {
  const clamped = Math.max(IDLE_RPM, Math.min(REDLINE_RPM, rpm));
  const norm = (clamped - IDLE_RPM) / (REDLINE_RPM - IDLE_RPM); // 0..1

  // Smooth bell-ish curve: 0.58 at idle -> 1.0 at ~0.68 -> 0.78 at redline
  let factor: number;
  if (norm < 0.68) {
    const t = norm / 0.68;
    factor = 0.58 + 0.42 * Math.sin((t * Math.PI) / 2);
  } else {
    const t = (norm - 0.68) / 0.32;
    factor = 1.0 - 0.22 * t * t;
  }

  return peakTorque * factor;
}

export function getGearRatio(gear: number, config: VehicleConfig): number {
  if (gear === -1) return config.reverseRatio;
  if (gear >= 1 && gear <= config.gearRatios.length) {
    return config.gearRatios[gear - 1];
  }
  return 0;
}

/**
 * Computes engine RPM from driven wheel angular velocity and current gear.
 */
export function computeEngineRpm(
  drivenWheelOmega: number,
  gear: number,
  throttle: number,
  config: VehicleConfig,
): number {
  const ratio = getGearRatio(gear, config);
  if (ratio === 0) {
    return IDLE_RPM + throttle * (REDLINE_RPM - IDLE_RPM) * 0.75;
  }
  const wheelRpm = (drivenWheelOmega * 60) / (2 * Math.PI);
  const coupledRpm = Math.abs(wheelRpm * ratio * config.finalDriveRatio);
  const floorRpm = IDLE_RPM + throttle * 900;
  return Math.max(floorRpm, Math.min(REDLINE_RPM, coupledRpm));
}

/**
 * Handles automatic or manual gear shifting with hysteresis to prevent gear hunting.
 */
export function updateGear(
  currentGear: number,
  rpm: number,
  forwardSpeed: number,
  throttle: number,
  brake: number,
  mode: 'auto' | 'manual',
  shiftRequest: -1 | 0 | 1,
  maxGear: number,
): number {
  if (mode === 'manual') {
    if (shiftRequest === 0) return currentGear;
    return Math.max(-1, Math.min(maxGear, currentGear + shiftRequest));
  }

  // Automatic transmission logic
  if (brake > 0.25 && forwardSpeed < 0.8 && throttle < 0.05) {
    return -1; // Engage Reverse when stopped and holding brake
  }
  if (currentGear === -1 && throttle > 0.1 && forwardSpeed > -0.5) {
    return 1; // Switch back to 1st when pressing throttle
  }
  if (currentGear === 0) {
    return throttle > 0.05 ? 1 : 0;
  }

  if (currentGear >= 1) {
    const upshiftRpm = throttle > 0.7 ? 6400 : 4200;
    const downshiftRpm = 2100;
    if (rpm > upshiftRpm && currentGear < maxGear) {
      return currentGear + 1;
    }
    if (rpm < downshiftRpm && currentGear > 1) {
      return currentGear - 1;
    }
  }

  return currentGear;
}
