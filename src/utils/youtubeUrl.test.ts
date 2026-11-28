import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractYouTubeVideoId,
  parseBrowserBarInput,
  pushTabHistory,
  goBackTab,
  goForwardTab,
  formatRouteAddress,
} from './youtubeUrl';
import type { WorkspaceTab } from '../types';

test('extractYouTubeVideoId handles watch, short, shorts, embed, and raw IDs', () => {
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('youtube.com/shorts/abc123DEF45'), 'abc123DEF45');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/embed/xyz987UVW12'), 'xyz987UVW12');
  assert.equal(extractYouTubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://example.com/not-youtube'), null);
  assert.equal(extractYouTubeVideoId('   '), null);
});

test('parseBrowserBarInput routes URLs, internal yt:// schemes, and search queries', () => {
  assert.deepEqual(parseBrowserBarInput(''), { section: 'home' });
  assert.deepEqual(parseBrowserBarInput('https://youtu.be/dQw4w9WgXcQ'), {
    section: 'watch',
    videoId: 'dQw4w9WgXcQ',
  });
  assert.deepEqual(parseBrowserBarInput('yt://studio'), { section: 'studio' });
  assert.deepEqual(parseBrowserBarInput('yt://search?q=lofi%20beats'), {
    section: 'search',
    query: 'lofi beats',
  });
  assert.deepEqual(parseBrowserBarInput('typescript tutorial'), {
    section: 'search',
    query: 'typescript tutorial',
  });
});

test('tab history supports push, back, forward, and branch truncation', () => {
  const initial: WorkspaceTab = {
    id: 'tab-1',
    accountId: 'acc-1',
    title: 'Home',
    route: { section: 'home' },
    history: [{ route: { section: 'home' }, title: 'Home', address: 'yt://home' }],
    historyIndex: 0,
    isActive: true,
    sortOrder: 0,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const step1 = pushTabHistory(initial, { section: 'search', query: 'nextjs' });
  assert.equal(step1.historyIndex, 1);
  assert.equal(step1.title, 'Search: nextjs');

  const step2 = pushTabHistory(step1, { section: 'watch', videoId: 'dQw4w9WgXcQ' }, 'Test Video');
  assert.equal(step2.historyIndex, 2);
  assert.equal(formatRouteAddress(step2.route), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');

  const back1 = goBackTab(step2);
  assert.equal(back1.historyIndex, 1);
  assert.equal(back1.route.section, 'search');

  const fwd1 = goForwardTab(back1);
  assert.equal(fwd1.historyIndex, 2);
  assert.equal(fwd1.route.videoId, 'dQw4w9WgXcQ');

  // Navigating from a back-step truncates forward history
  const branched = pushTabHistory(back1, { section: 'studio' });
  assert.equal(branched.history.length, 3);
  assert.equal(branched.historyIndex, 2);
  assert.equal(branched.route.section, 'studio');
});
