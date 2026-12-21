using System.ComponentModel.DataAnnotations;
using AlimOnlineBackend.Models;
using AlimOnlineBackend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimOnlineBackend.Controllers;

[ApiController]
[Authorize]
[Route("api/teaching/attendance")]
public class TeachingAttendanceController : ControllerBase
{
    private const string QuranTeachingServiceName = "Quran Teaching";
    private readonly ApplicationDbContext _dbContext;
    private readonly IQuranProgressService _quranProgressService;

    public TeachingAttendanceController(
        ApplicationDbContext dbContext,
        IQuranProgressService quranProgressService)
    {
        _dbContext = dbContext;
        _quranProgressService = quranProgressService;
    }

    [HttpGet("customer/{customerId:int}")]
    public IActionResult GetForCustomer(int customerId)
    {
        if (!User.OwnsCustomer(customerId)) return StatusCode(403, new { message = "Forbidden" });

        var lessons = _dbContext.Appointments
            .AsNoTracking()
            .Where(appointment => appointment.CustomerId == customerId
                && appointment.Service.ServiceName == QuranTeachingServiceName)
            .Include(appointment => appointment.Alim)
            .ThenInclude(alim => alim.User)
            .OrderByDescending(appointment => appointment.AppointmentDate)
            .ThenByDescending(appointment => appointment.AppointmentTime)
            .Select(appointment => new TeachingAttendanceResponse(
                appointment.AppointmentId,
                appointment.Alim.User.FullName,
                appointment.AppointmentDate,
                appointment.AppointmentTime,
                appointment.Status,
                appointment.AttendanceStatus))
            .ToList();

        return Ok(lessons);
    }

    [HttpGet("alim/{alimId:int}")]
    public IActionResult GetForAlim(int alimId)
    {
        if (!User.OwnsAlim(alimId)) return StatusCode(403, new { message = "Forbidden" });

        var lessons = _dbContext.Appointments
            .AsNoTracking()
            .Where(appointment => appointment.AlimId == alimId
                && appointment.Service.ServiceName == QuranTeachingServiceName)
            .Include(appointment => appointment.Customer)
            .ThenInclude(customer => customer.User)
            .OrderBy(appointment => appointment.AppointmentDate)
            .ThenBy(appointment => appointment.AppointmentTime)
            .Select(appointment => new AlimTeachingAttendanceResponse(
                appointment.AppointmentId,
                appointment.CustomerId,
                appointment.Customer.User.FullName,
                appointment.AppointmentDate,
                appointment.AppointmentTime,
                appointment.Status,
                appointment.AttendanceStatus))
            .ToList();

        return Ok(lessons);
    }

    [HttpGet("alim/{alimId:int}/student/{customerId:int}")]
    public async Task<ActionResult<AlimStudentProfileResponse>> GetStudentProfile(
        int alimId,
        int customerId,
        CancellationToken cancellationToken)
    {
        if (!User.OwnsAlim(alimId)) return StatusCode(403, new { message = "Forbidden" });

        var student = await _dbContext.Customers
            .AsNoTracking()
            .Where(customer => customer.CustomerId == customerId
                && _dbContext.Appointments.Any(appointment =>
                    appointment.AlimId == alimId
                    && appointment.CustomerId == customer.CustomerId
                    && appointment.Service.ServiceName == QuranTeachingServiceName
                    && appointment.Status.ToLower() != "cancelled"))
            .Select(customer => new
            {
                customer.CustomerId,
                customer.User.FullName,
                customer.User.PhoneNumber,
                customer.User.City,
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (student is null) return NotFound(new { message = "Quran Teaching student not found." });

        var recentLessonRecords = await _dbContext.Appointments
            .AsNoTracking()
            .Where(appointment => appointment.AlimId == alimId
                && appointment.CustomerId == customerId
                && appointment.Service.ServiceName == QuranTeachingServiceName
                && appointment.Status.ToLower() != "cancelled")
            .OrderByDescending(appointment => appointment.AppointmentDate)
            .ThenByDescending(appointment => appointment.AppointmentTime)
            .Take(10)
            .Select(appointment => new
            {
                appointment.AppointmentId,
                appointment.AppointmentDate,
                appointment.AppointmentTime,
                appointment.Status,
                appointment.AttendanceStatus,
            })
            .ToListAsync(cancellationToken);

        var latestProgress = await _dbContext.QuranReadingProgress
            .AsNoTracking()
            .Where(progress => progress.CustomerId == customerId)
            .OrderByDescending(progress => progress.ProgressDate)
            .ThenByDescending(progress => progress.UpdatedAt)
            .FirstOrDefaultAsync(cancellationToken);

        var latestQuranProgress = latestProgress is null
            ? null
            : new QuranReadingProgressResponse(
                latestProgress.SurahNumber,
                latestProgress.SurahName,
                new DateTimeOffset(
                    latestProgress.ProgressDate.ToDateTime(TimeOnly.MinValue),
                    TimeSpan.FromHours(5)),
                latestProgress.StartAyah,
                latestProgress.LastAyah,
                latestProgress.TotalAyahs,
                latestProgress.UpdatedAt);

        var recentLessons = recentLessonRecords
            .Select(lesson => new AlimStudentLessonResponse(
                lesson.AppointmentId,
                new DateTimeOffset(lesson.AppointmentDate, TimeSpan.FromHours(5)),
                lesson.AppointmentTime,
                lesson.Status,
                lesson.AttendanceStatus))
            .ToList();

        // Same ruku summary the customer sees; the student was verified
        // above, so it is never null here.
        var rukuSummary = await _quranProgressService.GetRukuSummaryAsync(
            customerId, cancellationToken);

        return Ok(new AlimStudentProfileResponse(
            student.CustomerId,
            student.FullName,
            student.PhoneNumber,
            student.City,
            latestQuranProgress,
            recentLessons,
            rukuSummary!));
    }

    [HttpPut("appointment/{appointmentId:int}")]
    public IActionResult UpdateAttendance(int appointmentId, UpdateTeachingAttendanceRequest request)
    {
        if (!User.OwnsAlim(request.AlimId)) return StatusCode(403, new { message = "Forbidden" });

        var appointment = _dbContext.Appointments
            .Include(item => item.Service)
            .FirstOrDefault(item => item.AppointmentId == appointmentId);

        if (appointment is null) return NotFound(new { message = "Lesson appointment not found." });
        if (appointment.AlimId != request.AlimId) return StatusCode(403, new { message = "Forbidden" });
        if (appointment.Service.ServiceName != QuranTeachingServiceName)
        {
            return BadRequest(new { message = "Attendance can only be marked for Quran Teaching lessons." });
        }
        if (!string.Equals(appointment.Status, "completed", StringComparison.OrdinalIgnoreCase))
        {
            return Conflict(new { message = "Mark the lesson complete before recording attendance." });
        }
        // Guards legacy rows completed before the future-completion check
        // existed: attendance cannot be recorded for a lesson that has
        // not happened yet. Re-marking (correcting present/absent) stays
        // allowed; marking the same value again is a harmless no-op.
        if (PakistanTime.IsFuture(appointment.AppointmentDate, appointment.AppointmentTime))
        {
            return Conflict(new { message = "Attendance cannot be recorded for a future lesson." });
        }

        appointment.AttendanceStatus = request.Status.Trim().ToLowerInvariant();
        _dbContext.SaveChanges();

        return Ok(new { appointment.AppointmentId, appointment.AttendanceStatus });
    }
}

public sealed record TeachingAttendanceResponse(
    int AppointmentId,
    string AlimName,
    DateTime AppointmentDate,
    TimeOnly AppointmentTime,
    string Status,
    string? AttendanceStatus);

public sealed record AlimTeachingAttendanceResponse(
    int AppointmentId,
    int CustomerId,
    string StudentName,
    DateTime AppointmentDate,
    TimeOnly AppointmentTime,
    string Status,
    string? AttendanceStatus);

/// <summary>Student profile and Quran learning progress for the assigned Alim.</summary>
public sealed record AlimStudentProfileResponse(
    int CustomerId,
    string FullName,
    string PhoneNumber,
    string? City,
    QuranReadingProgressResponse? LatestQuranProgress,
    IReadOnlyList<AlimStudentLessonResponse> RecentLessons,
    QuranRukuSummaryResponse RukuSummary);

/// <summary>A recent Quran Teaching session for a student.</summary>
public sealed record AlimStudentLessonResponse(
    int AppointmentId,
    DateTimeOffset AppointmentDate,
    TimeOnly AppointmentTime,
    string Status,
    string? AttendanceStatus);

/// <summary>Attendance result recorded by the Alim for a completed Quran lesson.</summary>
public sealed record UpdateTeachingAttendanceRequest
{
    [Range(1, int.MaxValue)]
    public int AlimId { get; init; }

    [Required]
    [RegularExpression("(?i)^(present|absent)$", ErrorMessage = "Status must be present or absent.")]
    public string Status { get; init; } = string.Empty;
}
