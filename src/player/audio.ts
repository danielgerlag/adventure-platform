export class Soundscape {
  #context: AudioContext | null = null;
  #master: GainNode | null = null;
  #timer: ReturnType<typeof setInterval> | null = null;
  #muted = false;
  #note = 0;

  async start(): Promise<void> {
    if (!this.#context) {
      this.#context = new AudioContext();
      this.#master = this.#context.createGain();
      this.#master.gain.value = this.#muted ? 0 : 0.17;
      this.#master.connect(this.#context.destination);
      const drone = this.#context.createOscillator();
      const gain = this.#context.createGain();
      drone.type = 'sine';
      drone.frequency.value = 55;
      gain.gain.value = 0.1;
      drone.connect(gain).connect(this.#master);
      drone.start();
      this.#timer = setInterval(() => {
        const notes = [220, 329.63, 293.66, 196, 261.63, 293.66, 164.81, 196];
        this.tone(notes[this.#note++ % notes.length] ?? 220, 2.6, 0.055);
      }, 2100);
    }
    await this.#context.resume();
  }

  mute(muted: boolean): void {
    this.#muted = muted;
    if (this.#master && this.#context)
      this.#master.gain.setTargetAtTime(muted ? 0 : 0.17, this.#context.currentTime, 0.08);
  }

  play(cue: 'success' | 'error' | 'click', signal?: AbortSignal): void {
    if (cue === 'success') {
      this.tone(523.25, 0.35, 0.25, 0, signal);
      this.tone(783.99, 0.5, 0.18, 0.1, signal);
    } else this.tone(cue === 'error' ? 146.83 : 440, 0.13, 0.15, 0, signal);
  }

  private tone(frequency: number, duration: number, volume: number, delay = 0, signal?: AbortSignal): void {
    if (!this.#context || !this.#master || signal?.aborted) return;
    const start = this.#context.currentTime + delay;
    const oscillator = this.#context.createOscillator();
    const envelope = this.#context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + 0.04);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(envelope).connect(this.#master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
    const cancel = () => oscillator.stop();
    signal?.addEventListener('abort', cancel, { once: true });
    oscillator.onended = () => {
      signal?.removeEventListener('abort', cancel);
      oscillator.disconnect();
      envelope.disconnect();
    };
  }

  dispose(): void {
    if (this.#timer) clearInterval(this.#timer);
    void this.#context?.close();
  }
}
