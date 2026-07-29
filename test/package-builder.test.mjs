import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDirection, normalizeRecords, normalizeSpeedLimit } from '../scripts/build-camera-packages.mjs';

test('normalizza direzione e limiti', () => {
  assert.equal(normalizeDirection(-10), 350);
  assert.equal(normalizeDirection(370), 10);
  assert.equal(normalizeDirection(350, 'observation_direction'), 170);
  assert.equal(normalizeSpeedLimit('90 km/h'), 90);
  assert.equal(normalizeSpeedLimit('signals'), null);
});

test('normalizza coordinate e rimuove duplicati geografici', () => {
  const config = { country: 'IT', source: 'Fonte', sourceSlug: 'test', sourceDirectionConvention: 'controlled_traffic', dataUpdatedAt: '2026-01-01' };
  const items = normalizeRecords({ elements: [
    { type: 'node', id: 2, lat: '45,1234567', lon: 9.1, timestamp: '2026-01-02T00:00:00Z', tags: { direction: 'north', maxspeed: '50' } },
    { type: 'node', id: 1, lat: 45.1234568, lon: 9.1000001, timestamp: '2026-01-01T00:00:00Z', tags: { maxspeed: '50' } },
    { type: 'node', id: 3, lat: 200, lon: 9, tags: {} },
  ] }, config);
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'it-test-node-2');
  assert.equal(items[0].direction, null);
  assert.equal(items[0].latitude, 45.123457);
});
