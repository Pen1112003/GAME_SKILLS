import type { CameraMode, TransmissionMode, VehicleState } from '../physics/types';

export interface HudElements {
  speed: HTMLElement | null;
  rpm: HTMLElement | null;
  rpmBar: HTMLElement | null;
  gear: HTMLElement | null;
  surface: HTMLElement | null;
  gForce: HTMLElement | null;
  absBadge: HTMLElement | null;
  tcsBadge: HTMLElement | null;
  transBtn: HTMLElement | null;
  camBtn: HTMLElement | null;
  audioBtn: HTMLElement | null;
}

export function queryHudElements(): HudElements {
  return {
    speed: document.getElementById('hud-speed'),
    rpm: document.getElementById('hud-rpm'),
    rpmBar: document.getElementById('hud-rpm-bar'),
    gear: document.getElementById('hud-gear'),
    surface: document.getElementById('hud-surface'),
    gForce: document.getElementById('hud-gforce'),
    absBadge: document.getElementById('btn-abs'),
    tcsBadge: document.getElementById('btn-tcs'),
    transBtn: document.getElementById('btn-trans'),
    camBtn: document.getElementById('btn-camera'),
    audioBtn: document.getElementById('btn-audio'),
  };
}

export function updateHud(
  el: HudElements,
  state: VehicleState,
  absEnabled: boolean,
  tcsEnabled: boolean,
  transMode: TransmissionMode,
  camMode: CameraMode,
  audioEnabled: boolean,
): void {
  const speedKmh = Math.round(Math.hypot(state.vx, state.vz) * 3.6);
  if (el.speed) el.speed.textContent = String(speedKmh);
  if (el.rpm) el.rpm.textContent = String(Math.round(state.rpm));
  if (el.rpmBar) {
    const pct = Math.min(100, Math.max(0, (state.rpm / 7200) * 100));
    el.rpmBar.style.width = `${pct.toFixed(1)}%`;
    el.rpmBar.style.background = pct > 85 ? '#ff3b30' : pct > 65 ? '#ffcc00' : '#34c759';
  }
  if (el.gear) {
    el.gear.textContent = state.gear === -1 ? 'R' : state.gear === 0 ? 'N' : String(state.gear);
  }
  if (el.surface) {
    const surf = state.wheels[0].surface.toUpperCase();
    el.surface.textContent = surf;
    el.surface.dataset.surface = state.wheels[0].surface;
  }
  if (el.gForce) {
    const g = Math.hypot(state.longAccel, state.latAccel) / 9.81;
    el.gForce.textContent = `${g.toFixed(2)}G`;
  }
  if (el.absBadge) {
    el.absBadge.classList.toggle('on', absEnabled);
    el.absBadge.classList.toggle('triggered', state.absActive);
  }
  if (el.tcsBadge) {
    el.tcsBadge.classList.toggle('on', tcsEnabled);
    el.tcsBadge.classList.toggle('triggered', state.tcsActive);
  }
  if (el.transBtn) {
    el.transBtn.textContent = transMode === 'auto' ? 'AUTO' : 'MANUAL';
  }
  if (el.camBtn) {
    el.camBtn.textContent = camMode.toUpperCase();
  }
  if (el.audioBtn) {
    el.audioBtn.classList.toggle('on', audioEnabled);
    el.audioBtn.textContent = audioEnabled ? 'SOUND ON' : 'SOUND OFF';
  }
}
