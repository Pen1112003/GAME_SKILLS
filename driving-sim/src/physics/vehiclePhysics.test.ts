import { describe, expect, it } from 'vitest';
import { evaluateTorqueCurve, IDLE_RPM, REDLINE_RPM } from './drivetrain';
import { getGroundHeightAt, getSurfaceAt, SURFACE_TABLE } from './surfaces';
import type { VehicleInput } from './types';
import { createInitialVehicleState, DEFAULT_VEHICLE_CONFIG, stepVehiclePhysics } from './vehiclePhysics';

function makeInput(overrides: Partial<VehicleInput> = {}): VehicleInput {
  return {
    steer: 0,
    throttle: 0,
    brake: 0,
    handbrake: false,
    shiftRequest: 0,
    transmissionMode: 'auto',
    absEnabled: true,
    tcsEnabled: true,
    ...overrides,
  };
}

describe('Drivetrain & Surface Physics', () => {
  it('evaluates realistic torque curve peaking in mid-range', () => {
    const idleT = evaluateTorqueCurve(IDLE_RPM, 360);
    const midT = evaluateTorqueCurve(5168, 360);
    const redlineT = evaluateTorqueCurve(REDLINE_RPM, 360);

    expect(midT).toBeGreaterThan(idleT);
    expect(midT).toBeGreaterThan(redlineT);
    expect(midT).toBeCloseTo(360, 0);
  });

  it('distinguishes asphalt, wet, and gravel surfaces and speed bumps', () => {
    expect(getSurfaceAt(0, 0)).toBe('asphalt');
    expect(getSurfaceAt(40, -30)).toBe('wet');
    expect(getSurfaceAt(-50, 0)).toBe('gravel');

    expect(SURFACE_TABLE.asphalt.grip).toBeGreaterThan(SURFACE_TABLE.wet.grip);
    expect(SURFACE_TABLE.wet.grip).toBeGreaterThan(SURFACE_TABLE.gravel.grip);

    // Speed bump at (0, -45) should elevate ground height above 0
    expect(getGroundHeightAt(0, -45)).toBeGreaterThan(0.1);
  });
});

describe('Vehicle Dynamics (Fixed Timestep)', () => {
  it('accelerates forward and shifts gears automatically under full throttle', () => {
    let state = createInitialVehicleState(DEFAULT_VEHICLE_CONFIG);
    const dt = 1 / 60;

    for (let i = 0; i < 300; i++) {
      state = stepVehiclePhysics(state, makeInput({ throttle: 1 }), dt);
    }

    const speed = Math.hypot(state.vx, state.vz);
    expect(speed).toBeGreaterThan(15); // > 54 km/h after 5s
    expect(state.gear).toBeGreaterThanOrEqual(2);
    expect(state.pitch).toBeLessThan(0); // Squatting nose-up/negative pitch or weight shifted rear
    expect(state.wheels[2].normalLoad).toBeGreaterThan(state.wheels[0].normalLoad);
  });

  it('transfers weight to front wheels under braking', () => {
    let state = createInitialVehicleState(DEFAULT_VEHICLE_CONFIG);
    const dt = 1 / 60;

    for (let i = 0; i < 120; i++) {
      state = stepVehiclePhysics(state, makeInput({ throttle: 1 }), dt);
    }
    for (let i = 0; i < 15; i++) {
      state = stepVehiclePhysics(state, makeInput({ brake: 1 }), dt);
    }

    expect(state.longAccel).toBeLessThan(-2);
    expect(state.wheels[0].normalLoad).toBeGreaterThan(state.wheels[2].normalLoad);
  });

  it('compresses suspension and produces bump intensity over speed bumps', () => {
    let state = createInitialVehicleState(DEFAULT_VEHICLE_CONFIG);
    state.z = -43.5;
    state.vz = -10; // Driving at 10 m/s toward bump at z = -45
    const dt = 1 / 60;

    let maxBump = 0;
    for (let i = 0; i < 30; i++) {
      state = stepVehiclePhysics(state, makeInput({ throttle: 0.4 }), dt);
      maxBump = Math.max(maxBump, state.bumpIntensity);
    }

    expect(maxBump).toBeGreaterThan(0.2);
  });

  it('steers and generates lateral acceleration when cornering', () => {
    let state = createInitialVehicleState(DEFAULT_VEHICLE_CONFIG);
    const dt = 1 / 60;

    for (let i = 0; i < 90; i++) {
      state = stepVehiclePhysics(state, makeInput({ throttle: 0.8 }), dt);
    }
    for (let i = 0; i < 45; i++) {
      state = stepVehiclePhysics(state, makeInput({ throttle: 0.5, steer: 0.8 }), dt);
    }

    expect(Math.abs(state.yaw)).toBeGreaterThan(0.15);
    expect(Math.abs(state.latAccel)).toBeGreaterThan(1.5);
  });
});
