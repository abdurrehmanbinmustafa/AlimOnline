using AlimOnlineBackend.Models;

namespace AlimOnlineBackend.Services;

public interface IQuranProgressService
{
    Task<IReadOnlyList<QuranReadingProgressResponse>> GetForCustomerAsync(
        int customerId,
        CancellationToken cancellationToken);

    Task<QuranProgressUpdateResult> MarkAyahReadAsync(
        int customerId,
        int surahNumber,
        MarkQuranAyahReadRequest request,
        CancellationToken cancellationToken);

    /// <summary>
    /// Whether the caller may see/change a customer's ruku progress: the
    /// customer themself, or an Alim who has a non-cancelled Quran
    /// Teaching appointment with that customer. Pass
    /// <paramref name="callerAlimId"/> only for Alim tokens.
    /// </summary>
    Task<QuranRukuAccess> CheckRukuAccessAsync(
        int customerId,
        bool callerOwnsCustomer,
        int? callerAlimId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Ruku-wise summary (position, study/absent days, pace and estimated
    /// completion) for a customer, or null when the customer does not
    /// exist. A customer with no lessons yet gets a zeroed summary
    /// pointing at juz 1, ruku 1.
    /// </summary>
    Task<QuranRukuSummaryResponse?> GetRukuSummaryAsync(
        int customerId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Completes the next ruku in sequence. When
    /// <paramref name="rukuNumber"/> is supplied it must equal the next
    /// expected ruku, otherwise nothing changes and the expected number
    /// is reported back for a 409.
    /// </summary>
    Task<QuranRukuCompleteResult> CompleteRukuAsync(
        int customerId,
        int? rukuNumber,
        CancellationToken cancellationToken);

    /// <summary>
    /// Records one repeat (revision) of a ruku lesson and returns the
    /// updated count with the refreshed summary. Only a completed ruku
    /// or the current lesson may be repeated; an upcoming ruku is
    /// reported back for a 409 and nothing changes. The caller must
    /// already have passed <see cref="CheckRukuAccessAsync"/> and
    /// validated that <paramref name="rukuNumber"/> is 1..556.
    /// </summary>
    Task<QuranRukuRepeatResult> RepeatRukuAsync(
        int customerId,
        int rukuNumber,
        CancellationToken cancellationToken);
}

public sealed record QuranProgressUpdateResult(
    bool CustomerExists,
    int? ExpectedAyahNumber,
    QuranReadingProgressResponse? Progress);

/// <summary>Outcome of a ruku-progress access check.</summary>
public enum QuranRukuAccess
{
    Allowed,
    CustomerNotFound,
    Forbidden,
}

/// <summary>
/// Outcome of completing a ruku. Exactly one of these holds:
/// customer missing (<see cref="CustomerExists"/> false), Quran already
/// finished (<see cref="AlreadyComplete"/>), wrong ruku supplied
/// (<see cref="ExpectedRukuNumber"/> set), or success
/// (<see cref="Summary"/> set, already reflecting the completed ruku).
/// </summary>
public sealed record QuranRukuCompleteResult(
    bool CustomerExists,
    bool AlreadyComplete,
    int? ExpectedRukuNumber,
    QuranRukuSummaryResponse? Summary);

/// <summary>
/// Outcome of repeating a ruku. Exactly one of these holds: customer
/// missing (<see cref="CustomerExists"/> false), ruku still upcoming
/// (<see cref="CurrentRukuNumber"/> set — the lesson to finish first),
/// or success (<see cref="Repeat"/> set, already reflecting the new
/// count).
/// </summary>
public sealed record QuranRukuRepeatResult(
    bool CustomerExists,
    int? CurrentRukuNumber,
    QuranRukuRepeatResponse? Repeat);
