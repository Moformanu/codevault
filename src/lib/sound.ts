type SoundName = 'correct' | 'wrong' | 'click' | 'complete' | 'levelup' | 'select';

let audioContext: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioContext) {
    try {
      audioContext = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioContext.state === 'suspended') {
    void audioContext.resume().catch(() => undefined);
  }
  return audioContext;
}

function tone(
  ctx: AudioContext,
  frequency: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'sine',
  peakGain = 0.05,
  endFrequency?: number,
): void {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + startOffset;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (endFrequency) {
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.03);
}

/**
 * Tiny Web Audio synthesizer — no audio files to download, fully offline.
 * Audio is only created after a user gesture so autoplay policies are respected.
 */
export function playSound(name: SoundName, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getContext();
  if (!ctx) return;

  switch (name) {
    case 'correct':
      tone(ctx, 523.25, 0, 0.14, 'sine', 0.055);
      tone(ctx, 659.25, 0.085, 0.16, 'sine', 0.05);
      tone(ctx, 783.99, 0.17, 0.24, 'sine', 0.05);
      break;
    case 'wrong':
      tone(ctx, 196, 0, 0.2, 'triangle', 0.06, 130);
      tone(ctx, 146.83, 0.12, 0.28, 'sawtooth', 0.025, 98);
      break;
    case 'click':
      tone(ctx, 880, 0, 0.045, 'triangle', 0.018);
      break;
    case 'select':
      tone(ctx, 620, 0, 0.05, 'sine', 0.02);
      break;
    case 'complete':
      [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
        tone(ctx, frequency, index * 0.1, 0.28, 'sine', 0.045);
      });
      break;
    case 'levelup':
      [392, 523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
        tone(ctx, frequency, index * 0.08, 0.3, 'triangle', 0.04);
      });
      break;
    default:
      break;
  }
}
