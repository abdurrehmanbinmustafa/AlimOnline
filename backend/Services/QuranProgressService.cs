using AlimOnlineBackend.Models;
using Microsoft.EntityFrameworkCore;

namespace AlimOnlineBackend.Services;

public sealed class QuranProgressService : IQuranProgressService
{
    private static readonly TimeSpan PakistanOffset = TimeSpan.FromHours(5);
    private readonly ApplicationDbContext _dbContext;

    public QuranProgressService(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<IReadOnlyList<QuranReadingProgressResponse>> GetForCustomerAsync(
        int customerId,
        CancellationToken cancellationToken)
    {
        var records = await _dbContext.QuranReadingProgress
            .AsNoTracking()
            .Where(progress => progress.CustomerId == customerId)
            .OrderByDescending(progress => progress.ProgressDate)
            .ThenByDescending(progress => progress.UpdatedAt)
            .ToListAsync(cancellationToken);

        return records.Select(ToResponse).ToList();
    }

    public async Task<QuranProgressUpdateResult> MarkAyahReadAsync(
        int customerId,
        int surahNumber,
        MarkQuranAyahReadRequest request,
        CancellationToken cancellationToken)
    {
        var customerExists = await _dbContext.Customers
            .AnyAsync(customer => customer.CustomerId == customerId, cancellationToken);
        if (!customerExists)
        {
            return new QuranProgressUpdateResult(false, null, null);
        }

        var previousProgress = await _dbContext.QuranReadingProgress
            .Where(progress => progress.CustomerId == customerId
                && progress.SurahNumber == surahNumber)
            .OrderByDescending(progress => progress.ProgressDate)
            .ThenByDescending(progress => progress.UpdatedAt)
            .FirstOrDefaultAsync(cancellationToken);

        var expectedAyahNumber = (previousProgress?.LastAyah ?? 0) + 1;
        if (previousProgress is not null
            && request.AyahNumber == previousProgress.LastAyah)
        {
            return new QuranProgressUpdateResult(
                true,
                null,
                ToResponse(previousProgress));
        }

        if (request.AyahNumber != expectedAyahNumber)
        {
            return new QuranProgressUpdateResult(
                true,
                expectedAyahNumber,
                null);
        }

        var pakistanNow = DateTimeOffset.UtcNow.ToOffset(PakistanOffset);
        var today = DateOnly.FromDateTime(pakistanNow.DateTime);
        var dailyProgress = await _dbContext.QuranReadingProgress
            .FirstOrDefaultAsync(
                progress => progress.CustomerId == customerId
                    && progress.SurahNumber == surahNumber
                    && progress.ProgressDate == today,
                cancellationToken);

        if (dailyProgress is null)
        {
            dailyProgress = new QuranReadingProgress
            {
                CustomerId = customerId,
                SurahNumber = surahNumber,
                ProgressDate = today,
                StartAyah = request.AyahNumber,
            };
            _dbContext.QuranReadingProgress.Add(dailyProgress);
        }

        dailyProgress.SurahName = request.SurahName.Trim();
        dailyProgress.LastAyah = request.AyahNumber;
        dailyProgress.TotalAyahs = request.TotalAyahs;
        dailyProgress.UpdatedAt = pakistanNow;

        await _dbContext.SaveChangesAsync(cancellationToken);

        return new QuranProgressUpdateResult(
            true,
            null,
            ToResponse(dailyProgress));
    }

    private static QuranReadingProgressResponse ToResponse(
        QuranReadingProgress progress)
    {
        var progressDate = new DateTimeOffset(
            progress.ProgressDate.ToDateTime(TimeOnly.MinValue),
            PakistanOffset);

        return new QuranReadingProgressResponse(
            progress.SurahNumber,
            progress.SurahName,
            progressDate,
            progress.StartAyah,
            progress.LastAyah,
            progress.TotalAyahs,
            progress.UpdatedAt);
    }
}
