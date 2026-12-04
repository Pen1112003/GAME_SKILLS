export type SurfaceType = 'asphalt' | 'wet' | 'gravel';

export type TransmissionMode = 'auto' | 'manual';

export type CameraMode = 'chase' | 'cockpit' | 'hood';

export interface VehicleConfig {
  /** Vehicle mass in kg */
  mass: number;
  /** Wheelbase (distance between front and rear axles) in meters */
  wheelbase: number;
  /** Track width (distance between left and right wheels) in meters */
  trackWidth: number;
  /** Center of mass height in meters */
  cgHeight: number;
  /** Front weight distribution ratio (0..1, e.g., 0.52 = 52% front) */
  frontWeightRatio: number;
  /** Wheel radius in meters */
  wheelRadius: number;
  /** Suspension rest length in meters */
  suspensionRestLength: number;
  /** Suspension spring stiffness (N/m) */
  springStiffness: number;
  /** Suspension damper constant (N*s/m) */
  damperDamping: number;
  /** Max steering angle in radians */
  maxSteerAngle: number;
  /** Aerodynamic drag coefficient * frontal area */
  dragArea: number;
  /** Peak engine torque in Nm */
  peakTorque: number;
  /** Max brake torque per wheel in Nm */
  maxBrakeTorque: number;
  /** Final drive ratio */
  finalDriveRatio: number;
  /** Forward gear ratios (1..6) */
  gearRatios: readonly number[];
  /** Reverse gear ratio (negative) */
  reverseRatio: number;
}

export interface VehicleInput {
  /** Steering input: -1 (left) to +1 (right) */
  steer: number;
  /** Throttle input: 0..1 */
  throttle: number;
  /** Foot brake input: 0..1 */
  brake: number;
  /** Handbrake engaged */
  handbrake: boolean;
  /** Requested gear shift (-1 down, 0 none, +1 up) in manual mode */
  shiftRequest: -1 | 0 | 1;
  /** Transmission mode */
  transmissionMode: TransmissionMode;
  /** Anti-lock Braking System enabled */
  absEnabled: boolean;
  /** Traction Control System enabled */
  tcsEnabled: boolean;
}

export interface WheelState {
  id: 'FL' | 'FR' | 'RL' | 'RR';
  /** Local offset relative to vehicle CG */
  localX: number;
  localZ: number;
  /** Current suspension compression (0..suspensionRestLength) */
  compression: number;
  /** Previous compression for damper velocity */
  prevCompression: number;
  /** Vertical normal load on this tire (N) */
  normalLoad: number;
  /** Wheel angular velocity (rad/s) */
  angularVelocity: number;
  /** Visual spin angle (rad) */
  spinAngle: number;
  /** Current steering angle (rad) */
  steerAngle: number;
  /** Lateral slip ratio/angle normalized */
  lateralSlip: number;
  /** Longitudinal slip ratio */
  longitudinalSlip: number;
  /** Surface under this wheel */
  surface: SurfaceType;
  /** Ground elevation under this wheel (m) */
  groundHeight: number;
  /** Whether wheel is in contact with ground */
  grounded: boolean;
}

export interface VehicleState {
  /** World position (m) */
  x: number;
  y: number;
  z: number;
  /** Heading yaw angle (rad, 0 = -Z forward) */
  yaw: number;
  /** Chassis pitch (rad, positive = nose up) */
  pitch: number;
  /** Chassis roll (rad, positive = roll right) */
  roll: number;
  /** World-space velocity (m/s) */
  vx: number;
  vy: number;
  vz: number;
  /** Yaw angular velocity (rad/s) */
  yawRate: number;
  /** Current gear: -1 = R, 0 = N, 1..6 = Forward */
  gear: number;
  /** Engine RPM */
  rpm: number;
  /** Smoothed steering angle (rad) */
  steerAngle: number;
  /** Longitudinal acceleration (m/s^2) for weight transfer & G-meter */
  longAccel: number;
  /** Lateral acceleration (m/s^2) for weight transfer & G-meter */
  latAccel: number;
  /** ABS actively modulating this step */
  absActive: boolean;
  /** TCS actively limiting torque this step */
  tcsActive: boolean;
  /** Impact intensity this step (0..1) for haptics/audio */
  bumpIntensity: number;
  /** 4 wheels: FL, FR, RL, RR */
  wheels: [WheelState, WheelState, WheelState, WheelState];
}
