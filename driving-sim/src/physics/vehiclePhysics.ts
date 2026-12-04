import { computeEngineRpm, evaluateTorqueCurve, getGearRatio, IDLE_RPM, updateGear } from './drivetrain';
import { getGroundHeightAt, getSurfaceAt, SURFACE_TABLE, TRACK_BOUNDS } from './surfaces';
import type { VehicleConfig, VehicleInput, VehicleState, WheelState } from './types';

export const GRAVITY = 9.81;

export const DEFAULT_VEHICLE_CONFIG: VehicleConfig = {
  mass: 1380,
  wheelbase: 2.72,
  trackWidth: 1.56,
  cgHeight: 0.48,
  frontWeightRatio: 0.52,
  wheelRadius: 0.34,
  suspensionRestLength: 0.24,
  springStiffness: 34000,
  damperDamping: 4200,
  maxSteerAngle: 0.58, // ~33 deg
  dragArea: 0.66, // Cd * A
  peakTorque: 360,
  maxBrakeTorque: 2600,
  finalDriveRatio: 3.73,
  gearRatios: [3.6, 2.19, 1.41, 1.0, 0.83, 0.68],
  reverseRatio: -3.2,
};

function makeWheel(
  id: WheelState['id'],
  localX: number,
  localZ: number,
  config: VehicleConfig,
): WheelState {
  const isFront = localZ < 0;
  const staticLoad =
    (config.mass * GRAVITY * (isFront ? config.frontWeightRatio : 1 - config.frontWeightRatio)) / 2;
  return {
    id,
    localX,
    localZ,
    compression: config.suspensionRestLength * 0.45,
    prevCompression: config.suspensionRestLength * 0.45,
    normalLoad: staticLoad,
    angularVelocity: 0,
    spinAngle: 0,
    steerAngle: 0,
    lateralSlip: 0,
    longitudinalSlip: 0,
    surface: 'asphalt',
    groundHeight: 0,
    grounded: true,
  };
}

export function createInitialVehicleState(config: VehicleConfig = DEFAULT_VEHICLE_CONFIG): VehicleState {
  const halfTrack = config.trackWidth / 2;
  const frontZ = -config.wheelbase * (1 - config.frontWeightRatio);
  const rearZ = config.wheelbase * config.frontWeightRatio;

  return {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yawRate: 0,
    gear: 1,
    rpm: IDLE_RPM,
    steerAngle: 0,
    longAccel: 0,
    latAccel: 0,
    absActive: false,
    tcsActive: false,
    bumpIntensity: 0,
    wheels: [
      makeWheel('FL', -halfTrack, frontZ, config),
      makeWheel('FR', halfTrack, frontZ, config),
      makeWheel('RL', -halfTrack, rearZ, config),
      makeWheel('RR', halfTrack, rearZ, config),
    ],
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Advances the vehicle physics simulation by a fixed timestep `dt` (e.g. 1/60s).
 * Models 4-wheel weight transfer, spring-damper suspension over terrain/bumps,
 * surface-aware tire friction circle, drivetrain torque, ABS, and TCS.
 */
export function stepVehiclePhysics(
  state: VehicleState,
  input: VehicleInput,
  dt: number,
  config: VehicleConfig = DEFAULT_VEHICLE_CONFIG,
): VehicleState {
  const cosYaw = Math.cos(state.yaw);
  const sinYaw = Math.sin(state.yaw);

  // Forward unit vector in XZ plane: (sin(yaw), -cos(yaw)) when yaw=0 -> (0, -1)
  const fwdX = sinYaw;
  const fwdZ = -cosYaw;
  // Right unit vector in XZ plane: (cos(yaw), sin(yaw)) when yaw=0 -> (1, 0)
  const rightX = cosYaw;
  const rightZ = sinYaw;

  // Local chassis velocities
  const vForward = state.vx * fwdX + state.vz * fwdZ;
  const vRight = state.vx * rightX + state.vz * rightZ;
  const speed = Math.hypot(vForward, vRight);

  // Speed-sensitive steering limit & smooth steering actuator
  const speedSteerScale = clamp(1.0 - speed / 55, 0.35, 1.0);
  const targetSteer = clamp(input.steer, -1, 1) * config.maxSteerAngle * speedSteerScale;
  const steerResponse = 1 - Math.exp(-10 * dt);
  const steerAngle = state.steerAngle + (targetSteer - state.steerAngle) * steerResponse;

  // Ackermann geometry approximation for FL / FR
  const halfTrack = config.trackWidth / 2;
  let flSteer = steerAngle;
  let frSteer = steerAngle;
  if (Math.abs(steerAngle) > 0.005) {
    const turnRadius = config.wheelbase / Math.tan(Math.abs(steerAngle));
    const inner = Math.atan(config.wheelbase / Math.max(0.5, turnRadius - halfTrack));
    const outer = Math.atan(config.wheelbase / (turnRadius + halfTrack));
    if (steerAngle > 0) {
      frSteer = inner;
      flSteer = outer;
    } else {
      flSteer = -inner;
      frSteer = -outer;
    }
  }

  // Weight transfer from previous step accelerations
  const staticWeight = config.mass * GRAVITY;
  const longTransfer = (config.mass * state.longAccel * config.cgHeight) / config.wheelbase;
  const latTransfer = (config.mass * state.latAccel * config.cgHeight) / config.trackWidth;

  const frontTotalLoad = clamp(staticWeight * config.frontWeightRatio - longTransfer, 200, staticWeight * 0.92);
  const rearTotalLoad = clamp(staticWeight * (1 - config.frontWeightRatio) + longTransfer, 200, staticWeight * 0.92);

  // Drivetrain: compute driven wheel omega (RWD) and RPM
  const rearAvgOmega = (state.wheels[2].angularVelocity + state.wheels[3].angularVelocity) * 0.5;
  const nextGear = updateGear(
    state.gear,
    state.rpm,
    vForward,
    input.throttle,
    input.brake,
    input.transmissionMode,
    input.shiftRequest,
    config.gearRatios.length,
  );
  const rpm = computeEngineRpm(rearAvgOmega, nextGear, input.throttle, config);
  const gearRatio = getGearRatio(nextGear, config);
  const engineTorque = evaluateTorqueCurve(rpm, config.peakTorque);

  // Drive torque at rear axle
  let driveTorqueTotal = 0;
  if (gearRatio !== 0) {
    const effectiveThrottle = nextGear === -1 && input.brake > 0.1 && input.throttle < 0.05
      ? input.brake * 0.65
      : input.throttle;
    driveTorqueTotal = effectiveThrottle * engineTorque * gearRatio * config.finalDriveRatio * 0.88;
  }

  // Foot brake (if in reverse due to auto-shift from brake while stopped, don't apply foot brake against reverse)
  const effectiveBrake =
    input.transmissionMode === 'auto' && nextGear === -1 && vForward <= 0.1 && input.throttle < 0.05
      ? 0
      : clamp(input.brake, 0, 1);

  let totalFxLocal = 0;
  let totalFzLocal = 0; // positive = backward in local frame (-forward)
  let totalYawTorque = 0;
  let absTriggered = false;
  let tcsTriggered = false;
  let maxBumpDelta = 0;
  let avgGroundHeight = 0;

  const updatedWheels = state.wheels.map((w, idx) => {
    const isFront = idx < 2;
    const isLeft = idx === 0 || idx === 2;
    const wheelSteer = idx === 0 ? flSteer : idx === 1 ? frSteer : 0;

    // World position of wheel contact patch
    const wx = state.x + w.localX * rightX - w.localZ * fwdX;
    const wz = state.z + w.localX * rightZ - w.localZ * fwdZ;

    const groundH = getGroundHeightAt(wx, wz);
    const surface = getSurfaceAt(wx, wz);
    const surfProps = SURFACE_TABLE[surface];
    avgGroundHeight += groundH * 0.25;

    // Suspension compression from static ride + ground undulation + pitch/roll
    const axleBaseLoad = isFront ? frontTotalLoad * 0.5 : rearTotalLoad * 0.5;
    const sideTransfer = latTransfer * 0.5 * (isLeft ? -1 : 1);
    const dynamicNormalLoad = Math.max(80, axleBaseLoad + sideTransfer);

    const staticComp = dynamicNormalLoad / (config.springStiffness * 1.4);
    const bumpComp = clamp((groundH - state.y) * 0.9, -0.08, config.suspensionRestLength * 0.5);
    const targetComp = clamp(staticComp + bumpComp, 0.01, config.suspensionRestLength);
    const compVel = (targetComp - w.compression) / dt;
    const suspensionForce = Math.max(0, config.springStiffness * targetComp + config.damperDamping * compVel);
    const normalLoad = clamp(dynamicNormalLoad * 0.7 + suspensionForce * 0.3, 80, staticWeight * 0.65);

    maxBumpDelta = Math.max(maxBumpDelta, Math.abs(targetComp - w.compression) / Math.max(dt, 0.001));

    // Wheel center velocity in vehicle local frame (x = right, fwd = forward)
    const wheelVForward = vForward + state.yawRate * w.localX;
    const wheelVRight = vRight - state.yawRate * w.localZ;

    // Rotate into wheel's steered frame
    const cosS = Math.cos(wheelSteer);
    const sinS = Math.sin(wheelSteer);
    const vWheelLong = wheelVForward * cosS + wheelVRight * sinS;
    const vWheelLat = -wheelVForward * sinS + wheelVRight * cosS;

    // Sub-step wheel rotation & tire slip (4x) for numerical stability at 60Hz
    const wheelInertia = 1.8;
    const subSteps = 4;
    const subDt = dt / subSteps;
    let omega = w.angularVelocity;
    let spinAngle = w.spinAngle;
    let fWheelLong = 0;
    let fWheelLat = 0;
    let longSlip = 0;
    let lateralSlip = 0;

    const maxTireForce = surfProps.grip * normalLoad;
    const latDenom = Math.max(1.2, Math.abs(vWheelLong));
    const slipAngle = Math.atan2(vWheelLat, latDenom);
    lateralSlip = clamp(-slipAngle / 0.32, -1.5, 1.5);
    const rawLatForce = clamp(lateralSlip * surfProps.corneringStiffness, -1, 1) * maxTireForce;

    for (let s = 0; s < subSteps; s++) {
      const wheelGroundSpeed = omega * config.wheelRadius;
      const denom = Math.max(1.5, Math.abs(vWheelLong), Math.abs(wheelGroundSpeed));
      longSlip = clamp((wheelGroundSpeed - vWheelLong) / denom, -1, 1);

      let driveTorque = isFront ? 0 : driveTorqueTotal * 0.5;
      if (input.tcsEnabled && !isFront && longSlip > 0.22 && Math.abs(driveTorque) > 10) {
        driveTorque *= 0.45;
        tcsTriggered = true;
      }

      let brakeTorque = effectiveBrake * config.maxBrakeTorque * (isFront ? 0.65 : 0.35);
      if (!isFront && input.handbrake) {
        brakeTorque = Math.max(brakeTorque, config.maxBrakeTorque * 1.15);
      }
      if (input.absEnabled && effectiveBrake > 0.1 && longSlip < -0.22 && speed > 2.5) {
        brakeTorque *= 0.25;
        absTriggered = true;
      }

      const rawLongForce = clamp(longSlip * 4.5, -1, 1) * maxTireForce;
      const forceMag = Math.hypot(rawLongForce, rawLatForce);
      const scale = forceMag > maxTireForce && forceMag > 0 ? maxTireForce / forceMag : 1;
      const stepLong = rawLongForce * scale;
      const stepLat = rawLatForce * scale;
      fWheelLong += stepLong / subSteps;
      fWheelLat += stepLat / subSteps;

      const rollingDrag = Math.sign(omega) * surfProps.rollingResistance * normalLoad * config.wheelRadius;
      const netDriveAndTire = driveTorque - stepLong * config.wheelRadius - rollingDrag;
      omega = omega + (netDriveAndTire / wheelInertia) * subDt;

      if (brakeTorque > 0) {
        const brakeDelta = (brakeTorque / wheelInertia) * subDt;
        if (Math.abs(omega) <= brakeDelta) {
          omega = 0;
        } else {
          omega -= Math.sign(omega) * brakeDelta;
        }
      }
      spinAngle = (spinAngle + omega * subDt) % (Math.PI * 2);
    }

    const nextOmega = omega;

    // Project tire forces back to vehicle frame
    const fLongVeh = fWheelLong * cosS - fWheelLat * sinS;
    const fLatVeh = fWheelLong * sinS + fWheelLat * cosS;

    totalFxLocal += fLatVeh;
    totalFzLocal -= fLongVeh; // forward is -Z in local frame

    // Yaw moment: r x F -> localX * fLongVeh - localZ * fLatVeh
    totalYawTorque += w.localX * fLongVeh - w.localZ * fLatVeh;

    return {
      ...w,
      prevCompression: w.compression,
      compression: targetComp,
      normalLoad,
      angularVelocity: nextOmega,
      spinAngle,
      steerAngle: wheelSteer,
      lateralSlip: Math.abs(lateralSlip),
      longitudinalSlip: Math.abs(longSlip),
      surface,
      groundHeight: groundH,
      grounded: true,
    };
  }) as [WheelState, WheelState, WheelState, WheelState];

  // Aerodynamic drag + rolling resistance
  const aeroDrag = 0.5 * 1.225 * config.dragArea * speed;
  const fLongTotal = -totalFzLocal - aeroDrag * vForward;
  const fLatTotal = totalFxLocal - aeroDrag * vRight * 0.4;

  const longAccel = fLongTotal / config.mass;
  const latAccel = fLatTotal / config.mass;

  // Integrate acceleration in world space so momentum is preserved during yaw
  const fWorldX = fLongTotal * fwdX + fLatTotal * rightX;
  const fWorldZ = fLongTotal * fwdZ + fLatTotal * rightZ;
  let nextVx = state.vx + (fWorldX / config.mass) * dt;
  let nextVz = state.vz + (fWorldZ / config.mass) * dt;

  // Yaw inertia (box approximation: 1/12 * m * (w^2 + l^2))
  const yawInertia = (config.mass * (config.trackWidth ** 2 + config.wheelbase ** 2)) / 12;
  const yawDamping = -state.yawRate * 1400;
  let nextYawRate = state.yawRate + ((totalYawTorque + yawDamping) / yawInertia) * dt;
  if (speed < 0.25 && Math.abs(nextYawRate) < 0.05) {
    nextYawRate = 0;
  }

  const nextYaw = state.yaw + nextYawRate * dt;

  let nextX = state.x + nextVx * dt;
  let nextZ = state.z + nextVz * dt;
  let wallBump = 0;

  // Soft boundary containment around the test track
  const limit = TRACK_BOUNDS.halfSize - 2.5;
  if (Math.abs(nextX) > limit) {
    nextX = Math.sign(nextX) * limit;
    wallBump = Math.min(1, Math.abs(nextVx) / 15);
    nextVx *= -0.35;
  }
  if (Math.abs(nextZ) > limit) {
    nextZ = Math.sign(nextZ) * limit;
    wallBump = Math.max(wallBump, Math.min(1, Math.abs(nextVz) / 15));
    nextVz *= -0.35;
  }

  // Smooth chassis pitch & roll from accelerations + suspension asymmetry
  const targetPitch = clamp(-longAccel * 0.0085, -0.09, 0.09);
  const targetRoll = clamp(latAccel * 0.011, -0.11, 0.11);
  const bodyBlend = 1 - Math.exp(-12 * dt);
  const nextPitch = state.pitch + (targetPitch - state.pitch) * bodyBlend;
  const nextRoll = state.roll + (targetRoll - state.roll) * bodyBlend;
  const nextY = state.y + (avgGroundHeight - state.y) * bodyBlend;

  const bumpIntensity = clamp(Math.max(maxBumpDelta / 1.8, wallBump), 0, 1);

  return {
    x: nextX,
    y: nextY,
    z: nextZ,
    yaw: nextYaw,
    pitch: nextPitch,
    roll: nextRoll,
    vx: nextVx,
    vy: 0,
    vz: nextVz,
    yawRate: nextYawRate,
    gear: nextGear,
    rpm,
    steerAngle,
    longAccel,
    latAccel,
    absActive: absTriggered,
    tcsActive: tcsTriggered,
    bumpIntensity,
    wheels: updatedWheels,
  };
}
