import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advancePlaybackTick,
  clampSeek,
  createInitialPlaybackState,
  cycleRepeatMode,
  formatPlaybackTime,
  seekByOffset,
  skipTrack,
} from './mediaEngine';

test('formats playback time cleanly', () => {
  assert.equal(formatPlaybackTime(0), '0:00');
  assert.equal(formatPlaybackTime(65), '1:05');
  assert.equal(formatPlaybackTime(-4), '0:00');
});

test('seeks forward and backward within track bounds', () => {
  const state = createInitialPlaybackState();
  assert.equal(seekByOffset(state, 10).positionSec, 52);
  assert.equal(seekByOffset(state, -10).positionSec, 32);
  assert.equal(seekByOffset(state, -999).positionSec, 0);
  assert.equal(clampSeek(999, 214), 214);
});

test('skip prev restarts current track when past 3 seconds and goes back otherwise', () => {
  const mid = { ...createInitialPlaybackState(), currentIndex: 1, positionSec: 20 };
  const restarted = skipTrack(mid, 'prev');
  assert.equal(restarted.currentIndex, 1);
  assert.equal(restarted.positionSec, 0);

  const prevTrack = skipTrack(restarted, 'prev');
  assert.equal(prevTrack.currentIndex, 0);
  assert.equal(prevTrack.positionSec, 0);
});

test('skip next wraps cleanly and supports deterministic shuffle', () => {
  const last = { ...createInitialPlaybackState(), currentIndex: 3, positionSec: 12 };
  assert.equal(skipTrack(last, 'next').currentIndex, 0);

  const shuffled = { ...createInitialPlaybackState(), shuffle: true, currentIndex: 0 };
  const res = skipTrack(shuffled, 'next', 0.5);
  assert.notEqual(res.currentIndex, 0);
});

test('advancePlaybackTick respects repeat one and stops cleanly at end', () => {
  const one = {
    ...createInitialPlaybackState(),
    isPlaying: true,
    repeat: 'one' as const,
    positionSec: 213.5,
  };
  assert.equal(advancePlaybackTick(one, 1).positionSec, 0);
  assert.equal(cycleRepeatMode('off'), 'all');
  assert.equal(cycleRepeatMode('all'), 'one');
  assert.equal(cycleRepeatMode('one'), 'off');

  const end = {
    ...createInitialPlaybackState(),
    currentIndex: 3,
    isPlaying: true,
    positionSec: 271.5,
  };
  assert.equal(advancePlaybackTick(end, 1).isPlaying, false);
});
