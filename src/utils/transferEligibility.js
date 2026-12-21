// Client-side mirror of the backend transfer rules
// (backend/Services/TransferRules.cs). The backend is authoritative —
// GET transfer-candidates already returns only eligible Aalims — this
// util lets the app double-check/sort candidates and keeps the rules
// unit-testable. Keep the two in sync.

const normalizeFiqh = (value) => String(value || '').trim().toLowerCase();

export const isSameFiqh = (sourceFiqh, targetFiqh) => {
  // Legacy source Alim with no fiqh recorded: no fiqh filter.
  if (!normalizeFiqh(sourceFiqh)) return true;
  return normalizeFiqh(sourceFiqh) === normalizeFiqh(targetFiqh);
};

// candidate: { alimId, fiqh, offersService (true|false|null legacy),
//   availabilityConfigured, availabilityCoversTime, inNamazTime,
//   hasConflict, distanceKm (number|null), serviceRadius }
// Returns a rejection reason string, or null when eligible.
export const transferRejectionReason = (sourceFiqh, candidate) => {
  if (!candidate) return 'Choose an Alim to transfer this appointment to.';
  if (!isSameFiqh(sourceFiqh, candidate.fiqh)) {
    return `This appointment can only be transferred to a ${String(sourceFiqh).trim()} Alim (same fiqh).`;
  }
  if (candidate.offersService === false) {
    return 'This Alim does not offer the selected service.';
  }
  if (candidate.inNamazTime) {
    return 'This Alim is not available at that time — namaz (prayer) time. Please choose another Alim.';
  }
  if (candidate.availabilityConfigured && !candidate.availabilityCoversTime) {
    return 'This Alim is not available at that date and time.';
  }
  if (candidate.hasConflict) {
    return 'This Alim already has an appointment at that date and time.';
  }
  if (
    candidate.distanceKm !== null
    && candidate.distanceKm !== undefined
    && Number.isFinite(Number(candidate.distanceKm))
    && Number(candidate.distanceKm) > Number(candidate.serviceRadius)
  ) {
    return "The customer location is outside this Alim's service radius.";
  }
  return null;
};

export const isTransferEligible = (sourceFiqh, candidate) =>
  transferRejectionReason(sourceFiqh, candidate) === null;

// Eligible candidates only, nearest first, then best rated. Candidates
// from the backend carry distanceKm/averageRating; unknown distance
// sorts last instead of pretending to be 0 km away.
export const sortTransferCandidates = (candidates) =>
  [...(candidates || [])].sort((a, b) => {
    const aDistance = Number.isFinite(Number(a?.distanceKm)) && a?.distanceKm !== null
      ? Number(a.distanceKm)
      : Number.POSITIVE_INFINITY;
    const bDistance = Number.isFinite(Number(b?.distanceKm)) && b?.distanceKm !== null
      ? Number(b.distanceKm)
      : Number.POSITIVE_INFINITY;
    if (aDistance !== bDistance) return aDistance - bDistance;
    return (Number(b?.averageRating) || 0) - (Number(a?.averageRating) || 0);
  });

export const formatCandidateMeta = (candidate) => {
  const parts = [];
  if (candidate?.fiqh) parts.push(candidate.fiqh);
  if (candidate?.city) parts.push(candidate.city);
  if (candidate?.distanceKm !== null && candidate?.distanceKm !== undefined) {
    parts.push(`${Number(candidate.distanceKm).toFixed(1)} km away`);
  }
  if (Number(candidate?.ratingCount) > 0) {
    parts.push(`⭐ ${Number(candidate.averageRating).toFixed(1)} (${candidate.ratingCount})`);
  }
  return parts.join(' · ');
};
