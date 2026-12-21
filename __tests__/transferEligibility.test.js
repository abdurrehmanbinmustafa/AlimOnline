import {
  formatCandidateMeta,
  isSameFiqh,
  isTransferEligible,
  sortTransferCandidates,
  transferRejectionReason,
} from '../src/utils/transferEligibility';

const eligible = {
  alimId: 2,
  fullName: 'Mufti Ahmed',
  fiqh: 'Hanafi',
  city: 'Rawalpindi',
  offersService: true,
  availabilityConfigured: true,
  availabilityCoversTime: true,
  inNamazTime: false,
  hasConflict: false,
  distanceKm: 3.2,
  serviceRadius: 10,
  averageRating: 4.8,
  ratingCount: 12,
};

describe('transfer eligibility (same-fiqh shuffle rules)', () => {
  it('accepts a same-fiqh, available, in-radius Alim', () => {
    expect(isTransferEligible('Hanafi', eligible)).toBe(true);
    expect(transferRejectionReason('Hanafi', eligible)).toBeNull();
  });

  it('fiqh match is case/space-insensitive', () => {
    expect(isSameFiqh(' Hanafi ', 'hanafi')).toBe(true);
    expect(isTransferEligible('Hanafi', { ...eligible, fiqh: 'HANAFI' })).toBe(true);
  });

  it('rejects a different fiqh with a clear message', () => {
    const reason = transferRejectionReason('Hanafi', { ...eligible, fiqh: 'Shafi' });
    expect(reason).toMatch(/same fiqh/);
    expect(reason).toMatch(/Hanafi/);
  });

  it('rejects a target with no fiqh recorded when source fiqh is known', () => {
    expect(isTransferEligible('Hanafi', { ...eligible, fiqh: null })).toBe(false);
  });

  it('legacy source with no fiqh disables only the fiqh check', () => {
    expect(isTransferEligible(null, { ...eligible, fiqh: 'Maliki' })).toBe(true);
    expect(isTransferEligible('', { ...eligible, hasConflict: true })).toBe(false);
  });

  it('rejects when the target does not offer the service', () => {
    expect(transferRejectionReason('Hanafi', { ...eligible, offersService: false }))
      .toMatch(/does not offer/);
  });

  it('legacy target with no configured service list is not blocked', () => {
    expect(isTransferEligible('Hanafi', { ...eligible, offersService: null })).toBe(true);
  });

  it('rejects namaz time before availability/conflict checks', () => {
    const reason = transferRejectionReason('Hanafi', {
      ...eligible,
      inNamazTime: true,
      availabilityCoversTime: false,
      hasConflict: true,
    });
    expect(reason).toMatch(/namaz \(prayer\) time/);
  });

  it('rejects when weekly availability does not cover the slot', () => {
    expect(transferRejectionReason('Hanafi', { ...eligible, availabilityCoversTime: false }))
      .toMatch(/not available at that date and time/);
  });

  it('legacy target with no availability configured is not blocked', () => {
    expect(isTransferEligible('Hanafi', {
      ...eligible,
      availabilityConfigured: false,
      availabilityCoversTime: false,
    })).toBe(true);
  });

  it('rejects double-booking conflicts', () => {
    expect(transferRejectionReason('Hanafi', { ...eligible, hasConflict: true }))
      .toMatch(/already has an appointment/);
  });

  it('rejects customers outside the service radius, boundary inclusive', () => {
    expect(transferRejectionReason('Hanafi', { ...eligible, distanceKm: 10.1 }))
      .toMatch(/outside this Alim's service radius/);
    expect(isTransferEligible('Hanafi', { ...eligible, distanceKm: 10 })).toBe(true);
  });

  it('unknown distance (no coordinates) does not block', () => {
    expect(isTransferEligible('Hanafi', { ...eligible, distanceKm: null })).toBe(true);
  });

  it('sorts nearest first, then best rated, unknown distance last', () => {
    const sorted = sortTransferCandidates([
      { alimId: 1, distanceKm: null, averageRating: 5 },
      { alimId: 2, distanceKm: 5, averageRating: 4.9 },
      { alimId: 3, distanceKm: 2, averageRating: 4.0 },
      { alimId: 4, distanceKm: 5, averageRating: 4.5 },
    ]);
    expect(sorted.map((c) => c.alimId)).toEqual([3, 2, 4, 1]);
  });

  it('formats candidate meta with fiqh, city, distance and rating', () => {
    expect(formatCandidateMeta(eligible))
      .toBe('Hanafi · Rawalpindi · 3.2 km away · ⭐ 4.8 (12)');
    expect(formatCandidateMeta({ fiqh: 'Hanafi', distanceKm: null, ratingCount: 0 }))
      .toBe('Hanafi');
  });
});
