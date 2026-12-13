import { BREATH_DEFAULTS } from '../config/audioConfig.js';

/**
 * Web Audio API breath detector using getUserMedia + FFT airflow profiling.
 * Distinguishes steady low-frequency breath turbulence from ordinary room chatter.
 */
export class BreathDetector {
  constructor({
    sensitivity = BREATH_DEFAULTS.sensitivity,
    onLevel,
    onBlowDetected,
    onStatusChange,
  } = {}) {
    this.sensitivity = sensitivity;
    this.onLevel = onLevel;
    this.onBlowDetected = onBlowDetected;
    this.onStatusChange = onStatusChange;

    this.audioCtx = null;
    this.stream = null;
    this.analyser = null;
    this.freqData = null;
    this.rafId = null;
    this.running = false;
    this.triggered = false;

    this.ambientFloor = 0.04;
    this.calibrationSamples = [];
    this.holdStartMs = null;
    this.smoothedLevel = 0;
  }

  setSensitivity(value) {
    this.sensitivity = Math.min(0.95, Math.max(0.15, Number(value) || BREATH_DEFAULTS.sensitivity));
  }

  async start() {
    if (this.running) return true;
    if (!navigator?.mediaDevices?.getUserMedia) {
      this.onStatusChange?.('unavailable');
      return false;
    }

    try {
      this.onStatusChange?.('requesting');
      // Prefer raw breath pickup without aggressive noiseSuppression filtering out soft air turbulence
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: false,
            autoGainControl: false,
          },
          video: false,
        });
      } catch {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioCtx();
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }

      const source = this.audioCtx.createMediaStreamSource(this.stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.65;
      source.connect(this.analyser);

      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.running = true;
      this.triggered = false;
      this.calibrationSamples = [];
      this.holdStartMs = null;
      this.ambientFloor = 0.04;

      this.onStatusChange?.('listening');
      this.#loop();
      return true;
    } catch {
      this.onStatusChange?.('denied');
      this.stop();
      return false;
    }
  }

  #loop = () => {
    if (!this.running || !this.analyser) return;

    this.analyser.getByteFrequencyData(this.freqData);
    const sampleRate = this.audioCtx.sampleRate || 48000;
    const binHz = sampleRate / this.analyser.fftSize;

    // Breath airflow concentrates heavily in low/low-mid turbulence (55 Hz - 520 Hz),
    // whereas speech and sharp clicks spread higher.
    const lowStart = Math.max(1, Math.floor(BREATH_DEFAULTS.airflowLowHz / binHz));
    const lowEnd = Math.min(this.freqData.length - 1, Math.ceil(BREATH_DEFAULTS.airflowHighHz / binHz));
    const midEnd = Math.min(this.freqData.length - 1, Math.ceil(2600 / binHz));

    let lowSum = 0;
    for (let i = lowStart; i <= lowEnd; i++) {
      lowSum += this.freqData[i];
    }
    const lowAvg = lowSum / Math.max(1, lowEnd - lowStart + 1) / 255;

    let highSum = 0;
    for (let i = lowEnd + 1; i <= midEnd; i++) {
      highSum += this.freqData[i];
    }
    const highAvg = highSum / Math.max(1, midEnd - lowEnd) / 255;

    // Penalize pure high-pitched chatter / music leakage slightly, reward breath turbulence
    const breathScore = Math.max(0, lowAvg * 1.15 - highAvg * 0.28);

    // First ~24 frames (~0.4s) establish baseline ambient room noise floor
    if (this.calibrationSamples.length < 24) {
      this.calibrationSamples.push(breathScore);
      const sum = this.calibrationSamples.reduce((a, b) => a + b, 0);
      this.ambientFloor = Math.min(0.24, Math.max(0.025, sum / this.calibrationSamples.length));
    }

    // Threshold scales inversely with sensitivity:
    // sensitivity 0.95 -> easy trigger (~floor + 0.07)
    // sensitivity 0.20 -> strict trigger (~floor + 0.34)
    const threshold = this.ambientFloor + (1.08 - this.sensitivity) * 0.34;
    const normalized = Math.min(1, Math.max(0, (breathScore - this.ambientFloor * 0.85) / Math.max(0.06, threshold - this.ambientFloor * 0.85)));

    this.smoothedLevel = this.smoothedLevel * 0.65 + normalized * 0.35;
    this.onLevel?.(this.smoothedLevel);

    const now = performance.now();
    if (!this.triggered && breathScore >= threshold) {
      if (this.holdStartMs === null) {
        this.holdStartMs = now;
      } else if (now - this.holdStartMs >= BREATH_DEFAULTS.holdDurationMs) {
        this.triggered = true;
        this.onBlowDetected?.();
      }
    } else if (!this.triggered) {
      this.holdStartMs = null;
    }

    this.rafId = requestAnimationFrame(this.#loop);
  };

  resetTrigger() {
    this.triggered = false;
    this.holdStartMs = null;
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    this.onLevel?.(0);
  }
}
