using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AlimOnlineBackend.Models;

/// <summary>
/// How many times a customer has repeated (revised) one ruku lesson.
/// One row per (customer, ruku); only rukus with at least one repeat
/// get a row, so a missing row means a repeat count of zero. Repeats
/// are allowed for a completed ruku or the current lesson, never for
/// an upcoming one (see Services/QuranRuku.cs CanRepeat). This makes
/// the repeat count permanent — it survives app restarts and is
/// visible to the student's Quran Teaching Alim in the ruku summary —
/// instead of living only in the app's memory.
/// </summary>
public class QuranRukuRepeat
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int Id { get; set; }

    public int CustomerId { get; set; }

    /// <summary>Overall ruku number, 1..556 (QuranRuku.TotalRukus).</summary>
    public int RukuNumber { get; set; }

    /// <summary>Times this ruku has been repeated, at least 1.</summary>
    public int RepeatCount { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }

    public virtual Customer Customer { get; set; } = null!;
}
