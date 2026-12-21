using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AlimOnlineBackend.Models;

public class QuranReadingProgress
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int QuranReadingProgressId { get; set; }

    public int CustomerId { get; set; }

    public int SurahNumber { get; set; }

    [StringLength(100)]
    public string SurahName { get; set; } = string.Empty;

    public DateOnly ProgressDate { get; set; }

    public int StartAyah { get; set; }

    public int LastAyah { get; set; }

    public int TotalAyahs { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }

    public virtual Customer Customer { get; set; } = null!;
}

/// <summary>Records the next Quran ayah a customer has finished reading.</summary>
public sealed record MarkQuranAyahReadRequest
{
    [Required]
    [StringLength(100)]
    public string SurahName { get; init; } = string.Empty;

    [Range(1, 286)]
    public int AyahNumber { get; init; }

    [Range(1, 286)]
    public int TotalAyahs { get; init; }
}

/// <summary>One customer's Quran reading range for a surah on a single day.</summary>
public sealed record QuranReadingProgressResponse(
    int SurahNumber,
    string SurahName,
    DateTimeOffset ProgressDate,
    int StartAyah,
    int LastAyah,
    int TotalAyahs,
    DateTimeOffset UpdatedAt);
