let audio: AudioContext | null = null;

/** A soft thud and a short buzz, for the moment a payment lands. Never required. */
export function thud() {
  try {
    navigator.vibrate?.(30);
    audio ??= new AudioContext();
    const start = audio.currentTime;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.setValueAtTime(140, start);
    tone.frequency.exponentialRampToValueAtTime(48, start + 0.12);
    volume.gain.setValueAtTime(0.35, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.17);
  } catch {
    // no sound or vibration here, and nothing depends on it
  }
}
