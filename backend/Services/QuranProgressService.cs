using AlimOnlineBackend.Models;
using Microsoft.EntityFrameworkCore;

namespace AlimOnlineBackend.Services;

public sealed class QuranProgressService : IQuranProgressService
{
    private const string QuranTeachingServiceName = "Quran Teaching";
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

    public async Task<QuranRukuAccess> CheckRukuAccessAsync(
        int customerId,
        bool callerOwnsCustomer,
        int? callerAlimId,
        CancellationToken cancellationToken)
    {
        var customerExists = await _dbContext.Customers
            .AnyAsync(customer => customer.CustomerId == customerId, cancellationToken);
        if (!customerExists)
        {
            return QuranRukuAccess.CustomerNotFound;
        }
        if (callerOwnsCustomer)
        {
            return QuranRukuAccess.Allowed;
        }
        if (callerAlimId.HasValue)
        {
            // The student's Alim: any non-cancelled Quran Teaching
            // appointment (scheduled or completed) links them.
            var isStudentsAlim = await _dbContext.Appointments
                .AnyAsync(appointment => appointment.AlimId == callerAlimId.Value
                    && appointment.CustomerId == customerId
                    && appointment.Service.ServiceName == QuranTeachingServiceName
                    && appointment.Status.ToLower() != "cancelled",
                    cancellationToken);
            if (isStudentsAlim)
            {
                return QuranRukuAccess.Allowed;
            }
        }
        return QuranRukuAccess.Forbidden;
    }

    public async Task<QuranRukuSummaryResponse?> GetRukuSummaryAsync(
        int customerId,
        CancellationToken cancellationToken)
    {
        var customerExists = await _dbContext.Customers
            .AnyAsync(customer => customer.CustomerId == customerId, cancellationToken);
        if (!customerExists)
        {
            return null;
        }
        return await BuildRukuSummaryAsync(customerId, cancellationToken);
    }

    public async Task<QuranRukuCompleteResult> CompleteRukuAsync(
        int customerId,
        int? rukuNumber,
        CancellationToken cancellationToken)
    {
        var customerExists = await _dbContext.Customers
            .AnyAsync(customer => customer.CustomerId == customerId, cancellationToken);
        if (!customerExists)
        {
            return new QuranRukuCompleteResult(false, false, null, null);
        }

        var progress = await _dbContext.QuranRukuProgress
            .FirstOrDefaultAsync(
                item => item.CustomerId == customerId, cancellationToken);
        var completed = progress?.CompletedRukus ?? 0;
        if (completed >= QuranRuku.TotalRukus)
        {
            return new QuranRukuCompleteResult(true, true, null, null);
        }

        // Sequential only: the one ruku that may be completed next.
        var expectedRukuNumber = completed + 1;
        if (rukuNumber.HasValue && rukuNumber.Value != expectedRukuNumber)
        {
            return new QuranRukuCompleteResult(
                true, false, expectedRukuNumber, null);
        }

        var pakistanNow = DateTimeOffset.UtcNow.ToOffset(PakistanOffset);
        var today = DateOnly.FromDateTime(pakistanNow.DateTime);
        if (progress is null)
        {
            progress = new QuranRukuProgress { CustomerId = customerId };
            _dbContext.QuranRukuProgress.Add(progress);
        }
        progress.CompletedRukus = expectedRukuNumber;
        progress.StartDate ??= today;
        progress.LastLessonDate = today;
        progress.UpdatedAt = pakistanNow;
        await _dbContext.SaveChangesAsync(cancellationToken);

        var summary = await BuildRukuSummaryAsync(customerId, cancellationToken);
        return new QuranRukuCompleteResult(true, false, null, summary);
    }

    public async Task<QuranRukuRepeatResult> RepeatRukuAsync(
        int customerId,
        int rukuNumber,
        CancellationToken cancellationToken)
    {
        var customerExists = await _dbContext.Customers
            .AnyAsync(customer => customer.CustomerId == customerId, cancellationToken);
        if (!customerExists)
        {
            return new QuranRukuRepeatResult(false, null, null);
        }

        var completed = await _dbContext.QuranRukuProgress
            .AsNoTracking()
            .Where(item => item.CustomerId == customerId)
            .Select(item => (int?)item.CompletedRukus)
            .FirstOrDefaultAsync(cancellationToken) ?? 0;

        // Completed or current lesson only; upcoming stays locked.
        if (!QuranRuku.CanRepeat(completed, rukuNumber))
        {
            return new QuranRukuRepeatResult(true, completed + 1, null);
        }

        var repeat = await _dbContext.QuranRukuRepeats
            .FirstOrDefaultAsync(
                item => item.CustomerId == customerId
                    && item.RukuNumber == rukuNumber,
                cancellationToken);
        if (repeat is null)
        {
            repeat = new QuranRukuRepeat
            {
                CustomerId = customerId,
                RukuNumber = rukuNumber,
            };
            _dbContext.QuranRukuRepeats.Add(repeat);
        }
        repeat.RepeatCount += 1;
        repeat.UpdatedAt = DateTimeOffset.UtcNow.ToOffset(PakistanOffset);
        await _dbContext.SaveChangesAsync(cancellationToken);

        var summary = await BuildRukuSummaryAsync(customerId, cancellationToken);
        return new QuranRukuRepeatResult(
            true,
            null,
            new QuranRukuRepeatResponse(
                customerId,
                rukuNumber,
                repeat.RepeatCount,
                summary.TotalRepeats,
                summary.RepeatCounts,
                summary));
    }

    /// <summary>
    /// Loads the progress row and Quran Teaching attendance for a
    /// customer and computes the summary via
    /// <see cref="QuranRukuSummaryCalculator"/> (see there for how each
    /// statistic is derived). Caller must already know the customer
    /// exists.
    /// </summary>
    private async Task<QuranRukuSummaryResponse> BuildRukuSummaryAsync(
        int customerId,
        CancellationToken cancellationToken)
    {
        var progress = await _dbContext.QuranRukuProgress
            .AsNoTracking()
            .FirstOrDefaultAsync(
                item => item.CustomerId == customerId, cancellationToken);

        // Only completed Quran Teaching lessons with an attendance mark
        // count towards study/absent days.
        var attendance = await _dbContext.Appointments
            .AsNoTracking()
            .Where(appointment => appointment.CustomerId == customerId
                && appointment.Service.ServiceName == QuranTeachingServiceName
                && appointment.Status.ToLower() == "completed"
                && appointment.AttendanceStatus != null)
            .Select(appointment => new
            {
                appointment.AppointmentDate,
                appointment.AttendanceStatus,
            })
            .ToListAsync(cancellationToken);

        var presentLessonDates = attendance
            .Where(lesson => string.Equals(
                lesson.AttendanceStatus, "present", StringComparison.OrdinalIgnoreCase))
            .Select(lesson => DateOnly.FromDateTime(lesson.AppointmentDate))
            .ToList();
        var absentLessonDates = attendance
            .Where(lesson => string.Equals(
                lesson.AttendanceStatus, "absent", StringComparison.OrdinalIgnoreCase))
            .Select(lesson => DateOnly.FromDateTime(lesson.AppointmentDate))
            .ToList();

        // Permanent per-ruku repeat counts ride along in the summary
        // so the student app and the Alim both see them on load.
        var repeatCounts = await _dbContext.QuranRukuRepeats
            .AsNoTracking()
            .Where(item => item.CustomerId == customerId)
            .ToDictionaryAsync(
                item => item.RukuNumber, item => item.RepeatCount,
                cancellationToken);

        var today = DateOnly.FromDateTime(PakistanTime.Today);
        return QuranRukuSummaryCalculator.Compute(
            customerId, progress, presentLessonDates, absentLessonDates,
            today, repeatCounts);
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
