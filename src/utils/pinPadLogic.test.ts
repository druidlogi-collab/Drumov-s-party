import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPinBackspace,
  applyPinDigit,
  submitPinCandidate,
  type PinEntryState,
} from './pinPadLogic';
import { verifyOrganizerPin, verifyPredictionBookPin } from './revealLogic';

test('applyPinDigit unlocks immediately on valid 4-digit admin PIN', () => {
  let state: PinEntryState = { pin: '', hasError: false };
  let unlocked = false;

  for (const d of ['4', '0', '1']) {
    const res = applyPinDigit(state, d, (p) => verifyOrganizerPin(p));
    state = res.state;
    unlocked = res.unlocked;
    assert.equal(unlocked, false);
    assert.equal(state.hasError, false);
  }
  assert.equal(state.pin, '401');

  const finalRes = applyPinDigit(state, '0', (p) => verifyOrganizerPin(p));
  assert.equal(finalRes.unlocked, true);
  assert.equal(finalRes.state.hasError, false);
  assert.equal(finalRes.state.pin, '');
});

test('applyPinDigit clears wrong 4-digit PIN automatically and sets error so user does not erase manually', () => {
  let state: PinEntryState = { pin: '123', hasError: false };
  const wrongRes = applyPinDigit(state, '9', (p) => verifyOrganizerPin(p));

  assert.equal(wrongRes.unlocked, false);
  assert.equal(wrongRes.state.hasError, true);
  assert.equal(wrongRes.state.pin, '');

  // Starting a fresh entry clears the error banner immediately
  const retryRes = applyPinDigit(wrongRes.state, '4', (p) => verifyOrganizerPin(p));
  assert.equal(retryRes.unlocked, false);
  assert.equal(retryRes.state.hasError, false);
  assert.equal(retryRes.state.pin, '4');
});

test('submitPinCandidate clears partial/wrong PIN on error and verifies prediction book & admin PINs', () => {
  const verifyBook = (p: string) => verifyPredictionBookPin(p) || verifyOrganizerPin(p);

  const partialSubmit = submitPinCandidate({ pin: '15', hasError: false }, verifyBook);
  assert.equal(partialSubmit.unlocked, false);
  assert.equal(partialSubmit.state.hasError, true);
  assert.equal(partialSubmit.state.pin, '');

  const validBook = submitPinCandidate({ pin: '1501', hasError: false }, verifyBook);
  assert.equal(validBook.unlocked, true);
  assert.equal(validBook.state.hasError, false);

  const afterBackspace = applyPinBackspace({ pin: '15', hasError: true });
  assert.deepEqual(afterBackspace, { pin: '1', hasError: false });
});
