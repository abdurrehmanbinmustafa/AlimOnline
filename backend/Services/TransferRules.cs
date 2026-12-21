using System.Globalization;

namespace AlimOnlineBackend.Services;

/// <summary>Why a transfer target is (in)eligible; Code maps to HTTP status in the controller.</summary>
public sealed record TransferRejection(string Code, string Message);

/// <summary>
/// Pure eligibility rules for transferring an accepted appointment to
/// another Alim ("shuffle"). The target must be of the same fiqh, offer
/// the same service, be available at that date/time (weekly availability
/// + namaz windows), have no double-booking conflict, and cover the
/// customer location within their service radius when coordinates exist.
///
/// Legacy-data behaviour mirrors nearby search: an Alim who never
/// configured a service list or weekly availability is not blocked by
/// those two checks (there is no data to judge them by), and a missing
/// source fiqh disables the fiqh check. Everything else is strict.
/// </summary>
public static class TransferRules
{
    public static TransferRejection? Evaluate(
        string? sourceFiqh,
        string? targetFiqh,
        bool? targetOffersService,
        bool availabilityConfigured,
        bool availabilityCoversTime,
        PrayerRange? prayerConflict,
        TimeOnly appointmentTime,
        bool hasConflict,
        double? distanceKm,
        int serviceRadiusKm)
    {
        if (!string.IsNullOrWhiteSpace(sourceFiqh)
            && !string.Equals(sourceFiqh.Trim(), targetFiqh?.Trim(), StringComparison.OrdinalIgnoreCase))
        {
            return new TransferRejection(
                "different_fiqh",
                $"This appointment can only be transferred to a {sourceFiqh.Trim()} Alim (same fiqh).");
        }

        if (targetOffersService == false)
        {
            return new TransferRejection(
                "service_not_offered",
                "This Alim does not offer the selected service.");
        }

        if (prayerConflict != null)
        {
            return new TransferRejection(
                "namaz_time",
                $"This Alim is not available at {appointmentTime.ToString("HH:mm", CultureInfo.InvariantCulture)} — " +
                $"{prayerConflict.Name} namaz (prayer) time ({prayerConflict.Label}). Please choose another Alim.");
        }

        if (availabilityConfigured && !availabilityCoversTime)
        {
            return new TransferRejection(
                "unavailable",
                "This Alim is not available at that date and time.");
        }

        if (hasConflict)
        {
            return new TransferRejection(
                "conflict",
                "This Alim already has an appointment at that date and time.");
        }

        if (distanceKm.HasValue && distanceKm.Value > serviceRadiusKm)
        {
            return new TransferRejection(
                "out_of_radius",
                "The customer location is outside this Alim's service radius.");
        }

        return null;
    }

    /// <summary>Only a scheduled/accepted appointment can be shuffled.</summary>
    public static bool IsTransferableStatus(string? status)
    {
        var normalized = status?.Trim().ToLowerInvariant();
        return normalized is "scheduled" or "accepted";
    }
}
