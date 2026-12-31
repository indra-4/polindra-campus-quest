const AUDIO_SETTINGS_KEY = 'polindra-campus-quest-audio-v2';

export interface AudioSettings {
  bgmMuted: boolean;
  sfxMuted: boolean;
  bgmVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  bgmMuted: false,
  sfxMuted: false,
  bgmVolume: 0.65,
  sfxVolume: 0.85,
};

let audioCtx: AudioContext | null = null;
let bgmTimer: number | null = null;
let bgmStep = 0;
let lastStepAt = 0;
let settings: AudioSettings = loadSettings();

function loadSettings(): AudioSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_AUDIO_SETTINGS };
  try {
    const raw = window.localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AudioSettings>;
      return {
        bgmMuted: Boolean(parsed.bgmMuted),
        sfxMuted: Boolean(parsed.sfxMuted),
        bgmVolume:
          typeof parsed.bgmVolume === 'number'
            ? Math.min(1, Math.max(0, parsed.bgmVolume))
            : DEFAULT_AUDIO_SETTINGS.bgmVolume,
        sfxVolume:
          typeof parsed.sfxVolume === 'number'
            ? Math.min(1, Math.max(0, parsed.sfxVolume))
            : DEFAULT_AUDIO_SETTINGS.sfxVolume,
      };
    }
    const legacyMuted = window.localStorage.getItem('polindra-campus-quest-muted-v1') === 'true';
    return { ...DEFAULT_AUDIO_SETTINGS, bgmMuted: legacyMuted, sfxMuted: legacyMuted };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

function saveSettings(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Abaikan bila storage tidak tersedia.
  }
}

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    audioCtx = new AudioCtor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {
      // Abaikan jika browser menunggu gesture pengguna.
    });
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
  delaySec: number = 0,
  channel: 'bgm' | 'sfx' = 'sfx',
): void {
  const isChannelMuted = channel === 'bgm' ? settings.bgmMuted : settings.sfxMuted;
  const vol = channel === 'bgm' ? settings.bgmVolume : settings.sfxVolume;
  if (isChannelMuted || vol <= 0.001) return;

  const ctx = ensureContext();
  if (!ctx) return;

  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  const scaledPeak = Math.max(0.0002, gainPeak * vol);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(scaledPeak, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

// Melodi pentatonik santai ala cozy RPG.
const BGM_MELODY: Array<number | null> = [
  523.25, null, 659.25, 587.33, 523.25, null, 392.0, null,
  440.0, null, 523.25, null, 493.88, null, 392.0, null,
  523.25, null, 659.25, 783.99, 659.25, null, 587.33, null,
  523.25, null, 440.0, 392.0, 523.25, null, null, null,
];

const BGM_BASS = [261.63, 220.0, 174.61, 196.0];

export function getAudioSettings(): AudioSettings {
  return { ...settings };
}

export function isAudioMuted(): boolean {
  return settings.bgmMuted && settings.sfxMuted;
}

export function startBgm(): void {
  if (settings.bgmMuted || bgmTimer !== null) return;
  const ctx = ensureContext();
  if (!ctx) return;

  bgmTimer = window.setInterval(() => {
    if (settings.bgmMuted || !audioCtx || audioCtx.state !== 'running') return;

    const note = BGM_MELODY[bgmStep % BGM_MELODY.length];
    if (note) {
      playTone(note, 0.45, 0.05, 'triangle', 0, 'bgm');
    }

    if (bgmStep % 8 === 0) {
      const bassNote = BGM_BASS[Math.floor(bgmStep / 8) % BGM_BASS.length]!;
      playTone(bassNote, 2.2, 0.035, 'sine', 0, 'bgm');
    }

    bgmStep = (bgmStep + 1) % BGM_MELODY.length;
  }, 420);
}

export function stopBgm(): void {
  if (bgmTimer !== null) {
    window.clearInterval(bgmTimer);
    bgmTimer = null;
  }
}

export function setBgmMuted(muted: boolean): AudioSettings {
  settings = { ...settings, bgmMuted: muted };
  saveSettings();
  if (muted) stopBgm();
  else startBgm();
  return getAudioSettings();
}

export function setSfxMuted(muted: boolean): AudioSettings {
  settings = { ...settings, sfxMuted: muted };
  saveSettings();
  if (!muted) playClickSound();
  return getAudioSettings();
}

export function setBgmVolume(volume: number): AudioSettings {
  const clamped = Math.min(1, Math.max(0, volume));
  settings = { ...settings, bgmVolume: clamped, bgmMuted: clamped <= 0.001 };
  saveSettings();
  if (settings.bgmMuted) stopBgm();
  else startBgm();
  return getAudioSettings();
}

export function setSfxVolume(volume: number): AudioSettings {
  const clamped = Math.min(1, Math.max(0, volume));
  settings = { ...settings, sfxVolume: clamped, sfxMuted: clamped <= 0.001 };
  saveSettings();
  return getAudioSettings();
}

export function toggleAudioMute(): boolean {
  const nextMute = !isAudioMuted();
  settings = { ...settings, bgmMuted: nextMute, sfxMuted: nextMute };
  saveSettings();
  if (nextMute) stopBgm();
  else {
    startBgm();
    playClickSound();
  }
  return nextMute;
}

export function playStepSound(): void {
  if (settings.sfxMuted) return;
  const now = performance.now();
  if (now - lastStepAt < 260) return;
  lastStepAt = now;
  const freq = 140 + Math.random() * 45;
  playTone(freq, 0.055, 0.028, 'triangle', 0, 'sfx');
}

export function playClickSound(): void {
  playTone(540, 0.08, 0.055, 'triangle', 0, 'sfx');
}

export function playCollectSound(): void {
  playTone(659.25, 0.11, 0.065, 'triangle', 0, 'sfx');
  playTone(880.0, 0.18, 0.07, 'triangle', 0.07, 'sfx');
}

export function playCorrectSound(): void {
  playTone(523.25, 0.14, 0.068, 'triangle', 0, 'sfx');
  playTone(659.25, 0.16, 0.068, 'triangle', 0.09, 'sfx');
  playTone(783.99, 0.28, 0.075, 'triangle', 0.18, 'sfx');
}

export function playWrongSound(): void {
  playTone(240, 0.16, 0.06, 'sawtooth', 0, 'sfx');
  playTone(190, 0.24, 0.05, 'triangle', 0.1, 'sfx');
}

export function playQuestCompleteSound(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    playTone(n, 0.26, 0.075, 'triangle', idx * 0.09, 'sfx');
  });
}

export function playCertificateSound(): void {
  const chord = [523.25, 659.25, 783.99, 987.77, 1046.5];
  chord.forEach((n, idx) => {
    playTone(n, 0.55, 0.065, 'triangle', idx * 0.08, 'sfx');
  });
}
