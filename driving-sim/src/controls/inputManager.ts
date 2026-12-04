import type { CameraMode, TransmissionMode, VehicleInput } from '../physics/types';

export interface InputCallbacks {
  onCameraChange: (mode: CameraMode) => void;
  onAudioToggle: () => void;
}

/**
 * Manages mobile touch controls (virtual steering wheel, progressive pedals, handbrake),
 * optional gyroscope steering, haptic feedback, and desktop keyboard fallback.
 */
export class InputManager {
  private keys = new Set<string>();
  private touchSteer = 0;
  private touchThrottle = 0;
  private touchBrake = 0;
  private touchHandbrake = false;
  private gyroEnabled = false;
  private gyroSteer = 0;
  private shiftQueue: -1 | 0 | 1 = 0;

  public transmissionMode: TransmissionMode = 'auto';
  public absEnabled = true;
  public tcsEnabled = true;
  public cameraMode: CameraMode = 'chase';

  private wheelEl: HTMLElement | null = null;
  private wheelPointerId: number | null = null;
  private wheelCenter = { x: 0, y: 0 };
  private wheelAngleDeg = 0;
  private lastHapticAt = 0;

  private callbacks: InputCallbacks;

  constructor(callbacks: InputCallbacks) {
    this.callbacks = callbacks;
    this.bindKeyboard();
    this.bindTouchControls();
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      this.keys.add(code);
      if (code === 'KeyC') {
        this.cycleCamera();
      } else if (code === 'KeyG') {
        this.transmissionMode = this.transmissionMode === 'auto' ? 'manual' : 'auto';
      } else if (code === 'KeyE') {
        this.shiftQueue = 1;
      } else if (code === 'KeyQ') {
        this.shiftQueue = -1;
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  public cycleCamera(): CameraMode {
    const order: CameraMode[] = ['chase', 'cockpit', 'hood'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.callbacks.onCameraChange(this.cameraMode);
    return this.cameraMode;
  }

  private bindTouchControls(): void {
    this.wheelEl = document.getElementById('virtual-wheel');
    if (this.wheelEl) {
      this.wheelEl.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.wheelPointerId = e.pointerId;
        this.wheelEl?.setPointerCapture(e.pointerId);
        const rect = this.wheelEl!.getBoundingClientRect();
        this.wheelCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        this.updateWheelFromPointer(e.clientX, e.clientY);
      });

      this.wheelEl.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.wheelPointerId) return;
        this.updateWheelFromPointer(e.clientX, e.clientY);
      });

      const releaseWheel = (e: PointerEvent) => {
        if (e.pointerId !== this.wheelPointerId) return;
        this.wheelPointerId = null;
        this.touchSteer = 0;
        this.wheelAngleDeg = 0;
        if (this.wheelEl) {
          this.wheelEl.style.transform = 'rotate(0deg)';
        }
      };
      this.wheelEl.addEventListener('pointerup', releaseWheel);
      this.wheelEl.addEventListener('pointercancel', releaseWheel);
    }

    this.bindPedal('pedal-throttle', (val) => {
      this.touchThrottle = val;
    });
    this.bindPedal('pedal-brake', (val) => {
      this.touchBrake = val;
    });

    const hbEl = document.getElementById('btn-handbrake');
    if (hbEl) {
      hbEl.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.touchHandbrake = true;
        hbEl.classList.add('active');
      });
      const releaseHb = () => {
        this.touchHandbrake = false;
        hbEl.classList.remove('active');
      };
      hbEl.addEventListener('pointerup', releaseHb);
      hbEl.addEventListener('pointercancel', releaseHb);
    }

    document.getElementById('btn-camera')?.addEventListener('click', () => this.cycleCamera());
    document.getElementById('btn-audio')?.addEventListener('click', () => this.callbacks.onAudioToggle());
    document.getElementById('btn-abs')?.addEventListener('click', () => {
      this.absEnabled = !this.absEnabled;
    });
    document.getElementById('btn-tcs')?.addEventListener('click', () => {
      this.tcsEnabled = !this.tcsEnabled;
    });
    document.getElementById('btn-trans')?.addEventListener('click', () => {
      this.transmissionMode = this.transmissionMode === 'auto' ? 'manual' : 'auto';
    });
    document.getElementById('btn-shift-up')?.addEventListener('click', () => {
      this.shiftQueue = 1;
    });
    document.getElementById('btn-shift-down')?.addEventListener('click', () => {
      this.shiftQueue = -1;
    });
    document.getElementById('btn-gyro')?.addEventListener('click', () => {
      void this.toggleGyro();
    });
  }

  private bindPedal(id: string, onChange: (value: number) => void): void {
    const el = document.getElementById(id);
    if (!el) return;
    let activeId: number | null = null;

    const updateFromY = (clientY: number) => {
      const rect = el.getBoundingClientRect();
      // Progressive pressure: bottom = 0.4, top = 1.0
      const ratio = 1 - (clientY - rect.top) / Math.max(1, rect.height);
      const val = Math.max(0.35, Math.min(1, 0.35 + ratio * 0.65));
      onChange(val);
    };

    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      activeId = e.pointerId;
      el.setPointerCapture(e.pointerId);
      el.classList.add('active');
      updateFromY(e.clientY);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeId) return;
      updateFromY(e.clientY);
    });
    const release = (e: PointerEvent) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      el.classList.remove('active');
      onChange(0);
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
  }

  private updateWheelFromPointer(x: number, y: number): void {
    const dx = x - this.wheelCenter.x;
    const dy = y - this.wheelCenter.y;
    // Angle relative to top of wheel
    let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    deg = Math.max(-135, Math.min(135, deg));
    this.wheelAngleDeg = deg;
    this.touchSteer = deg / 135;
    if (this.wheelEl) {
      this.wheelEl.style.transform = `rotate(${deg}deg)`;
    }
  }

  public async toggleGyro(): Promise<boolean> {
    const devOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (!this.gyroEnabled && devOrient && typeof devOrient.requestPermission === 'function') {
      try {
        const res = await devOrient.requestPermission();
        if (res !== 'granted') return false;
      } catch {
        return false;
      }
    }

    this.gyroEnabled = !this.gyroEnabled;
    if (this.gyroEnabled) {
      window.addEventListener('deviceorientation', this.handleOrientation);
    } else {
      window.removeEventListener('deviceorientation', this.handleOrientation);
      this.gyroSteer = 0;
    }
    document.getElementById('btn-gyro')?.classList.toggle('on', this.gyroEnabled);
    return this.gyroEnabled;
  }

  private handleOrientation = (e: DeviceOrientationEvent): void => {
    if (!this.gyroEnabled || e.gamma === null) return;
    // Landscape/portrait tilt gamma (-45..45 deg)
    this.gyroSteer = Math.max(-1, Math.min(1, e.gamma / 35));
  };

  public triggerHaptic(bumpIntensity: number, maxSlip: number): void {
    if (!('vibrate' in navigator)) return;
    const now = performance.now();
    if (now - this.lastHapticAt < 90) return;

    if (bumpIntensity > 0.35) {
      navigator.vibrate(Math.round(18 + bumpIntensity * 28));
      this.lastHapticAt = now;
    } else if (maxSlip > 0.75) {
      navigator.vibrate(12);
      this.lastHapticAt = now;
    }
  }

  public sample(currentSteerRad: number): VehicleInput {
    let kbSteer = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbSteer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbSteer += 1;

    const kbThrottle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const kbBrake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const kbHandbrake = this.keys.has('Space');

    const steer =
      kbSteer !== 0 ? kbSteer : this.wheelPointerId !== null ? this.touchSteer : this.gyroEnabled ? this.gyroSteer : 0;

    // Reflect steering wheel rotation when driven by keyboard/gyro
    if (this.wheelEl && this.wheelPointerId === null) {
      const deg = (currentSteerRad / 0.58) * 110;
      if (Math.abs(deg - this.wheelAngleDeg) > 0.5) {
        this.wheelAngleDeg = deg;
        this.wheelEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      }
    }

    const shiftRequest = this.shiftQueue;
    this.shiftQueue = 0;

    return {
      steer,
      throttle: Math.max(kbThrottle, this.touchThrottle),
      brake: Math.max(kbBrake, this.touchBrake),
      handbrake: kbHandbrake || this.touchHandbrake,
      shiftRequest,
      transmissionMode: this.transmissionMode,
      absEnabled: this.absEnabled,
      tcsEnabled: this.tcsEnabled,
    };
  }
}
