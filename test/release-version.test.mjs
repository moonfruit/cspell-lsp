import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkVersion, nextVersion } from '../scripts/release-version.mjs';

test('start at patch zero when moving to a new CSpell major or minor', () => {
  assert.equal(nextVersion('2.0.0', '10.7.0'), '10.7.0');
  assert.equal(nextVersion('10.9.4', '10.10.2'), '10.10.0');
  assert.equal(nextVersion('10.10.1', '11.0.3'), '11.0.0');
});

test('advance the server patch independently of CSpell patch releases', () => {
  assert.equal(nextVersion('10.7.0', '10.7.0'), '10.7.1');
  assert.equal(nextVersion('10.7.1', '10.7.4'), '10.7.2');
  assert.equal(nextVersion('10.7.9', '10.7.1'), '10.7.10');
});

test('never calculate a stable version older than npm latest', () => {
  assert.throws(() => nextVersion('10.10.0', '10.9.5'), /older/);
  assert.throws(() => nextVersion('11.0.1', '10.9.5'), /older/);
});

test('require a pinned stable cspell-lib for calculation and publication', () => {
  for (const invalid of ['^10.7.0', '~10.7.0', '10.7', '10.7.0-beta.1', '10.07.0', undefined]) {
    assert.throws(() => nextVersion('10.7.0', invalid), /cspell-lib/);
    assert.throws(() => checkVersion('10.7.0', invalid), /cspell-lib/);
  }
  assert.throws(() => nextVersion('10.7.0-beta.1', '10.7.0'), /latest/);
});

test('check the release line for both latest and next', () => {
  checkVersion('10.7.1', '10.7.5');
  checkVersion('10.7.2-rc.1', '10.7.5');
  assert.throws(() => checkVersion('10.7.1', '10.8.1'), /must match/);
  assert.throws(() => checkVersion('11.7.2-rc.1', '10.7.1'), /must match/);
});
