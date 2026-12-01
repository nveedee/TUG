import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import type { SoundName } from '../game/types/game.types';

/* All sounds are synthesized by scripts/generate-assets.py (no third-party audio). */
const SOURCES: Record<SoundName, number> = {
  grab: require('../../assets/sounds/grab.wav'),
  release: require('../../assets/sounds/release.wav'),
  connect: require('../../assets/sounds/connect.wav'),
  match: require('../../assets/sounds/match.wav'),
  matchBig: require('../../assets/sounds/match-big.wav'),
  matchGreat: require('../../assets/sounds/match-great.wav'),
  combo: require('../../assets/sounds/combo.wav'),
  gameover: require('../../assets/sounds/gameover.wav'),
  click: require('../../assets/sounds/click.wav'),
  grow: require('../../assets/sounds/grow.wav'),
};

const VOLUME: Record<SoundName, number> = {
  grab: 0.5,
  release: 0.4,
  connect: 0.45,
  match: 0.7,
  matchBig: 0.72,
  matchGreat: 0.78,
  combo: 0.75,
  gameover: 0.7,
  click: 0.5,
  grow: 0.4,
};

/** Voices per sound so quick repeats can overlap. */
const VOICES: Partial<Record<SoundName, number>> = { grab: 2, release: 2, match: 2, matchBig: 2, click: 2, grow: 3 };

/** Minimum time between two plays of the same sound (ms). */
const MIN_GAP_MS = 45;

class AudioServiceImpl {
  private players = new Map<SoundName, AudioPlayer[]>();
  private cursor = new Map<SoundName, number>();
  private lastPlay = new Map<SoundName, number>();
  private enabled = true;
  private initialised = false;

  init(): void {
    if (this.initialised) return;
    this.initialised = true;
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    (Object.keys(SOURCES) as SoundName[]).forEach((name) => {
      const voices: AudioPlayer[] = [];
      for (let i = 0; i < (VOICES[name] ?? 1); i++) {
        try {
          const p = createAudioPlayer(SOURCES[name]);
          p.volume = VOLUME[name];
          voices.push(p);
        } catch {
          // audio unavailable – game stays silent
        }
      }
      this.players.set(name, voices);
      this.cursor.set(name, 0);
    });
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  /**
   * Re-asserts the audio session. Safe to call on game start and whenever the
   * app returns from the background (Android sometimes drops the mode).
   * Never throws – audio is best effort.
   */
  ensureAudioMode(): void {
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }

  play(name: SoundName): void {
    if (!this.enabled) return;
    if (!this.initialised) this.init();
    const now = Date.now();
    if (now - (this.lastPlay.get(name) ?? 0) < MIN_GAP_MS) return;
    this.lastPlay.set(name, now);
    const voices = this.players.get(name);
    if (!voices || voices.length === 0) return;
    const i = this.cursor.get(name) ?? 0;
    this.cursor.set(name, (i + 1) % voices.length);
    const p = voices[i];
    try {
      p.seekTo(0).catch(() => {});
      p.play();
    } catch {
      // ignore playback errors (e.g. web autoplay policy)
    }
  }
}

export const AudioService = new AudioServiceImpl();
