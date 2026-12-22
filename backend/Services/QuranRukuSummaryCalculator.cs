using AlimOnlineBackend.Models;

namespace AlimOnlineBackend.Services;

/// <summary>
/// Pure computation behind the ruku-wise progress summary, kept separate
/// from the database queries in <see cref="QuranProgressService"/> so the
/// statistics can be reasoned about (and tested) on their own. Both the
/// customer's ruku-summary endpoint and the Alim's student profile use
/// this one implementation via the service.
///
/// How the numbers are derived:
/// - Attendance inputs are the dates of completed Quran Teaching lessons
///   marked present / absent. Present/absent lessons are counts of those
///   dates; study/absent days are distinct dates, so two lessons on one
///   day still count as one study day.
/// - StartDate is the earliest of the first present lesson and the first
///   completed ruku; LastLessonDate is the latest of the last present
///   lesson and the last completed ruku. Either may be null.
/// - Current juz/ruku is the NEXT lesson (completed + 1); once all 556
///   rukus are done it stays on the final ruku (juz 30, ruku 39).
/// - Pace (rukusPerStudyDay): completed / study days when both are
///   known. With rukus completed but no attendance recorded, pace falls
///   back to completed / calendar days in the active span (start..last
///   lesson, inclusive, at least 1). With nothing completed yet there is
///   no pace to measure, so it assumes the standard one ruku per study
///   day.
/// - Estimated study days remaining = ceil(remaining / pace). Estimated
///   calendar days stretch that by the attendance ratio
///   present / (present + absent) lessons — i.e. they assume a lesson is
///   scheduled every calendar day and absences push the finish date out
///   proportionally. With no absences, no attendance data, or no present
///   lesson at all (ratio would be 0), calendar days simply equal study
///   days.
/// - Expected completion is today (Pakistan) + estimated calendar days,
///   or the last lesson date once the Quran is complete.
/// </summary>
public static class QuranRukuSummaryCalculator
{
    public static QuranRukuSummaryResponse Compute(
        int customerId,
        QuranRukuProgress? progress,
        IReadOnlyList<DateOnly> presentLessonDates,
        IReadOnlyList<DateOnly> absentLessonDates,
        DateOnly today,
        IReadOnlyDictionary<int, int>? repeatCounts = null)
    {
        var completed = Math.Clamp(
            progress?.CompletedRukus ?? 0, 0, QuranRuku.TotalRukus);
        var remaining = QuranRuku.TotalRukus - completed;
        var isComplete = remaining == 0;
        var currentOverall = isComplete ? QuranRuku.TotalRukus : completed + 1;
        var (currentJuz, currentRukuInJuz) = QuranRuku.JuzForRuku(currentOverall);

        var startDate = Earliest(
            presentLessonDates.Count > 0 ? presentLessonDates.Min() : null,
            progress?.StartDate);
        var lastLessonDate = Latest(
            presentLessonDates.Count > 0 ? presentLessonDates.Max() : null,
            progress?.LastLessonDate);

        var totalStudyDays = presentLessonDates.Distinct().Count();
        var absentDays = absentLessonDates.Distinct().Count();
        var presentLessons = presentLessonDates.Count;
        var absentLessons = absentLessonDates.Count;

        double rukusPerStudyDay;
        if (completed > 0 && totalStudyDays > 0)
        {
            rukusPerStudyDay = (double)completed / totalStudyDays;
        }
        else if (completed > 0)
        {
            var calendarDays = startDate.HasValue && lastLessonDate.HasValue
                ? Math.Max(1, lastLessonDate.Value.DayNumber - startDate.Value.DayNumber + 1)
                : 1;
            rukusPerStudyDay = (double)completed / calendarDays;
        }
        else
        {
            rukusPerStudyDay = 1;
        }

        var estimatedStudyDaysRemaining = isComplete
            ? 0
            : (int)Math.Ceiling(remaining / rukusPerStudyDay);

        var estimatedCalendarDaysRemaining = estimatedStudyDaysRemaining;
        if (!isComplete && presentLessons > 0 && absentLessons > 0)
        {
            var attendanceRatio =
                (double)presentLessons / (presentLessons + absentLessons);
            estimatedCalendarDaysRemaining =
                (int)Math.Ceiling(estimatedStudyDaysRemaining / attendanceRatio);
        }

        var expectedCompletionDate = isComplete
            ? lastLessonDate
            : today.AddDays(estimatedCalendarDaysRemaining);

        return new QuranRukuSummaryResponse(
            customerId,
            QuranRuku.TotalRukus,
            completed,
            remaining,
            Math.Round(completed * 100.0 / QuranRuku.TotalRukus, 2),
            currentJuz,
            currentRukuInJuz,
            currentOverall,
            isComplete,
            startDate,
            lastLessonDate,
            totalStudyDays,
            absentDays,
            presentLessons,
            absentLessons,
            Math.Round(rukusPerStudyDay, 4),
            estimatedStudyDaysRemaining,
            estimatedCalendarDaysRemaining,
            expectedCompletionDate,
            repeatCounts ?? new Dictionary<int, int>(),
            repeatCounts?.Values.Sum() ?? 0);
    }

    private static DateOnly? Earliest(DateOnly? first, DateOnly? second) =>
        first.HasValue && second.HasValue
            ? (first.Value <= second.Value ? first : second)
            : first ?? second;

    private static DateOnly? Latest(DateOnly? first, DateOnly? second) =>
        first.HasValue && second.HasValue
            ? (first.Value >= second.Value ? first : second)
            : first ?? second;
}
