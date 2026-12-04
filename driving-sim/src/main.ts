import * as THREE from 'three';
import { EngineAudio } from './audio/engineAudio';
import { InputManager } from './controls/inputManager';
import { createInitialVehicleState, DEFAULT_VEHICLE_CONFIG, stepVehiclePhysics } from './physics/vehiclePhysics';
import type { CameraMode, VehicleState } from './physics/types';
import { createCarRig, syncCarRig } from './render/carMesh';
import { TrackEffects } from './render/effects';
import { buildTestTrack } from './render/sceneBuilder';
import { queryHudElements, updateHud } from './ui/hud';
import './style.css';

const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.05;

function init(): void {
  const canvas = document.getElementById('sim-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  buildTestTrack(scene);

  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.15, 320);

  const carRig = createCarRig(DEFAULT_VEHICLE_CONFIG);
  scene.add(carRig.root);
  const effects = new TrackEffects(scene);

  let state: VehicleState = createInitialVehicleState(DEFAULT_VEHICLE_CONFIG);
  const audio = new EngineAudio();
  const hud = queryHudElements();

  const input = new InputManager({
    onCameraChange: (_mode: CameraMode) => {
      // Camera mode updated via input.cameraMode
    },
    onAudioToggle: () => {
      void audio.toggle();
    },
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  let paused = false;
  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
  });

  const chasePos = new THREE.Vector3(0, 3.5, 7.5);
  const lookTarget = new THREE.Vector3();
  const tempPos = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion();

  let accumulator = 0;
  let lastTime = performance.now();

  function updateCamera(dt: number): void {
    const speed = Math.hypot(state.vx, state.vz);
    // Subtle speed-based FOV for sense of velocity
    const targetFov = input.cameraMode === 'cockpit' ? 72 + Math.min(10, speed * 0.22) : 60 + Math.min(12, speed * 0.25);
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
    camera.updateProjectionMatrix();

    if (input.cameraMode === 'cockpit') {
      carRig.cockpitAnchor.getWorldPosition(tempPos);
      carRig.cockpitAnchor.getWorldQuaternion(tempQuat);
      camera.position.copy(tempPos);
      camera.quaternion.copy(tempQuat);
    } else if (input.cameraMode === 'hood') {
      carRig.hoodAnchor.getWorldPosition(tempPos);
      carRig.hoodAnchor.getWorldQuaternion(tempQuat);
      camera.position.copy(tempPos);
      camera.quaternion.copy(tempQuat);
    } else {
      // Chase camera with smooth lag
      const backDist = 6.2;
      const height = 2.45;
      const sinYaw = Math.sin(state.yaw);
      const cosYaw = Math.cos(state.yaw);
      const desiredX = state.x - sinYaw * backDist;
      const desiredZ = state.z + cosYaw * backDist;
      const desiredY = state.y + height;

      const camSmooth = 1 - Math.exp(-8 * dt);
      chasePos.x += (desiredX - chasePos.x) * camSmooth;
      chasePos.y += (desiredY - chasePos.y) * camSmooth;
      chasePos.z += (desiredZ - chasePos.z) * camSmooth;

      camera.position.copy(chasePos);
      lookTarget.set(state.x + sinYaw * 3.5, state.y + 1.0, state.z - cosYaw * 3.5);
      camera.lookAt(lookTarget);
    }
  }

  function frame(now: number): void {
    requestAnimationFrame(frame);
    if (paused) {
      lastTime = now;
      return;
    }

    const frameDt = Math.min(MAX_FRAME_DT, (now - lastTime) / 1000);
    lastTime = now;
    accumulator += frameDt;

    const currentInput = input.sample(state.steerAngle);

    while (accumulator >= FIXED_DT) {
      state = stepVehiclePhysics(state, currentInput, FIXED_DT, DEFAULT_VEHICLE_CONFIG);
      accumulator -= FIXED_DT;
    }

    const maxSlip = Math.max(...state.wheels.map((w) => Math.max(w.lateralSlip, w.longitudinalSlip)));
    const speedMps = Math.hypot(state.vx, state.vz);

    input.triggerHaptic(state.bumpIntensity, maxSlip);
    audio.update(state.rpm, currentInput.throttle, maxSlip, state.bumpIntensity, speedMps);
    effects.update(state, frameDt);

    syncCarRig(carRig, state, currentInput.brake > 0.1 || currentInput.handbrake);
    updateCamera(frameDt);
    updateHud(
      hud,
      state,
      input.absEnabled,
      input.tcsEnabled,
      input.transmissionMode,
      input.cameraMode,
      audio.isEnabled(),
    );

    renderer.render(scene, camera);
  }

  requestAnimationFrame(frame);
}

init();
