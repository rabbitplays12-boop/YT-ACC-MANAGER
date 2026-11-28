import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempStorePath = path.join(os.tmpdir(), `yt-cc-test-${Date.now()}.json`);
process.env.LOCAL_STORE_PATH = tempStorePath;
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
delete process.env.VERCEL;

const db = await import('./db.ts');

test.after(() => {
  if (fs.existsSync(tempStorePath)) {
    fs.unlinkSync(tempStorePath);
  }
});

test('upsertGoogleAccount, tabs, saved videos, drafts, and removal work end-to-end', async () => {
  const acc = await db.upsertGoogleAccount({
    googleSub: 'sub-test-1',
    displayName: 'Test Creator',
    email: 'creator@example.com',
    avatarUrl: 'https://example.com/avatar.png',
    channelId: 'UC_TEST_1',
    channelTitle: 'Test Channel',
  });

  assert.equal(acc.googleSub, 'sub-test-1');
  assert.equal((await db.getActiveAccountId()), acc.id);

  const tabs = await db.listTabsForAccount(acc.id);
  assert.equal(tabs.length, 1);

  const saved = await db.saveVideoForAccount({
    accountId: acc.id,
    videoId: 'M7lc1UVf-VE',
    url: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    title: 'Sample Video',
  });
  assert.equal(saved.videoId, 'M7lc1UVf-VE');

  const draft = await db.createCommentDraft({
    accountId: acc.id,
    videoId: 'M7lc1UVf-VE',
    content: 'Great breakdown!',
  });
  assert.equal(draft.content, 'Great breakdown!');

  const removed = await db.removeAccount(acc.id);
  assert.equal(removed, true);
  assert.equal((await db.listSavedVideos(acc.id)).length, 0);
  assert.equal((await db.listCommentDrafts(acc.id)).length, 0);
});

test('on Vercel without DATABASE_URL, db fails loudly with 503 configuration error', async () => {
  process.env.VERCEL = '1';
  try {
    await assert.rejects(
      () => db.listAccounts(),
      (err: Error & { status?: number }) => {
        assert.equal(err.status, 503);
        assert.match(err.message, /DATABASE_URL/);
        return true;
      },
    );
  } finally {
    delete process.env.VERCEL;
  }
});
