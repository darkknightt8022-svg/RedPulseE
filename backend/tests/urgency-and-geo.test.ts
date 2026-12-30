import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateUrgency } from '../src/utils/urgency.js';
import { haversineDistanceKm } from '../src/utils/geo.js';

describe('calculateUrgency', () => {
  const now = new Date('2026-12-29T12:00:00.000Z');

  it('returns expired when requiredAt is in the past or equal to now', () => {
    assert.equal(calculateUrgency('2026-12-29T11:59:59.000Z', now), 'expired');
    assert.equal(calculateUrgency('2026-12-29T12:00:00.000Z', now), 'expired');
  });

  it('returns emergency when requiredAt is within 0 to 6 hours', () => {
    assert.equal(calculateUrgency('2026-12-29T12:01:00.000Z', now), 'emergency');
    assert.equal(calculateUrgency('2026-12-29T18:00:00.000Z', now), 'emergency');
  });

  it('returns urgent when requiredAt is > 6 hours and <= 24 hours', () => {
    assert.equal(calculateUrgency('2026-12-29T18:00:01.000Z', now), 'urgent');
    assert.equal(calculateUrgency('2026-12-30T12:00:00.000Z', now), 'urgent');
  });

  it('returns routine when requiredAt is > 24 hours', () => {
    assert.equal(calculateUrgency('2026-12-30T12:00:01.000Z', now), 'routine');
  });
});

describe('haversineDistanceKm', () => {
  it('returns 0 for identical coordinates', () => {
    assert.equal(haversineDistanceKm(19.076, 72.8777, 19.076, 72.8777), 0);
  });

  it('computes realistic distance between Andheri and Bandra in Mumbai', () => {
    const km = haversineDistanceKm(19.1363, 72.8277, 19.0596, 72.8295);
    assert.ok(km > 7 && km < 10, `Expected ~8.5 km, got ${km}`);
  });
});
