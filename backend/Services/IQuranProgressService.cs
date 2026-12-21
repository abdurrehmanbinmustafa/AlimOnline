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
}

public sealed record QuranProgressUpdateResult(
    bool CustomerExists,
    int? ExpectedAyahNumber,
    QuranReadingProgressResponse? Progress);
