import { IDLE_RPM, REDLINE_RPM } from '../physics/drivetrain';

/**
 * Procedural Web Audio synthesizer for realistic engine RPM harmonics,
 * tire screech on lateral/longitudinal slip, and suspension bump thuds.
 */
export class EngineAudio {
  private ctx: AudioContext | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private enabled = false;
  private lastBumpTime = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public async toggle(): Promise<boolean> {
    if (!this.ctx) {
      await this.init();
    }
    if (!this.ctx) return false;

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    this.enabled = !this.enabled;
    if (this.engineGain && this.screechGain) {
      const now = this.ctx.currentTime;
      if (!this.enabled) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.05);
        this.screechGain.gain.setTargetAtTime(0, now, 0.05);
      }
    }
    return this.enabled;
  }

  private async init(): Promise<void> {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Engine oscillators
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 55;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 110;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    filter.Q.value = 2.5;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc1.start();
    osc2.start();

    this.oscPrimary = osc1;
    this.oscHarmonic = osc2;
    this.engineFilter = filter;
    this.engineGain = gain;

    // White noise buffer for tire screech
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const screechFilter = ctx.createBiquadFilter();
    screechFilter.type = 'bandpass';
    screechFilter.frequency.value = 1350;
    screechFilter.Q.value = 5.5;

    const screechGain = ctx.createGain();
    screechGain.gain.value = 0;

    noise.connect(screechFilter);
    screechFilter.connect(screechGain);
    screechGain.connect(ctx.destination);
    noise.start();

    this.screechFilter = screechFilter;
    this.screechGain = screechGain;
  }

  public update(rpm: number, throttle: number, maxSlip: number, bumpIntensity: number, speedMps: number): void {
    if (!this.ctx || !this.enabled || !this.oscPrimary || !this.oscHarmonic || !this.engineFilter || !this.engineGain || !this.screechGain || !this.screechFilter) {
      return;
    }

    const now = this.ctx.currentTime;
    const normRpm = Math.max(0, Math.min(1, (rpm - IDLE_RPM) / (REDLINE_RPM - IDLE_RPM)));

    // 4-cylinder/6-cylinder fundamental frequency mapping
    const baseFreq = 38 + normRpm * 165;
    this.oscPrimary.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.oscHarmonic.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.03);
    this.engineFilter.frequency.setTargetAtTime(180 + normRpm * 900 + throttle * 450, now, 0.04);
    this.engineGain.gain.setTargetAtTime(0.06 + throttle * 0.07 + normRpm * 0.05, now, 0.04);

    // Tire screech when slipping above threshold at speed
    const slipAmount = speedMps > 3 ? Math.max(0, maxSlip - 0.35) : 0;
    const targetScreech = Math.min(0.14, slipAmount * 0.16);
    this.screechGain.gain.setTargetAtTime(targetScreech, now, 0.04);
    this.screechFilter.frequency.setTargetAtTime(1150 + Math.min(600, speedMps * 22), now, 0.05);

    // Suspension bump thud
    if (bumpIntensity > 0.25 && now - this.lastBumpTime > 0.16) {
      this.lastBumpTime = now;
      this.playBumpThud(bumpIntensity);
    }
  }

  private playBumpThud(intensity: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.11);

    gain.gain.setValueAtTime(Math.min(0.25, intensity * 0.22), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }
}
