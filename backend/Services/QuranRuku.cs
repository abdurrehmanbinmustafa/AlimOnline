namespace AlimOnlineBackend.Services;

/// <summary>
/// Static metadata for the ruku (section) layout of the Quran: how many
/// rukus each of the 30 juz contains, and conversions between an overall
/// ruku number (1..556, counted from the start of the Quran) and its
/// (juz, ruku-within-juz) position. Ruku-wise lessons run strictly in
/// overall order, so overall numbers are the canonical sequence.
/// </summary>
public static class QuranRuku
{
    /// <summary>Ruku count per juz, juz 1 first. Sums to 556.</summary>
    public static readonly IReadOnlyList<int> RukusPerJuz = new[]
    {
        17, 17, 17, 14, 17, 14, 18, 18, 18, 17,
        16, 16, 18, 22, 22, 16, 17, 17, 19, 16,
        18, 18, 16, 20, 19, 19, 19, 20, 22, 39,
    };

    /// <summary>Total rukus in the Quran.</summary>
    public const int TotalRukus = 556;

    /// <summary>Total juz (parts) in the Quran.</summary>
    public const int TotalJuz = 30;

    static QuranRuku()
    {
        // Guard the hand-typed table above: a typo here would silently
        // shift every student's position, so fail fast at startup instead.
        if (RukusPerJuz.Count != TotalJuz || RukusPerJuz.Sum() != TotalRukus)
        {
            throw new InvalidOperationException(
                "RukusPerJuz must list 30 juz summing to 556 rukus.");
        }
    }

    /// <summary>True when <paramref name="overallRuku"/> is a real ruku (1..556).</summary>
    public static bool IsValidRukuNumber(int overallRuku) =>
        overallRuku is >= 1 and <= TotalRukus;

    /// <summary>
    /// True when a ruku may be repeated (revised): it is already
    /// completed, or it is the current lesson (completed + 1). An
    /// upcoming ruku is locked and an invalid number never repeats.
    /// Mirrors canRepeatRuku in the app's src/utils/quranRuku.js.
    /// </summary>
    public static bool CanRepeat(int completedRukus, int overallRuku) =>
        IsValidRukuNumber(overallRuku)
        && overallRuku <= Math.Clamp(completedRukus, 0, TotalRukus) + 1;

    /// <summary>True when <paramref name="juz"/> is a real juz (1..30).</summary>
    public static bool IsValidJuz(int juz) => juz is >= 1 and <= TotalJuz;

    /// <summary>Number of rukus in the given juz (1..30).</summary>
    public static int RukusInJuz(int juz)
    {
        if (!IsValidJuz(juz))
        {
            throw new ArgumentOutOfRangeException(
                nameof(juz), juz, "Juz must be between 1 and 30.");
        }
        return RukusPerJuz[juz - 1];
    }

    /// <summary>
    /// Overall number of the first ruku of the given juz (1..30), e.g.
    /// juz 2 starts at overall ruku 18 and juz 30 at overall ruku 518.
    /// </summary>
    public static int FirstRukuOverall(int juz)
    {
        if (!IsValidJuz(juz))
        {
            throw new ArgumentOutOfRangeException(
                nameof(juz), juz, "Juz must be between 1 and 30.");
        }
        var first = 1;
        for (var i = 0; i < juz - 1; i++)
        {
            first += RukusPerJuz[i];
        }
        return first;
    }

    /// <summary>
    /// Converts an overall ruku number (1..556) to its juz and its
    /// 1-based position inside that juz, e.g. 1 -> (1, 1), 18 -> (2, 1),
    /// 556 -> (30, 39).
    /// </summary>
    public static (int Juz, int RukuInJuz) JuzForRuku(int overallRuku)
    {
        if (!IsValidRukuNumber(overallRuku))
        {
            throw new ArgumentOutOfRangeException(
                nameof(overallRuku), overallRuku,
                "Overall ruku must be between 1 and 556.");
        }

        var remaining = overallRuku;
        for (var juz = 1; juz <= TotalJuz; juz++)
        {
            var inJuz = RukusPerJuz[juz - 1];
            if (remaining <= inJuz)
            {
                return (juz, remaining);
            }
            remaining -= inJuz;
        }

        // Unreachable given the validation and static check above.
        throw new InvalidOperationException("Ruku layout is inconsistent.");
    }
}
