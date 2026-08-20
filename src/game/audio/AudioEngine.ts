import type { GameSettings } from '../../app/persistence';

export type SoundCue =
  'select' | 'rotate' | 'place' | 'invalid' | 'undo' | 'hint' | 'receive' | 'complete';

const CUE_FREQUENCIES: Record<SoundCue, number> = {
  select: 420,
  rotate: 560,
  place: 330,
  invalid: 145,
  undo: 260,
  hint: 720,
  receive: 880,
  complete: 660,
};

export class AudioEngine {
  private context: AudioContext | null = null;
  private ambience: OscillatorNode | null = null;
  private ambienceGain: GainNode | null = null;
  private settings: GameSettings;

  public constructor(settings: GameSettings) {
    this.settings = settings;
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
    if (this.ambienceGain) {
      this.ambienceGain.gain.value = settings.muted
        ? 0
        : settings.masterVolume * settings.ambienceVolume * 0.025;
    }
  }

  public async unlock(): Promise<void> {
    if (!this.context) {
      this.context = new AudioContext();
      this.ambienceGain = this.context.createGain();
      this.ambienceGain.connect(this.context.destination);
      this.ambience = this.context.createOscillator();
      this.ambience.type = 'sine';
      this.ambience.frequency.value = 54;
      this.ambience.connect(this.ambienceGain);
      this.ambience.start();
      this.updateSettings(this.settings);
    }
    if (this.context.state === 'suspended') await this.context.resume();
  }

  public cue(name: SoundCue): void {
    if (!this.context || this.settings.muted || this.settings.effectsVolume <= 0) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = name === 'complete' || name === 'receive' ? 'sine' : 'triangle';
    oscillator.frequency.setValueAtTime(CUE_FREQUENCIES[name], now);
    if (name === 'complete') oscillator.frequency.exponentialRampToValueAtTime(990, now + 0.22);
    const peak = this.settings.masterVolume * this.settings.effectsVolume * 0.09;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (name === 'complete' ? 0.38 : 0.1));
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + (name === 'complete' ? 0.4 : 0.12));
  }

  public suspend(): void {
    void this.context?.suspend();
  }

  public resume(): void {
    if (this.context && !document.hidden) void this.context.resume();
  }
}
