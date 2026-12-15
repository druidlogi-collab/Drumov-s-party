import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Static & structural security rule verification for the "Dirty Dozen" invariants
test('firestore.rules enforces all 8 pillars and Dirty Dozen guards', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');

  // 1. Default deny catch-all at top
  assert.ok(rules.includes('match /{document=**}'));
  assert.ok(rules.includes('allow read, write: if false;'));

  // 2. ID poisoning guard
  assert.ok(rules.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"));
  assert.ok(rules.includes('isValidId(questionnaireId)'));
  assert.ok(rules.includes('isValidId(mediaChunkId)'));
  assert.ok(rules.includes('isValidId(metaId)'));
  assert.ok(rules.includes('isValidId(deviceId)'));

  // 3. Party scope enforcement
  assert.ok(rules.includes("data.partyId == 'drumov_family_party_v1'"));

  // 4. Strict key allowlist (hasAll + hasOnly)
  assert.ok(rules.includes('data.keys().hasAll(['));
  assert.ok(rules.includes('data.keys().hasOnly(['));
  assert.ok(rules.includes('isValidPartyDevice(incoming())'));

  // 5. Query Enforcer on list
  assert.ok(rules.includes("allow list: if existing().partyId == 'drumov_family_party_v1';"));

  // 6. Update action guard with affectedKeys().hasOnly() and immutable fields
  assert.ok(rules.includes('incoming().diff(existing()).affectedKeys().hasOnly(['));
  assert.ok(rules.includes('incoming().ownerId == existing().ownerId'));
  assert.ok(rules.includes('incoming().createdAt == existing().createdAt'));
  assert.ok(rules.includes("'organizerConfigUpdatedAtIso'"));
  assert.ok(rules.includes("isOptionalString(data, 'organizerConfigUpdatedAtIso', 40)"));
  assert.ok(rules.includes("'createdAtIso',"));
  assert.ok(rules.includes("'updatedAtIso'"));
  assert.ok(rules.includes('data.chunkIndex <= 24'));
  assert.ok(rules.includes('data.totalChunks <= 24'));
  assert.ok(rules.includes('data.deletedIds.size() <= 1000'));
});
