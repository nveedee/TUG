import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import type { SoundName } from '../game/types/game.types';

/* Selected original WAVs from assets/AUDIO (no procedural audio). */
const SOURCES: Record<SoundName, number[]> = {
  grab: [require('../../assets/sounds/pickup.wav')],
  release: [require('../../assets/sounds/release.wav')],
  connect: [require('../../assets/sounds/connect.wav')],
  match: [require('../../assets/sounds/match.wav')],
  matchBig: [require('../../assets/sounds/match-big.wav')],
  matchGreat: [require('../../assets/sounds/match-big.wav')],
  combo: [require('../../assets/sounds/match.wav')],
  gameover: [],
  click: [],
  grow: [],
};

const VOLUME: Record<SoundName, number> = {
  grab: 0.10,
  release: 0.13,
  connect: 0.14,
  match: 0.25,
  matchBig: 0.28,
  matchGreat: 0.28,
  combo: 0.25,
  gameover: 0,
  click: 0,
  grow: 0,
};

const MATCH_SOUNDS = new Set<SoundName>(['match', 'matchBig', 'matchGreat', 'combo']);
const SOUND_DURATION_MS: Record<SoundName, number> = {
  grab: 100,
  release: 130,
  connect: 115,
  match: 180,
  matchBig: 240,
  matchGreat: 240,
  combo: 180,
  gameover: 0,
  click: 0,
  grow: 0,
};
/** Minimum time between repeated events of the same type. */
const MIN_GAP_MS = 85;
const MATCH_SUPPRESSION_MS = 190;

interface ActiveVoice {
  player: AudioPlayer;
  until: number;
  match: boolean;
}

class AudioServiceImpl {
  private players = new Map<SoundName, AudioPlayer[]>();
  private cursor = new Map<SoundName, number>();
  private lastPlay = new Map<SoundName, number>();
  private activeVoices: ActiveVoice[] = [];
  private matchUntil = 0;
  private enabled = true;
  private initialised = false;

  init(): void {
    if (this.initialised) return;
    this.initialised = true;
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    (Object.keys(SOURCES) as SoundName[]).forEach((name) => {
      const voices: AudioPlayer[] = [];
      for (const source of SOURCES[name]) {
        try {
          const p = createAudioPlayer(source);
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
    this.activeVoices = this.activeVoices.filter((voice) => voice.until > now);
    const isMatch = MATCH_SOUNDS.has(name);
    if (name === 'connect' && now < this.matchUntil) return;
    if (!isMatch && this.activeVoices.length >= 2) return;
    const voices = this.players.get(name);
    if (!voices || voices.length === 0) return;
    if (isMatch) {
      for (const voice of this.activeVoices) {
        if (!voice.match) {
          try {
            voice.player.pause();
          } catch {
            // ignore playback errors
          }
        }
      }
      this.activeVoices = this.activeVoices.filter((voice) => voice.match);
      this.matchUntil = now + MATCH_SUPPRESSION_MS;
    }
    this.lastPlay.set(name, now);
    const i = this.cursor.get(name) ?? 0;
    this.cursor.set(name, (i + 1) % voices.length);
    const p = voices[i];
    try {
      p.seekTo(0).catch(() => {});
      p.play();
      this.activeVoices.push({ player: p, until: now + SOUND_DURATION_MS[name], match: isMatch });
    } catch {
      // ignore playback errors (e.g. web autoplay policy)
    }
  }
}

export const AudioService = new AudioServiceImpl();
