import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractYouTubeId,
  hasCatalogAdminAccess,
  validateCatalogInput,
} from './catalogValidation.js';

test('playback validation accepts known YouTube URL forms only', () => {
  assert.equal(extractYouTubeId('https://www.youtube.com/watch?v=abcdefghijk'), 'abcdefghijk');
  assert.equal(extractYouTubeId('https://youtu.be/abcdefghijk'), 'abcdefghijk');
  assert.equal(extractYouTubeId('https://www.youtube.com/embed/abcdefghijk'), 'abcdefghijk');
  assert.equal(extractYouTubeId('https://example.test/abcdefghijk'), null);
  assert.equal(extractYouTubeId('https://youtube.com/watch?v=not'), null);
});

test('published videos require supported playback and reject injected fields', () => {
  assert.match(
    validateCatalogInput('videos', 'video-1', {
      title: 'Video', categoryId: 'gameplay', status: 'published',
      playbackUrl: 'https://example.test/video',
    }),
    /YouTube/,
  );
  assert.match(
    validateCatalogInput('videos', 'video-1', {
      title: 'Video', categoryId: 'gameplay', status: 'draft',
      playbackUrl: '', admin: true,
    }),
    /campos não permitidos/,
  );
});

test('admin operations require both the admin claim and the configured master UID', () => {
  assert.equal(hasCatalogAdminAccess({ uid: 'master', token: { admin: true } }, 'master'), true);
  assert.equal(hasCatalogAdminAccess({ uid: 'ordinary', token: { admin: true } }, 'master'), false);
  assert.equal(hasCatalogAdminAccess({ uid: 'master', token: { admin: false } }, 'master'), false);
  assert.equal(hasCatalogAdminAccess({ uid: 'manager', token: { liveManager: true } }, 'master'), false);
  assert.equal(hasCatalogAdminAccess(null, 'master'), false);
});
