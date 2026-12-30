export interface MediaTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  sampleRate: string;
  objectUrl?: string;
  sourceLabel?: string;
}

export type RepeatMode = 'off' | 'all' | 'one';

export interface PlaybackState {
  tracks: MediaTrack[];
  currentIndex: number;
  isPlaying: boolean;
  positionSec: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
}

export const INITIAL_TRACKS: MediaTrack[] = [
  {
    id: 'trk-1',
    title: 'Clear Horizon',
    artist: 'Northline Sessions',
    album: 'Spatial Acoustic Demo',
    durationSec: 214,
    sampleRate: '48 kHz · 24-bit',
  },
  {
    id: 'trk-2',
    title: 'Midnight Glass',
    artist: 'Kira Sato',
    album: 'Quiet Frequency',
    durationSec: 248,
    sampleRate: '48 kHz · 24-bit',
  },
  {
    id: 'trk-3',
    title: 'Studio Drift',
    artist: 'Harbor & Co.',
    album: 'Late Tape Vol. 2',
    durationSec: 186,
    sampleRate: '44.1 kHz · 16-bit',
  },
  {
    id: 'trk-4',
    title: 'Silver Rain',
    artist: 'Emil Lind',
    album: 'Nordic Ambient',
    durationSec: 272,
    sampleRate: '96 kHz · 24-bit',
  },
];

export function createInitialPlaybackState(): PlaybackState {
  return {
    tracks: INITIAL_TRACKS,
    currentIndex: 0,
    isPlaying: false,
    positionSec: 42,
    volume: 68,
    muted: false,
    shuffle: false,
    repeat: 'off',
  };
}

export function createEmptyPlaybackState(): PlaybackState {
  return {
    tracks: [],
    currentIndex: 0,
    isPlaying: false,
    positionSec: 0,
    volume: 75,
    muted: false,
    shuffle: false,
    repeat: 'off',
  };
}

export function formatPlaybackTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function clampSeek(positionSec: number, durationSec: number): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return 0;
  if (!Number.isFinite(positionSec)) return 0;
  return Math.max(0, Math.min(durationSec, Math.round(positionSec)));
}

export function seekByOffset(state: PlaybackState, deltaSec: number): PlaybackState {
  const track = state.tracks[state.currentIndex];
  if (!track) return state;
  return {
    ...state,
    positionSec: clampSeek(state.positionSec + deltaSec, track.durationSec),
  };
}

export function skipTrack(
  state: PlaybackState,
  direction: 'next' | 'prev',
  randomValue: number = Math.random()
): PlaybackState {
  const total = state.tracks.length;
  if (total === 0) return state;

  // Classic media UX: pressing Skip Back after 3s restarts the current track first
  if (direction === 'prev' && state.positionSec > 3) {
    return { ...state, positionSec: 0 };
  }

  let nextIndex = state.currentIndex;
  if (state.shuffle && total > 1) {
    const offset = 1 + Math.floor(Math.max(0, Math.min(0.9999, randomValue)) * (total - 1));
    nextIndex = (state.currentIndex + offset) % total;
  } else if (direction === 'next') {
    nextIndex = (state.currentIndex + 1) % total;
  } else {
    nextIndex = (state.currentIndex - 1 + total) % total;
  }

  return {
    ...state,
    currentIndex: nextIndex,
    positionSec: 0,
  };
}

export function advancePlaybackTick(state: PlaybackState, stepSec: number = 1): PlaybackState {
  if (!state.isPlaying) return state;
  const track = state.tracks[state.currentIndex];
  if (!track) return { ...state, isPlaying: false };

  const nextPos = state.positionSec + stepSec;
  if (nextPos < track.durationSec) {
    return { ...state, positionSec: nextPos };
  }

  if (state.repeat === 'one') {
    return { ...state, positionSec: 0 };
  }

  if (state.repeat === 'all' || state.shuffle) {
    return skipTrack({ ...state, positionSec: 0 }, 'next');
  }

  if (state.currentIndex < state.tracks.length - 1) {
    return { ...state, currentIndex: state.currentIndex + 1, positionSec: 0 };
  }

  return { ...state, positionSec: track.durationSec, isPlaying: false };
}

export function cycleRepeatMode(mode: RepeatMode): RepeatMode {
  if (mode === 'off') return 'all';
  if (mode === 'all') return 'one';
  return 'off';
}
