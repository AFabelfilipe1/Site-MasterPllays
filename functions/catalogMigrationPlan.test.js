import assert from 'node:assert/strict';
import test from 'node:test';
import { createCatalogMigrationPlan, validateCatalogDocument } from './catalogMigrationPlan.js';

const categories = [
  { id: 'gameplay', label: 'Gameplay', legacyCategory: 'Games', subcategories: ['Minecraft', 'GTA'] },
  { id: 'vlogs', label: 'Vlogs', subcategories: ['Rotina'] },
];

test('migration preserves stable IDs and makes missing playback a draft', () => {
  const plan = createCatalogMigrationPlan({
    categories,
    videos: [
      { id: 'old-1', title: 'Playable', youtubeId: 'abcdefghijk', category: 'Games', subcategory: 'Minecraft', thumbnail: 'https://img.test/1.jpg' },
      { id: 'old-2', title: 'No playback', category: 'Vlogs', thumbnail: 'https://img.test/2.jpg' },
    ],
    playlists: [{ id: 'list-1', name: 'List', category: 'Games', subcategory: 'Minecraft', thumbnail: 'https://img.test/list.jpg', videoIds: ['old-1', 'old-2'] }],
    migratedAt: 123,
  });

  assert.equal(plan.collections.videos[0].id, 'old-1');
  assert.equal(plan.collections.videos[0].status, 'published');
  assert.equal(plan.collections.videos[1].status, 'draft');
  assert.equal(plan.collections.playlists[0].id, 'list-1');
  assert.equal(plan.collections.videos[0].playlistIds[0], 'list-1');
  assert.equal(plan.collections.playlists[0].status, 'draft');
  assert.equal(plan.summary.seasons, 0);
  assert.equal(plan.summary.episodes, 0);
});

test('migration retains season and episode relationships without duplicating videos', () => {
  const plan = createCatalogMigrationPlan({
    categories,
    videos: [{ id: 'v1', title: 'Ep', youtubeId: 'abcdefghijk', category: 'Games', thumbnail: 'https://img.test/1.jpg' }],
    playlists: [{
      id: 'p1', name: 'Series', category: 'Games', thumbnail: 'https://img.test/p.jpg',
      videoIds: ['v1'], seasons: [{ id: 's1', title: 'Season', order: 0, episodeIds: ['v1'] }],
    }],
    migratedAt: 123,
  });

  assert.equal(plan.collections.videos.length, 1);
  assert.equal(plan.collections.seasons[0].id, 's1');
  assert.equal(plan.collections.episodes[0].videoId, 'v1');
  assert.equal(plan.collections.episodes[0].seasonId, 's1');
  assert.deepEqual(plan.collections.videos[0].playlistIds, ['p1']);
});

test('planning is repeatable and records duplicate IDs without deduplicating silently', () => {
  const input = {
    categories,
    videos: [
      { id: 'same', title: 'First', category: 'Games', thumbnail: 'https://img.test/1.jpg' },
      { id: 'same', title: 'Second', category: 'Games', thumbnail: 'https://img.test/2.jpg' },
    ],
    playlists: [],
    migratedAt: 456,
  };
  const first = createCatalogMigrationPlan(input);
  const second = createCatalogMigrationPlan(input);
  assert.deepEqual(first, second);
  assert.ok(first.issues.some((issue) => issue.code === 'duplicate-id' && issue.id === 'same'));
});

test('publication validators reject invalid playback and episode references', () => {
  assert.equal(validateCatalogDocument({
    id: 'bad', title: 'Bad', status: 'published', youtubeId: 'invalid',
    playbackUrl: 'https://example.test/video', playbackValidated: true,
  }, 'videos').valid, false);
  assert.equal(validateCatalogDocument({
    id: 'episode', playlistId: 'p', seasonId: 's',
  }, 'episodes').valid, false);
});
