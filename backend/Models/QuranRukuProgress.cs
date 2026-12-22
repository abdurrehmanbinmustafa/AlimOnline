using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace AlimOnlineBackend.Models;

/// <summary>
/// Ruku-wise Quran lesson progress for one customer (one row per customer).
/// Rukus are completed strictly in order, so a single count is enough to
/// know exactly where the student is: the next lesson is always
/// <see cref="CompletedRukus"/> + 1 (see Services/QuranRuku.cs for the
/// juz/ruku layout). This sits alongside the older ayah-wise
/// <see cref="QuranReadingProgress"/> tracking, which is unchanged.
/// </summary>
public class QuranRukuProgress
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int Id { get; set; }

    /// <summary>Unique: each customer has at most one ruku progress row.</summary>
    public int CustomerId { get; set; }

    /// <summary>Rukus finished so far, 0..556 (QuranRuku.TotalRukus).</summary>
    public int CompletedRukus { get; set; }

    /// <summary>Pakistan date the first ruku was completed, if any.</summary>
    [Column(TypeName = "date")]
    public DateOnly? StartDate { get; set; }

    /// <summary>Pakistan date the most recent ruku was completed, if any.</summary>
    [Column(TypeName = "date")]
    public DateOnly? LastLessonDate { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }

    public virtual Customer Customer { get; set; } = null!;
}

/// <summary>
/// Optional body for completing the next ruku. When
/// <see cref="RukuNumber"/> is supplied it must equal the next expected
/// ruku (completed + 1); anything else is rejected with 409 so a stale
/// client can never skip or repeat a lesson. Omit the body (or the field)
/// to simply complete whatever ruku is next.
/// </summary>
public sealed record CompleteRukuRequest
{
    public int? RukuNumber { get; init; }
}

/// <summary>
/// Ruku-wise progress summary for one customer. Current* fields point at
/// the NEXT lesson to study (completed + 1); once the Quran is finished
/// <see cref="IsComplete"/> is true and Current* stays on the final ruku
/// (juz 30, ruku 39, overall 556). Dates are Pakistan calendar dates
/// (yyyy-MM-dd) or null when there is nothing to report yet. The nullable
/// dates are always serialized (explicit null) even though the API
/// otherwise omits null fields, so clients can rely on the shape.
/// </summary>
public sealed record QuranRukuSummaryResponse(
    int CustomerId,
    int TotalRukus,
    int CompletedRukus,
    int RemainingRukus,
    double PercentComplete,
    int CurrentJuz,
    int CurrentRukuInJuz,
    int CurrentRukuOverall,
    bool IsComplete,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    DateOnly? StartDate,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    DateOnly? LastLessonDate,
    int TotalStudyDays,
    int AbsentDays,
    int PresentLessons,
    int AbsentLessons,
    double RukusPerStudyDay,
    int EstimatedStudyDaysRemaining,
    int EstimatedCalendarDaysRemaining,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    DateOnly? ExpectedCompletionDate,
    // Permanent per-ruku repeat counts, keyed by overall ruku number
    // (serialized as { "88": 3 }); only rukus repeated at least once
    // appear. Added after the original fields, so existing clients
    // that ignore unknown fields keep working unchanged.
    IReadOnlyDictionary<int, int> RepeatCounts,
    int TotalRepeats);

/// <summary>
/// Body for repeating (revising) one ruku lesson. The ruku must be a
/// completed ruku or the current lesson (completed + 1); an upcoming
/// ruku is rejected with 409 and an invalid number with 400.
/// </summary>
public sealed record RepeatRukuRequest
{
    public int? RukuNumber { get; init; }
}

/// <summary>
/// Result of recording one repeat: the ruku's updated count, the full
/// repeat-count map and the refreshed summary (which carries the same
/// map), so the client can update its state from this one response.
/// </summary>
public sealed record QuranRukuRepeatResponse(
    int CustomerId,
    int RukuNumber,
    int RepeatCount,
    int TotalRepeats,
    IReadOnlyDictionary<int, int> RepeatCounts,
    QuranRukuSummaryResponse Summary);
