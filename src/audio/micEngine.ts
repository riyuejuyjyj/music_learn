import { detectPitchMPM, PitchSmoother } from './pitchDetector';
import { midiToFreq } from './musicTheory';
import {
  analyzeTimbreFromSpectrum,
  TimbreSmoother,
  type TimbreFrame,
} from './timbreAnalyzer';

export interface MicFrame {
  timestamp: number;
  rawMidi: number | null;
  smoothedMidi: number | null;
  frequency: number | null;
  clarity: number;
  rms: number;
  voiced: boolean;
  timbre: TimbreFrame | null;
}

export interface MicStartOptions {
  echoCancellation?: boolean;
  onFrame: (frame: MicFrame) => void;
  onError?: (message: string) => void;
}

export class MicEngine {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private buffer: Float32Array | null = null;
  private freqBuffer: Float32Array | null = null;
  private rafId: number | null = null;
  private smoother = new PitchSmoother(5);
  private timbreSmoother = new TimbreSmoother(0.24);
  private running = false;

  isRunning(): boolean {
    return this.running;
  }

  async start(options: MicStartOptions): Promise<boolean> {
    this.stop();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      options.onError?.('当前浏览器不支持麦克风采集，请使用最新版 Chrome / Safari / Edge 并通过 HTTPS 访问。');
      return false;
    }

    try {
      const echo = Boolean(options.echoCancellation);
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: echo,
          noiseSuppression: echo,
          autoGainControl: false,
          channelCount: 1,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('notallowed')) {
        options.onError?.('未获得麦克风权限，请在浏览器地址栏或系统设置中允许本站使用麦克风。');
      } else {
        options.onError?.(`无法启动麦克风：${msg}`);
      }
      return false;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    const source = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 4096;
    this.analyser.smoothingTimeConstant = 0;
    source.connect(this.analyser);

    this.buffer = new Float32Array(this.analyser.fftSize);
    this.freqBuffer = new Float32Array(this.analyser.frequencyBinCount);
    this.smoother.reset();
    this.timbreSmoother.reset();
    this.running = true;

    const tick = () => {
      if (!this.running || !this.analyser || !this.buffer || !this.freqBuffer || !this.ctx) return;
      this.analyser.getFloatTimeDomainData(this.buffer as Float32Array<ArrayBuffer>);
      const det = detectPitchMPM(this.buffer, this.ctx.sampleRate);
      const smoothedMidi = this.smoother.push(det.voiced ? det.midi : null);
      const freq = smoothedMidi !== null ? midiToFreq(smoothedMidi) : null;

      let timbre: TimbreFrame | null = null;
      if (smoothedMidi !== null && freq !== null) {
        this.analyser.getFloatFrequencyData(this.freqBuffer as Float32Array<ArrayBuffer>);
        const rawTimbre = analyzeTimbreFromSpectrum(
          this.freqBuffer,
          this.ctx.sampleRate,
          freq,
          det.clarity,
          smoothedMidi
        );
        timbre = this.timbreSmoother.push(rawTimbre);
      }

      options.onFrame({
        timestamp: performance.now(),
        rawMidi: det.midi,
        smoothedMidi,
        frequency: freq,
        clarity: det.clarity,
        rms: det.rms,
        voiced: smoothedMidi !== null,
        timbre,
      });

      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
    return true;
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.analyser = null;
    this.buffer = null;
    this.freqBuffer = null;
    this.smoother.reset();
    this.timbreSmoother.reset();
  }
}
