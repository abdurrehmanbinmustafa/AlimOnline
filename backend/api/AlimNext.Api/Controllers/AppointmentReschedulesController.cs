using AlimNext.Api.Data;
using AlimNext.Api.Dtos;
using AlimNext.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimNext.Api.Controllers;

[ApiController]
[Route("api/appointment-reschedules")]
public class AppointmentReschedulesController(AlimNextDbContext db, IConfiguration configuration) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetForUser([FromQuery] int userId)
    {
        if (!await db.Users.AnyAsync(x => x.Id == userId && x.IsActive)) return NotFound(new { error = "User not found." });
        var rows = await db.AppointmentRescheduleRequests.AsNoTracking()
            .Where(x => x.Appointment!.ServiceRequest!.CustomerId == userId || x.Appointment.ServiceRequest.AlimId == userId)
            .OrderByDescending(x => x.CreatedAtUtc)
            .Select(x => new
            {
                x.Id, x.AppointmentId, x.RequestedByUserId, x.ProposedScheduledAt, x.Reason, x.Status, x.CreatedAtUtc, x.RespondedAtUtc,
                customerId = x.Appointment!.ServiceRequest!.CustomerId,
                alimId = x.Appointment.ServiceRequest.AlimId,
                customerName = x.Appointment.ServiceRequest.Customer!.FullName,
                alimName = x.Appointment.ServiceRequest.Alim!.FullName,
                service = x.Appointment.ServiceRequest.Service!.Name,
                currentScheduledAt = x.Appointment.ScheduledAt,
                isRecurring = x.Appointment.ServiceRequest.IsRecurring,
                durationMinutes = x.Appointment.DurationMinutes ?? x.Appointment.ServiceRequest.Service!.DurationMinutes ?? 60,
                requestedByName = x.RequestedByUser!.FullName,
                canRespond = x.Status == "pending" && x.RequestedByUserId != userId
            }).ToListAsync();
        return Ok(rows);
    }

    [HttpPost]
    public async Task<IActionResult> Create(AppointmentRescheduleCreateRequest input)
    {
        var appointment = await db.Appointments.Include(x => x.ServiceRequest).ThenInclude(x => x!.Service)
            .FirstOrDefaultAsync(x => x.Id == input.AppointmentId);
        if (appointment?.ServiceRequest is null) return NotFound(new { error = "Appointment not found." });
        var request = appointment.ServiceRequest;
        if (input.UserId != request.CustomerId && input.UserId != request.AlimId)
            return Forbid();
        if (appointment.Status != "scheduled") return Conflict(new { error = "Only scheduled appointments can be rescheduled." });
        if (input.ProposedScheduledAt <= PakistanNow()) return BadRequest(new { error = "Choose a future date and time." });
        if (input.ProposedScheduledAt.Minute != 0) return BadRequest(new { error = "Choose a start time on the hour (minutes must be 00)." });
        if (string.IsNullOrWhiteSpace(input.Reason) || input.Reason.Trim().Length > 1000) return BadRequest(new { error = "Add a short reason for the schedule change." });
        if (await db.AppointmentRescheduleRequests.AnyAsync(x => x.AppointmentId == appointment.Id && x.Status == "pending"))
            return Conflict(new { error = "A reschedule request is already waiting for a response." });

        var duration = appointment.DurationMinutes ?? request.Service?.DurationMinutes ?? 60;
        if (request.AlimId.HasValue)
        {
            var availabilityError = await CheckAlimAvailability(request.AlimId.Value, input.ProposedScheduledAt, duration, appointment.Id);
            if (availabilityError is not null) return Conflict(new { error = availabilityError });
        }
        var entity = new AppointmentRescheduleRequest
        {
            AppointmentId = appointment.Id, RequestedByUserId = input.UserId, ProposedScheduledAt = input.ProposedScheduledAt,
            Reason = input.Reason.Trim(), CreatedAtUtc = DateTime.UtcNow
        };
        db.AppointmentRescheduleRequests.Add(entity);
        await db.SaveChangesAsync();
        return Ok(new { id = entity.Id, message = "Reschedule request sent for approval." });
    }

    [HttpPatch("{id:int}")]
    public async Task<IActionResult> Decide(int id, AppointmentRescheduleDecisionRequest input)
    {
        var entity = await db.AppointmentRescheduleRequests.Include(x => x.Appointment)!
            .ThenInclude(x => x!.ServiceRequest).ThenInclude(x => x!.Service).FirstOrDefaultAsync(x => x.Id == id);
        if (entity?.Appointment?.ServiceRequest is null) return NotFound(new { error = "Reschedule request not found." });
        if (entity.Status != "pending") return Conflict(new { error = "This reschedule request has already been answered." });
        var request = entity.Appointment.ServiceRequest;
        if (input.UserId != request.CustomerId && input.UserId != request.AlimId) return Forbid();
        if (input.UserId == entity.RequestedByUserId) return Forbid();
        var decision = input.Decision.Trim().ToLowerInvariant();
        if (decision is not ("accept" or "reject")) return BadRequest(new { error = "Decision must be accept or reject." });

        if (decision == "accept")
        {
            var duration = entity.Appointment.DurationMinutes ?? request.Service?.DurationMinutes ?? 60;
            var targets = new List<(Appointment Appointment, ServiceRequest Request)> { (entity.Appointment, request) };
            if (input.IsRecurring && request.IsRecurring)
            {
                var root = request.ParentRequestId.HasValue ? await db.ServiceRequests.FirstOrDefaultAsync(x => x.Id == request.ParentRequestId.Value) : request;
                if (root is not null)
                {
                    var groupId = root.RequestGroupId;
                    var series = await db.Appointments.Include(x => x.ServiceRequest).ThenInclude(x => x!.Service)
                        .Where(x => x.ServiceRequestId != entity.Appointment.ServiceRequestId && x.Status == "scheduled" && x.ScheduledAt > DateTime.UtcNow && x.ServiceRequest != null
                            && (x.ServiceRequest.ParentRequestId == root.Id || x.ServiceRequestId == root.Id || (groupId != null && x.ServiceRequest.RequestGroupId == groupId)))
                        .ToListAsync();
                    targets.AddRange(series.Where(x => x.ServiceRequest is not null).Select(x => (x, x.ServiceRequest!)));
                }
            }
            var delta = entity.ProposedScheduledAt - entity.Appointment.ScheduledAt;
            if (request.AlimId.HasValue)
            {
                foreach (var target in targets)
                {
                    var nextStart = target.Appointment.Id == entity.Appointment.Id ? entity.ProposedScheduledAt : target.Appointment.ScheduledAt.Add(delta);
                    var targetDuration = target.Appointment.DurationMinutes ?? target.Request.Service?.DurationMinutes ?? duration;
                    var availabilityError = await CheckAlimAvailability(request.AlimId.Value, nextStart, targetDuration, target.Appointment.Id);
                    if (availabilityError is not null) return Conflict(new { error = $"Series cannot be moved: {availabilityError}" });
                }
            }
            foreach (var target in targets)
            {
                var nextStart = target.Appointment.Id == entity.Appointment.Id ? entity.ProposedScheduledAt : target.Appointment.ScheduledAt.Add(delta);
                target.Appointment.ScheduledAt = nextStart;
                target.Appointment.UpdatedAt = DateTime.UtcNow;
                target.Request.RequestDate = DateOnly.FromDateTime(nextStart);
                target.Request.RequestTime = TimeOnly.FromDateTime(nextStart);
                target.Request.UpdatedAt = DateTime.UtcNow;
            }
            entity.Status = "accepted";
        }
        else entity.Status = "rejected";
        entity.RespondedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { message = decision == "accept" ? "The appointment schedule was updated." : "The reschedule request was declined.", status = entity.Status });
    }

    private async Task<string?> CheckAlimAvailability(int alimId, DateTime start, int durationMinutes, int ignoredAppointmentId)
    {
        var end = start.AddMinutes(durationMinutes);
        var profile = await db.AlimProfiles.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == alimId);
        var buffer = profile?.BookingBufferMinutes ?? 0;
        var windowStart = start.AddMinutes(-buffer);
        var windowEnd = end.AddMinutes(buffer);
        var weekday = (byte)start.DayOfWeek;
        var availability = await db.AlimAvailability.AsNoTracking().Where(x => x.AlimUserId == alimId).ToListAsync();
        var matchingSlot = availability.Any(slot => !slot.IsBooked && (slot.IsRecurring
            ? slot.Weekday == weekday && slot.StartTime.HasValue && slot.EndTime.HasValue && slot.StartTime.Value <= TimeOnly.FromDateTime(windowStart) && slot.EndTime.Value >= TimeOnly.FromDateTime(windowEnd)
            : slot.StartDateTime.HasValue && slot.EndDateTime.HasValue && slot.StartDateTime.Value <= windowStart && slot.EndDateTime.Value >= windowEnd));
        if (!matchingSlot) return "The proposed time is outside the Alim's available hours.";
        if (availability.Any(slot => slot.IsBooked && !slot.IsRecurring && slot.StartDateTime.HasValue && slot.EndDateTime.HasValue && slot.StartDateTime.Value < windowEnd && slot.EndDateTime.Value > windowStart))
            return "The Alim has marked this time unavailable.";

        var classTimes = await db.QuranEnrollmentScheduleDays.AsNoTracking()
            .Where(x => x.Enrollment!.TeacherId == alimId && x.Enrollment.IsActive && x.Enrollment.Status == "accepted" && x.DayOfWeek == weekday && x.ScheduleTime.HasValue)
            .Select(x => x.ScheduleTime!.Value).ToListAsync();
        if (classTimes.Any(time => start.Date.Add(time.ToTimeSpan()).AddMinutes(-buffer) < end && start.Date.Add(time.ToTimeSpan()).AddHours(1).AddMinutes(buffer) > start))
            return "The proposed time overlaps a Quran class or its booking buffer.";

        var bookedConflict = await db.Appointments.AsNoTracking().Where(x => x.Id != ignoredAppointmentId && x.ServiceRequest!.AlimId == alimId &&
            (x.Status == "scheduled" || x.Status == "in_progress"))
            .AnyAsync(x => x.ScheduledAt.AddMinutes(-buffer) < end && x.ScheduledAt.AddMinutes((x.DurationMinutes ?? x.ServiceRequest!.Service!.DurationMinutes ?? 60) + buffer) > start);
        if (bookedConflict) return "The Alim is already booked at the proposed time.";

        var pendingConflict = await db.ServiceRequests.AsNoTracking().Where(x => x.AlimId == alimId && x.Status == "pending" && x.RequestDate.HasValue && x.RequestTime.HasValue &&
            !db.Appointments.Any(a => a.ServiceRequestId == x.Id))
            .AnyAsync(x => x.RequestDate!.Value.ToDateTime(x.RequestTime!.Value).AddMinutes(-buffer) < end &&
                x.RequestDate!.Value.ToDateTime(x.RequestTime!.Value).AddMinutes((x.Service!.DurationMinutes ?? 60) + buffer) > start);
        if (pendingConflict) return "The Alim has a pending request at the proposed time.";

        if (configuration.GetValue<bool>("Features:PrayerTimesEnabled") && profile is not null)
        {
            var prayers = new (string Name, TimeOnly? Time, TimeOnly? End)[]
            {
                ("Fajr", profile.FajrTime, profile.FajrEndTime), ("Dhuhr", profile.DhuhrTime, profile.DhuhrEndTime),
                ("Jummah", profile.JummahTime, profile.JummahEndTime), ("Asr", profile.AsrTime, profile.AsrEndTime),
                ("Maghrib", profile.MaghribTime, profile.MaghribEndTime), ("Isha", profile.IshaTime, profile.IshaEndTime)
            };
            var prayer = prayers.Any(p =>
            {
                if (!p.Time.HasValue) return false;
                if (p.Name == "Jummah" && start.DayOfWeek != DayOfWeek.Friday) return false;
                var prayerStart = start.Date.Add(p.Time.Value.ToTimeSpan());
                var prayerEnd = start.Date.Add((p.End ?? p.Time.Value.AddHours(1)).ToTimeSpan());
                if (prayerEnd <= prayerStart) prayerEnd = prayerEnd.AddDays(1);
                return prayerStart < end && prayerEnd > start;
            });
            if (prayer) return "The proposed time overlaps the Alim's prayer-time block.";
        }
        return null;
    }

    private static DateTime PakistanNow()
    {
        try { return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, TimeZoneInfo.FindSystemTimeZoneById("Pakistan Standard Time")); }
        catch (TimeZoneNotFoundException) { return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, TimeZoneInfo.FindSystemTimeZoneById("Asia/Karachi")); }
    }
}
