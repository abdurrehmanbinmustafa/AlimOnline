// Ye controller Aalim ke available days aur time slots manage karta hai.
using AlimNext.Api.Data;
using AlimNext.Api.Dtos;
using AlimNext.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimNext.Api.Controllers;

[ApiController]
[Route("api/alim-availability")]
public class AlimAvailabilityController(AlimNextDbContext db, IConfiguration configuration) : ControllerBase
{
    // Aalim ki availability list read karta hai.
    [HttpGet]
    public async Task<ActionResult> GetAll([FromQuery] int? alimId)
    {
        var query = db.AlimAvailability.AsNoTracking().AsQueryable();
        if (alimId.HasValue)
        {
            query = query.Where(x => x.AlimUserId == alimId.Value);
        }

        var slots = await query.OrderByDescending(x => x.CreatedAt).ToListAsync();
        var alimIds = slots.Select(x => x.AlimUserId).Distinct().ToList();
        if (alimIds.Count == 0) return Ok(Array.Empty<object>());
        var now = PakistanNow();
        var horizon = now.AddDays(30);
        var classSchedules = await db.QuranEnrollmentScheduleDays.AsNoTracking()
            .Where(x => alimIds.Contains(x.Enrollment!.TeacherId) && x.Enrollment.IsActive && x.Enrollment.Status == "accepted")
            .Select(x => new { alimId = x.Enrollment!.TeacherId, x.DayOfWeek, x.ScheduleTime })
            .ToListAsync();
        var prayerTimesEnabled = configuration.GetValue<bool>("Features:PrayerTimesEnabled");
        var prayerProfiles = await db.AlimProfiles.AsNoTracking().Where(x => alimIds.Contains(x.UserId)).ToDictionaryAsync(x => x.UserId);
        var bookedAppointments = await db.Appointments.AsNoTracking()
            .Where(x => alimIds.Contains(x.ServiceRequest!.AlimId!.Value) && (x.Status == "scheduled" || x.Status == "in_progress") && x.ScheduledAt < horizon)
            .Select(x => new { alimId = x.ServiceRequest!.AlimId!.Value, x.ScheduledAt, duration = x.DurationMinutes ?? x.ServiceRequest.Service!.DurationMinutes ?? 60 })
            .ToListAsync();
        var blocks = bookedAppointments
            .Select(x => (x.alimId, x.ScheduledAt, x.ScheduledAt.AddMinutes(x.duration)))
            .Where(x => x.Item3 > now)
            .ToList();
        var pendingRequests = await db.ServiceRequests.AsNoTracking()
            .Where(x => x.AlimId.HasValue && alimIds.Contains(x.AlimId.Value) && x.Status == "pending" && x.RequestDate.HasValue && x.RequestTime.HasValue && !db.Appointments.Any(a => a.ServiceRequestId == x.Id))
            .Select(x => new { alimId = x.AlimId!.Value, requestDate = x.RequestDate!.Value, requestTime = x.RequestTime!.Value, duration = x.Service!.DurationMinutes ?? 60 })
            .ToListAsync();
        blocks.AddRange(pendingRequests.Select(x =>
        {
            var start = x.requestDate.ToDateTime(x.requestTime);
            return (x.alimId, start, start.AddMinutes(x.duration));
        }).Where(x => x.Item2 < horizon && x.Item3 > now));

        return Ok(slots.Select(slot =>
        {
            var slotDay = slot.IsRecurring
                ? (slot.Weekday.HasValue ? (DayOfWeek)slot.Weekday.Value : (DayOfWeek?)null)
                : slot.StartDateTime?.DayOfWeek;
            prayerProfiles.TryGetValue(slot.AlimUserId, out var profile);
            var prayerTimes = prayerTimesEnabled && profile is not null
                ? PrayerTimes(profile).Where(prayer => prayer.Name != "Jummah" || slotDay == DayOfWeek.Friday).ToList()
                : [];
            var weekendBlocked = profile?.WeekendOff == true &&
                slotDay is DayOfWeek.Saturday or DayOfWeek.Sunday;
            var slotStart = slot.IsRecurring ? slot.StartTime : slot.StartDateTime.HasValue ? TimeOnly.FromDateTime(slot.StartDateTime.Value) : null;
            var slotEnd = slot.IsRecurring ? slot.EndTime : slot.EndDateTime.HasValue ? TimeOnly.FromDateTime(slot.EndDateTime.Value) : null;
            var prayerConflict = slotStart.HasValue && slotEnd.HasValue
                ? prayerTimes.FirstOrDefault(prayer => slotStart.Value < prayer.End && slotEnd.Value > prayer.Time).Name
                : null;
            var classConflict = slot.IsRecurring && slot.Weekday.HasValue && slot.StartTime.HasValue && slot.EndTime.HasValue &&
                classSchedules.Any(classSlot => classSlot.alimId == slot.AlimUserId && classSlot.DayOfWeek == slot.Weekday && classSlot.ScheduleTime.HasValue && slot.StartTime.Value < classSlot.ScheduleTime.Value.AddHours(1) && slot.EndTime.Value > classSlot.ScheduleTime.Value);
            var serviceConflict = slot.IsRecurring && slot.Weekday.HasValue && slot.StartTime.HasValue && slot.EndTime.HasValue &&
                blocks.Any(block => block.alimId == slot.AlimUserId && block.Item2.DayOfWeek == (DayOfWeek)slot.Weekday.Value && slot.StartTime.Value < TimeOnly.FromDateTime(block.Item3) && slot.EndTime.Value > TimeOnly.FromDateTime(block.Item2));
            return new
            {
                slot.Id, slot.AlimUserId, slot.IsRecurring, slot.Weekday, slot.StartTime, slot.EndTime,
                slot.StartDateTime, slot.EndDateTime, slot.CreatedAt,
                isBooked = slot.IsBooked || classConflict || serviceConflict || prayerConflict is not null || weekendBlocked,
                busyReason = weekendBlocked ? "Weekend off" : prayerConflict is not null ? $"{prayerConflict} prayer" : classConflict ? "Quran class" : serviceConflict ? "Service booking" : slot.IsBooked ? slot.BlockReason ?? "Booked" : null,
                blockReason = slot.BlockReason
            };
        }));
    }

    [HttpPost("blocks")]
    public async Task<IActionResult> CreateBlock(AvailabilityBlockRequest request)
    {
        if (!await db.Users.AnyAsync(x => x.Id == request.AlimId && x.Role == "alim" && x.IsActive)) return NotFound(new { error = "Alim account not found." });
        if (request.StartDateTime <= PakistanNow() || request.EndDateTime <= request.StartDateTime)
            return BadRequest(new { error = "Choose a future end time after the start time." });
        if (request.EndDateTime - request.StartDateTime > TimeSpan.FromDays(31))
            return BadRequest(new { error = "A single unavailable period cannot exceed 31 days." });
        var block = new AlimAvailability
        {
            AlimUserId = request.AlimId, IsRecurring = false, StartDateTime = request.StartDateTime,
            EndDateTime = request.EndDateTime, IsBooked = true,
            BlockReason = string.IsNullOrWhiteSpace(request.Reason) ? "Unavailable" : request.Reason.Trim()[..Math.Min(request.Reason.Trim().Length, 500)],
            CreatedAt = DateTime.UtcNow
        };
        db.AlimAvailability.Add(block);
        await db.SaveChangesAsync();
        return Ok(new { block.Id, block.StartDateTime, block.EndDateTime, block.BlockReason });
    }

    // Naya availability slot save karta hai.
    [HttpPost]
    public async Task<ActionResult> Create(AlimAvailabilityUpsertRequest request)
    {
        var alimUserId = request.AlimUserId != 0 ? request.AlimUserId : request.AlimId;
        if (!await db.Users.AnyAsync(x => x.Id == alimUserId && x.Role == "alim"))
        {
            return BadRequest(new { error = "Alim user not found." });
        }

        var startTime = ParseTime(request.StartTime);
        var endTime = ParseTime(request.EndTime);
        if (request.IsRecurring && (request.Weekday ?? request.DayOfWeek) is < 0 or > 6)
        {
            return BadRequest(new { error = "Weekday must be between 0 and 6." });
        }

        // 23:00-00:00 is a valid one-hour weekly slot that ends at midnight.
        // Only identical start/end values are invalid; end-before-start represents an overnight slot.
        if (request.IsRecurring && (startTime is null || endTime is null || startTime == endTime))
        {
            return BadRequest(new { error = "A valid start and end time are required." });
        }

        var weekday = request.Weekday ?? (byte)request.DayOfWeek;
        var alimProfile = await db.AlimProfiles.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == alimUserId);
        var isDateSlot = request.StartDateTime.HasValue && request.EndDateTime.HasValue;
        if (isDateSlot)
        {
            // Next-week date-specific slot.
            if (request.EndDateTime!.Value <= request.StartDateTime!.Value ||
                request.EndDateTime.Value - request.StartDateTime.Value > TimeSpan.FromDays(1))
                return BadRequest(new { error = "Choose a valid date slot ending after it starts." });
            if (alimProfile?.WeekendOff == true &&
                request.StartDateTime.Value.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday)
                return BadRequest(new { error = "Weekend is off. Saturday and Sunday slots cannot be saved." });
            var duplicateDateSlot = await db.AlimAvailability.AnyAsync(x =>
                x.AlimUserId == alimUserId && !x.IsRecurring && !x.IsBooked &&
                x.StartDateTime == request.StartDateTime && x.EndDateTime == request.EndDateTime);
            if (duplicateDateSlot)
                return Conflict(new { error = "This availability slot is already saved." });
        }
        else if (alimProfile?.WeekendOff == true && weekday is 0 or 6)
        {
            return BadRequest(new { error = "Weekend is off. Saturday and Sunday slots cannot be saved." });
        }
        var duplicate = await db.AlimAvailability.AnyAsync(x =>
            x.AlimUserId == alimUserId && x.IsRecurring && x.Weekday == weekday &&
            x.StartTime == startTime && x.EndTime == endTime);
        if (duplicate)
        {
            return Conflict(new { error = "This availability slot is already saved." });
        }

        var entity = new AlimAvailability
        {
            AlimUserId = alimUserId,
            IsRecurring = request.IsRecurring || (request.StartDateTime is null && request.EndDateTime is null),
            Weekday = weekday,
            StartTime = startTime,
            EndTime = endTime,
            StartDateTime = request.StartDateTime,
            EndDateTime = request.EndDateTime,
            IsBooked = false,
            CreatedAt = DateTime.UtcNow
        };

        db.AlimAvailability.Add(entity);
        await db.SaveChangesAsync();
        return Ok(entity);
    }

    // Aalim ke schedule se selected slot remove karta hai.
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, [FromQuery] int alimId)
    {
        var entity = await db.AlimAvailability.FirstOrDefaultAsync(x => x.Id == id && x.AlimUserId == alimId);
        if (entity is null)
        {
            return NotFound(new { error = "Availability slot not found." });
        }

        db.AlimAvailability.Remove(entity);
        await db.SaveChangesAsync();
        return NoContent();
    }

    private static TimeOnly? ParseTime(string? value)
        => TimeOnly.TryParse(value, out var parsed) ? parsed : null;

    private static List<(string Name, TimeOnly Time, TimeOnly End)> PrayerTimes(AlimProfile profile)
        => new (string, TimeOnly?, TimeOnly?)[]
        {
            ("Fajr", profile.FajrTime, profile.FajrEndTime), ("Dhuhr", profile.DhuhrTime, profile.DhuhrEndTime),
            ("Jummah", profile.JummahTime, profile.JummahEndTime), ("Asr", profile.AsrTime, profile.AsrEndTime), ("Maghrib", profile.MaghribTime, profile.MaghribEndTime),
            ("Isha", profile.IshaTime, profile.IshaEndTime)
        }
        .Where(x => x.Item2.HasValue)
        .Select(x => (x.Item1, x.Item2!.Value, x.Item3 ?? x.Item2.Value.AddHours(1)))
        .ToList();

    private static DateTime PakistanNow()
    {
        TimeZoneInfo zone;
        try { zone = TimeZoneInfo.FindSystemTimeZoneById("Pakistan Standard Time"); }
        catch (TimeZoneNotFoundException) { zone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Karachi"); }
        return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, zone);
    }
}
