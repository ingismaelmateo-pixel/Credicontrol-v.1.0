import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldShowUpdateToast } from './appVersion';

test('shouldShowUpdateToast blocks notifications in dev mode or first install', () => {
  assert.equal(
    shouldShowUpdateToast({
      isProd: false,
      hasController: true,
      currentBuildId: '1.0.0-a',
      remoteBuildId: '1.0.0-b',
      dismissedBuildId: null,
    }),
    false,
  );

  assert.equal(
    shouldShowUpdateToast({
      isProd: true,
      hasController: false,
      currentBuildId: '1.0.0-a',
      remoteBuildId: '1.0.0-b',
      dismissedBuildId: null,
    }),
    false,
  );
});

test('shouldShowUpdateToast blocks when buildIds match, are missing, or match dismissed build', () => {
  assert.equal(
    shouldShowUpdateToast({
      isProd: true,
      hasController: true,
      currentBuildId: '1.0.0-a',
      remoteBuildId: '1.0.0-a',
      dismissedBuildId: null,
    }),
    false,
  );

  assert.equal(
    shouldShowUpdateToast({
      isProd: true,
      hasController: true,
      currentBuildId: '1.0.0-a',
      remoteBuildId: null,
      dismissedBuildId: null,
    }),
    false,
  );

  assert.equal(
    shouldShowUpdateToast({
      isProd: true,
      hasController: true,
      currentBuildId: '1.0.0-a',
      remoteBuildId: '1.0.0-b',
      dismissedBuildId: '1.0.0-b',
    }),
    false,
  );
});

test('shouldShowUpdateToast allows prompt only for a genuinely newer undismissed production build', () => {
  assert.equal(
    shouldShowUpdateToast({
      isProd: true,
      hasController: true,
      currentBuildId: '1.0.0-a',
      remoteBuildId: '1.0.0-b',
      dismissedBuildId: '1.0.0-old',
    }),
    true,
  );
});
