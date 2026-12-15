import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DAILY_CLEANUP_INTERVAL_MS,
  ORPHAN_MEDIA_GRACE_MS,
  STALE_DEVICE_GRACE_MS,
  STALE_TMP_GRACE_MS,
  collectReferencedMediaBasenames,
  deleteSpecificOrphanMediaFiles,
  isJunkTempFileName,
  isTempChatAttachmentInAistudioDir,
  pruneStaleDeviceRecords,
  runCarefulDailyCleanup,
  shouldRunDailyCleanup,
} from './dailyCleanup';

test('shouldRunDailyCleanup respects 24-hour interval', () => {
  const now = Date.UTC(2026, 11, 9, 10, 0, 0);
  assert.equal(shouldRunDailyCleanup(undefined, now), true);
  assert.equal(shouldRunDailyCleanup('invalid-date', now), true);

  const twentyThreeHoursAgo = new Date(now - 23 * 60 * 60 * 1000).toISOString();
  assert.equal(shouldRunDailyCleanup(twentyThreeHoursAgo, now, DAILY_CLEANUP_INTERVAL_MS), false);

  const twentyFourHoursAgo = new Date(now - DAILY_CLEANUP_INTERVAL_MS).toISOString();
  assert.equal(shouldRunDailyCleanup(twentyFourHoursAgo, now, DAILY_CLEANUP_INTERVAL_MS), true);
});

test('isJunkTempFileName flags only real temp/junk files and preserves important backups', () => {
  assert.equal(isJunkTempFileName('.DS_Store'), true);
  assert.equal(isJunkTempFileName('party-history-store.tmp.json'), true);
  assert.equal(isJunkTempFileName('debug.log'), true);
  assert.equal(isJunkTempFileName('old.bak'), true);

  assert.equal(isJunkTempFileName('party-history-store.json'), false);
  assert.equal(isJunkTempFileName('party-history-store.backup.json'), false);
  assert.equal(isJunkTempFileName('party-history-backup.json'), false);
  assert.equal(isJunkTempFileName('daily-cleanup-state.json'), false);
  assert.equal(isJunkTempFileName('firebase-applet-config.json'), false);
  assert.equal(isJunkTempFileName('reveal_video.mp4'), false);

  assert.equal(
    isTempChatAttachmentInAistudioDir('Image_December_10__2026_-_11_41AM_731bcaa2'),
    true
  );
  assert.equal(
    isTempChatAttachmentInAistudioDir('Screenshot_20261210-123502_f591f79b.png'),
    true
  );
  assert.equal(isTempChatAttachmentInAistudioDir('papa_3d_pixar_char.jpg'), false);
  assert.equal(isTempChatAttachmentInAistudioDir('mama_3d_pixar_char.jpg'), false);
  assert.equal(
    isTempChatAttachmentInAistudioDir('1796982354935_ef8550a4.jpg'),
    false
  );
});

test('pruneStaleDeviceRecords removes empty or deleted-questionnaire devices older than 24h while keeping active guests', () => {
  const now = Date.UTC(2026, 11, 9, 10, 0, 0);
  const oldIso = new Date(now - STALE_DEVICE_GRACE_MS - 60_000).toISOString();
  const recentIso = new Date(now - 30 * 60 * 1000).toISOString();

  const activeIds = new Set(['q_active_1']);
  const { devices, removedIds } = pruneStaleDeviceRecords(
    {
      dev_active: {
        deviceId: 'dev_active',
        hasCompletedQuestionnaire: true,
        hasLearnedGender: true,
        participantName: 'Виктор и Нина',
        questionnaireId: 'q_active_1',
        updatedAtIso: oldIso,
      },
      dev_empty_recent: {
        deviceId: 'dev_empty_recent',
        hasCompletedQuestionnaire: false,
        hasLearnedGender: false,
        updatedAtIso: recentIso,
      },
      dev_empty_stale: {
        deviceId: 'dev_empty_stale',
        hasCompletedQuestionnaire: false,
        hasLearnedGender: false,
        updatedAtIso: oldIso,
      },
      dev_deleted_q: {
        deviceId: 'dev_deleted_q',
        hasCompletedQuestionnaire: true,
        hasLearnedGender: true,
        participantName: 'Тест',
        questionnaireId: 'q_deleted_999',
        updatedAtIso: oldIso,
      },
    },
    activeIds,
    now,
    STALE_DEVICE_GRACE_MS
  );

  assert.deepEqual(Object.keys(devices).sort(), ['dev_active', 'dev_empty_recent']);
  assert.deepEqual(removedIds.sort(), ['dev_deleted_q', 'dev_empty_stale']);
});

test('runCarefulDailyCleanup removes stale junk and old unreferenced media, preserves active & recent files, and runs once per 24h', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'drumov-cleanup-test-'));
  try {
    const dataDir = path.join(tmpRoot, 'data');
    const publicAssetsDir = path.join(tmpRoot, 'public', 'assets');
    const publicVignettesDir = path.join(publicAssetsDir, 'vignettes');
    const vaultVignettesDir = path.join(dataDir, 'vignettes-vault');
    const stateFilePath = path.join(dataDir, 'daily-cleanup-state.json');

    fs.mkdirSync(publicVignettesDir, { recursive: true });
    fs.mkdirSync(vaultVignettesDir, { recursive: true });

    const nowMs = Date.UTC(2026, 11, 9, 12, 0, 0);
    const oldTime = new Date(nowMs - ORPHAN_MEDIA_GRACE_MS - 5000);
    const recentTime = new Date(nowMs - 5 * 60 * 1000);

    // Protected files
    const storeFile = path.join(dataDir, 'party-history-store.json');
    const backupFile = path.join(dataDir, 'party-history-store.backup.json');
    const activePhoto = path.join(publicVignettesDir, 'active_photo.jpg');
    const activeVaultPhoto = path.join(vaultVignettesDir, 'active_photo.jpg');
    const recentOrphanVideo = path.join(publicVignettesDir, 'just_uploaded_live.mp4');

    // Stale junk & old orphans to be cleaned
    const staleTmpFile = path.join(dataDir, 'party-history-store.tmp.json');
    const dsStoreFile = path.join(tmpRoot, '.DS_Store');
    const oldOrphanPublic = path.join(publicVignettesDir, 'old_orphan_live.mp4');
    const oldOrphanVault = path.join(vaultVignettesDir, 'old_orphan_live.mp4');

    for (const file of [
      storeFile,
      backupFile,
      activePhoto,
      activeVaultPhoto,
      recentOrphanVideo,
      staleTmpFile,
      dsStoreFile,
      oldOrphanPublic,
      oldOrphanVault,
    ]) {
      fs.writeFileSync(file, 'test-content');
    }

    fs.utimesSync(activePhoto, oldTime, oldTime);
    fs.utimesSync(activeVaultPhoto, oldTime, oldTime);
    fs.utimesSync(oldOrphanPublic, oldTime, oldTime);
    fs.utimesSync(oldOrphanVault, oldTime, oldTime);
    fs.utimesSync(staleTmpFile, oldTime, oldTime);
    fs.utimesSync(recentOrphanVideo, recentTime, recentTime);

    const firstRun = runCarefulDailyCleanup({
      rootDir: tmpRoot,
      dataDir,
      publicAssetsDir,
      publicVignettesDir,
      vaultVignettesDir,
      stateFilePath,
      activeQuestionnaires: [
        {
          id: 'q_active_1',
          guestPhotoDataUrl: '/assets/vignettes/active_photo.jpg',
        },
      ],
      devices: {
        d_stale: { hasCompletedQuestionnaire: false, updatedAtIso: oldTime.toISOString() },
        d_keep: {
          hasCompletedQuestionnaire: true,
          questionnaireId: 'q_active_1',
          updatedAtIso: oldTime.toISOString(),
        },
      },
      nowMs,
    });

    assert.equal(firstRun.skipped, false);
    assert.deepEqual(firstRun.removedDeviceIds, ['d_stale']);
    assert.equal(fs.existsSync(storeFile), true);
    assert.equal(fs.existsSync(backupFile), true);
    assert.equal(fs.existsSync(activePhoto), true);
    assert.equal(fs.existsSync(activeVaultPhoto), true);
    assert.equal(fs.existsSync(recentOrphanVideo), true);

    assert.equal(fs.existsSync(staleTmpFile), false);
    assert.equal(fs.existsSync(dsStoreFile), false);
    assert.equal(fs.existsSync(oldOrphanPublic), false);
    assert.equal(fs.existsSync(oldOrphanVault), false);

    // Second run 1 hour later must be skipped cleanly
    const secondRun = runCarefulDailyCleanup({
      rootDir: tmpRoot,
      dataDir,
      publicAssetsDir,
      publicVignettesDir,
      vaultVignettesDir,
      stateFilePath,
      activeQuestionnaires: [{ id: 'q_active_1', guestPhotoDataUrl: '/assets/vignettes/active_photo.jpg' }],
      nowMs: nowMs + STALE_TMP_GRACE_MS,
    });
    assert.equal(secondRun.skipped, true);

    // deleteSpecificOrphanMediaFiles deletes unreferenced file immediately while protecting shared files
    const removedImmediate = deleteSpecificOrphanMediaFiles(
      ['/assets/vignettes/just_uploaded_live.mp4', '/assets/vignettes/active_photo.jpg'],
      [{ id: 'q_active_1', guestPhotoDataUrl: '/assets/vignettes/active_photo.jpg' }],
      [],
      publicVignettesDir,
      vaultVignettesDir
    );
    assert.equal(removedImmediate.length, 1);
    assert.equal(fs.existsSync(recentOrphanVideo), false);
    assert.equal(fs.existsSync(activePhoto), true);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('collectReferencedMediaBasenames extracts basenames and ignores data/blob URLs', () => {
  const set = collectReferencedMediaBasenames(
    [
      {
        guestPhotoDataUrl: '/assets/vignettes/photo_1.jpg?v=2',
        voiceWishDataUrl: 'data:video/mp4;base64,AAAA',
      },
    ],
    ['protected_fallback.mp4']
  );
  assert.equal(set.has('photo_1.jpg'), true);
  assert.equal(set.has('protected_fallback.mp4'), true);
  assert.equal(set.size, 2);
});
