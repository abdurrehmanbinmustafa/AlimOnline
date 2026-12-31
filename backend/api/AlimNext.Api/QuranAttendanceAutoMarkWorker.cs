using AlimNext.Api.Data;
using AlimNext.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace AlimNext.Api;

public sealed class QuranAttendanceAutoMarkWorker(IServiceScopeFactory scopeFactory, ILogger<QuranAttendanceAutoMarkWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        while (!stoppingToken.IsCancellationRequested)
        {
            try { await MarkMissedClassesAsync(stoppingToken); }
            catch (Exception exception) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogError(exception, "Could not automatically mark missed Quran classes.");
            }
            try { await timer.WaitForNextTickAsync(stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
        }
    }

    private async Task MarkMissedClassesAsync(CancellationToken cancellationToken)
    {
        var now = PakistanNow();
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AlimNextDbContext>();
        var scheduled = await db.QuranEnrollmentScheduleDays
            .Where(x => x.Enrollment!.IsActive && x.Enrollment.Status == "accepted")
            .Include(x => x.Enrollment)
            .ToListAsync(cancellationToken);

        foreach (var scheduledDay in scheduled)
        {
            var enrollment = scheduledDay.Enrollment!;
            for (var daysAgo = 0; daysAgo <= 7; daysAgo++)
            {
                var classDate = DateOnly.FromDateTime(now).AddDays(-daysAgo);
                if ((byte)classDate.DayOfWeek != scheduledDay.DayOfWeek) continue;
                var attendanceDeadline = classDate.AddDays(1).ToDateTime(TimeOnly.MinValue);
                if (now < attendanceDeadline) continue;
                if (await db.QuranLessonSessions.AnyAsync(x => x.EnrollmentId == enrollment.Id && x.LessonDate == classDate, cancellationToken)) continue;
                if (await db.QuranLessons.AnyAsync(x => x.EnrollmentId == enrollment.Id && x.LessonDate == classDate, cancellationToken)) continue;
                var attendance = await db.QuranAttendance.FirstOrDefaultAsync(x => x.EnrollmentId == enrollment.Id && x.AttendanceDate == classDate, cancellationToken);
                if (attendance is null)
                    db.QuranAttendance.Add(new QuranAttendance { EnrollmentId = enrollment.Id, StudentId = enrollment.StudentId, TeacherId = enrollment.TeacherId, AttendanceDate = classDate, Status = "Absent", Notes = "Automatically marked Absent after midnight: no lesson was marked on the class date.", CreatedAt = DateTime.UtcNow });
                else if (attendance.Status != "Present")
                {
                    attendance.Status = "Absent";
                    attendance.Notes = "Automatically marked Absent after midnight: no lesson was marked on the class date.";
                }
            }
        }

        if (db.ChangeTracker.HasChanges())
        {
            try { await db.SaveChangesAsync(cancellationToken); }
            catch (DbUpdateException) { db.ChangeTracker.Clear(); }
        }
    }

    private static DateTime PakistanNow()
    {
        TimeZoneInfo zone;
        try { zone = TimeZoneInfo.FindSystemTimeZoneById("Pakistan Standard Time"); }
        catch (TimeZoneNotFoundException) { zone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Karachi"); }
        return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, zone);
    }
}
