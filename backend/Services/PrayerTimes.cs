using System.Globalization;
using System.Text.Json.Serialization;
using AlimOnlineBackend.Models;

namespace AlimOnlineBackend.Services;

/// <summary>
/// One prayer's unavailability window as exchanged with the app, e.g.
/// { "start": "13:00:00", "end": "14:00:00" }. Strings (not TimeOnly) so
/// input may be "HH:mm" or "HH:mm:ss"; output is always "HH:mm:ss".
/// </summary>
public class PrayerRangeDto
{
    public string? Start { get; set; }
    public string? End { get; set; }
}

/// <summary>
/// The five daily namaz windows an Alim can block off in their profile.
/// A null prayer means that prayer is not blocked. Serialized with
/// explicit nulls (the global options omit nulls) so clients always see
/// all five keys.
/// </summary>
public class PrayerTimesDto
{
    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public PrayerRangeDto? Fajr { get; set; }

    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public PrayerRangeDto? Zuhr { get; set; }

    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public PrayerRangeDto? Asr { get; set; }

    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public PrayerRangeDto? Maghrib { get; set; }

    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public PrayerRangeDto? Isha { get; set; }
}

/// <summary>A validated prayer window: services are unavailable [Start, End).</summary>
public sealed record PrayerRange(string Name, TimeOnly Start, TimeOnly End)
{
    public bool Contains(TimeOnly time) => Start <= time && time < End;

    public bool Overlaps(TimeOnly start, TimeOnly end) => start < End && Start < end;

    /// <summary>"13:00–14:00" for user-facing messages.</summary>
    public string Label =>
        $"{Start.ToString("HH:mm", CultureInfo.InvariantCulture)}–{End.ToString("HH:mm", CultureInfo.InvariantCulture)}";
}

/// <summary>
/// Shared prayer-time (namaz) unavailability logic. The Alim picks a
/// from–to window per prayer in their profile; during those windows
/// services are unavailable: nearby search hides them for that time,
/// requests/appointments at that time are rejected, and availability
/// entries may not overlap a window.
/// </summary>
public static class PrayerTimes
{
    private static readonly string[] TimeFormats = { "HH:mm", "HH:mm:ss", "H:mm", "H:mm:ss" };

    /// <summary>The Alim's configured windows, in prayer order.</summary>
    public static IReadOnlyList<PrayerRange> Ranges(Alim alim)
    {
        var ranges = new List<PrayerRange>(5);
        Add(ranges, "Fajr", alim.FajrStart, alim.FajrEnd);
        Add(ranges, "Zuhr", alim.ZuhrStart, alim.ZuhrEnd);
        Add(ranges, "Asr", alim.AsrStart, alim.AsrEnd);
        Add(ranges, "Maghrib", alim.MaghribStart, alim.MaghribEnd);
        Add(ranges, "Isha", alim.IshaStart, alim.IshaEnd);
        return ranges;

        static void Add(List<PrayerRange> list, string name, TimeOnly? start, TimeOnly? end)
        {
            // Defensive: a half-set pair in the DB blocks nothing.
            if (start.HasValue && end.HasValue && start.Value < end.Value)
            {
                list.Add(new PrayerRange(name, start.Value, end.Value));
            }
        }
    }

    /// <summary>The prayer window containing <paramref name="time"/>, if any.</summary>
    public static PrayerRange? FindContaining(Alim alim, TimeOnly time) =>
        Ranges(alim).FirstOrDefault(range => range.Contains(time));

    /// <summary>The first prayer window overlapping [start, end), if any.</summary>
    public static PrayerRange? FindOverlap(Alim alim, TimeOnly start, TimeOnly end) =>
        Ranges(alim).FirstOrDefault(range => range.Overlaps(start, end));

    public static PrayerTimesDto ToDto(Alim alim)
    {
        var byName = Ranges(alim).ToDictionary(range => range.Name);
        return new PrayerTimesDto
        {
            Fajr = Range(byName, "Fajr"),
            Zuhr = Range(byName, "Zuhr"),
            Asr = Range(byName, "Asr"),
            Maghrib = Range(byName, "Maghrib"),
            Isha = Range(byName, "Isha"),
        };

        static PrayerRangeDto? Range(Dictionary<string, PrayerRange> ranges, string name) =>
            ranges.TryGetValue(name, out var range)
                ? new PrayerRangeDto
                {
                    Start = range.Start.ToString("HH:mm:ss", CultureInfo.InvariantCulture),
                    End = range.End.ToString("HH:mm:ss", CultureInfo.InvariantCulture),
                }
                : null;
    }

    /// <summary>
    /// Validates a submitted prayer-times object without mutating anything:
    /// each prayer is both-or-neither, starts before it ends, and no two
    /// prayers overlap (touching windows are fine). On success
    /// <paramref name="ranges"/> holds the full replacement set — prayers
    /// absent/null in the DTO are simply not in the list (cleared).
    /// </summary>
    public static bool TryParse(
        PrayerTimesDto dto, out IReadOnlyList<PrayerRange> ranges, out string? error)
    {
        var parsed = new List<PrayerRange>(5);
        ranges = parsed;
        error = null;

        var submitted = new (string Name, PrayerRangeDto? Range)[]
        {
            ("Fajr", dto.Fajr),
            ("Zuhr", dto.Zuhr),
            ("Asr", dto.Asr),
            ("Maghrib", dto.Maghrib),
            ("Isha", dto.Isha),
        };

        foreach (var (name, range) in submitted)
        {
            if (range == null) continue;

            var hasStart = !string.IsNullOrWhiteSpace(range.Start);
            var hasEnd = !string.IsNullOrWhiteSpace(range.End);
            if (!hasStart || !hasEnd)
            {
                error = $"{name} namaz time needs both a start and an end time.";
                return false;
            }
            if (!TryParseTime(range.Start!, out var start))
            {
                error = $"{name} namaz start time must be in HH:mm format.";
                return false;
            }
            if (!TryParseTime(range.End!, out var end))
            {
                error = $"{name} namaz end time must be in HH:mm format.";
                return false;
            }
            if (start >= end)
            {
                error = $"{name} namaz time must start before it ends.";
                return false;
            }
            parsed.Add(new PrayerRange(name, start, end));
        }

        for (var i = 0; i < parsed.Count; i++)
        {
            for (var j = i + 1; j < parsed.Count; j++)
            {
                if (parsed[i].Overlaps(parsed[j].Start, parsed[j].End))
                {
                    error = $"{parsed[i].Name} and {parsed[j].Name} namaz times must not overlap.";
                    return false;
                }
            }
        }

        return true;
    }

    /// <summary>Replaces all five windows on the Alim with a validated set.</summary>
    public static void Apply(Alim alim, IReadOnlyList<PrayerRange> ranges)
    {
        var byName = ranges.ToDictionary(range => range.Name);
        (alim.FajrStart, alim.FajrEnd) = Pair(byName, "Fajr");
        (alim.ZuhrStart, alim.ZuhrEnd) = Pair(byName, "Zuhr");
        (alim.AsrStart, alim.AsrEnd) = Pair(byName, "Asr");
        (alim.MaghribStart, alim.MaghribEnd) = Pair(byName, "Maghrib");
        (alim.IshaStart, alim.IshaEnd) = Pair(byName, "Isha");

        static (TimeOnly?, TimeOnly?) Pair(Dictionary<string, PrayerRange> ranges, string name) =>
            ranges.TryGetValue(name, out var range) ? (range.Start, range.End) : (null, null);
    }

    /// <summary>Rejection message for a booking time inside a prayer window.</summary>
    public static string UnavailableMessage(TimeOnly time, PrayerRange range) =>
        $"This Alim is not available at {time.ToString("HH:mm", CultureInfo.InvariantCulture)} — " +
        $"{range.Name} namaz (prayer) time ({range.Label}). Please choose another time.";

    private static bool TryParseTime(string value, out TimeOnly time) =>
        TimeOnly.TryParseExact(
            value.Trim(), TimeFormats, CultureInfo.InvariantCulture,
            DateTimeStyles.None, out time);
}
