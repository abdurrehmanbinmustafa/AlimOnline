// Ye controller accepted requests ke appointments create aur update karta hai.
using AlimNext.Api.Data;
using AlimNext.Api.Dtos;
using AlimNext.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimNext.Api.Controllers;

[ApiController]
[Route("api/appointments")]
public class AppointmentsController(AlimNextDbContext db) : ControllerBase
{
    // Appointment records ko optional request filter ke saath read karta hai.
    [HttpGet]
    public async Task<ActionResult> GetAll([FromQuery] int? serviceRequestId)
    {
        var query = db.Appointments.AsNoTracking().AsQueryable();
        if (serviceRequestId.HasValue)
        {
            query = query.Where(x => x.ServiceRequestId == serviceRequestId.Value);
        }

        return Ok(await query.OrderByDescending(x => x.ScheduledAt).ToListAsync());
    }

    // Customer aur Aalim ke liye naya appointment create karta hai.
    [HttpPost]
    public async Task<ActionResult<Appointment>> Create(AppointmentCreateRequest request)
    {
        if (request.ServiceRequestId is null)
        {
            var scheduledAt = BuildScheduledAt(request.AppointmentDate, request.AppointmentTime, request.ScheduledAt);
            var serviceRequest = new ServiceRequest
            {
                CustomerId = request.CustomerId,
                AlimId = request.AlimId,
                ServiceId = request.ServiceId,
                Status = "pending",
                Notes = request.Notes,
                CreatedAt = DateTime.UtcNow
            };

            db.ServiceRequests.Add(serviceRequest);
            await db.SaveChangesAsync();

            var entityFromRequest = new Appointment
            {
                ServiceRequestId = serviceRequest.Id,
                ScheduledAt = scheduledAt,
                DurationMinutes = request.DurationMinutes,
                Status = "scheduled",
                CreatedAt = DateTime.UtcNow
            };

            db.Appointments.Add(entityFromRequest);
            await db.SaveChangesAsync();
            return Ok(entityFromRequest);
        }

        var entity = new Appointment
        {
            ServiceRequestId = request.ServiceRequestId.Value,
            ScheduledAt = BuildScheduledAt(request.AppointmentDate, request.AppointmentTime, request.ScheduledAt),
            DurationMinutes = request.DurationMinutes,
            Status = "scheduled",
            CreatedAt = DateTime.UtcNow
        };

        db.Appointments.Add(entity);
        await db.SaveChangesAsync();
        return Ok(entity);
    }

    // Appointment ka status update karta hai, jaise completed ya cancelled.
    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> UpdateStatus(int id, AppointmentStatusUpdateRequest request)
    {
        var entity = await db.Appointments.Include(x => x.ServiceRequest).FirstOrDefaultAsync(x => x.Id == id);
        if (entity is null)
        {
            return NotFound();
        }

        var wasCompleted = entity.Status == "completed";
        var nextStatus = request.Status.Trim().ToLowerInvariant();
        if (nextStatus == "cancelled")
        {
            var serviceRequest = entity.ServiceRequest;
            var reason = request.CancellationReason?.Trim() ?? "";
            if (serviceRequest is null || request.UserId != serviceRequest.CustomerId && request.UserId != serviceRequest.AlimId)
                return Forbid();
            if (entity.Status is "completed" or "cancelled" || serviceRequest.Status is "completed" or "cancelled")
                return Conflict(new { error = "This service is already completed or cancelled." });
            if (string.IsNullOrWhiteSpace(reason) || reason.Length < 10 || reason.Length > 500)
                return BadRequest(new { error = "Please provide a cancellation reason between 10 and 500 characters." });
            if (entity.ScheduledAt <= DateTime.UtcNow.AddHours(5))
                return Conflict(new { error = "This appointment has already started or passed and cannot be cancelled here." });
            var roleLabel = request.UserId == serviceRequest.CustomerId ? "Customer" : "Alim";
            var requestsToCancel = new List<ServiceRequest> { serviceRequest };
            if (request.ApplyToSeries && serviceRequest.IsRecurring)
            {
                var root = serviceRequest.ParentRequestId.HasValue
                    ? await db.ServiceRequests.FirstOrDefaultAsync(x => x.Id == serviceRequest.ParentRequestId.Value)
                    : serviceRequest;
                if (root is not null)
                {
                    var group = root.RequestGroupId;
                    requestsToCancel = await db.ServiceRequests.Where(x => x.Id == root.Id || x.ParentRequestId == root.Id || (group != null && x.RequestGroupId == group))
                        .Where(x => x.Status != "completed" && x.Status != "cancelled")
                        .Where(x => x.RequestDate == null || x.RequestDate >= DateOnly.FromDateTime(DateTime.UtcNow.AddHours(5)))
                        .ToListAsync();
                    if (!requestsToCancel.Any(x => x.Id == serviceRequest.Id)) requestsToCancel.Add(serviceRequest);
                }
            }
            foreach (var requestToCancel in requestsToCancel)
            {
                requestToCancel.Status = "cancelled";
                requestToCancel.Notes = $"{roleLabel} cancelled the appointment. Reason: {reason}";
                requestToCancel.UpdatedAt = DateTime.UtcNow;
                var relatedAppointment = await db.Appointments.FirstOrDefaultAsync(x => x.ServiceRequestId == requestToCancel.Id);
                if (relatedAppointment is not null && relatedAppointment.Status != "completed")
                {
                    relatedAppointment.Status = "cancelled";
                    relatedAppointment.UpdatedAt = DateTime.UtcNow;
                }
            }
        }
        entity.Status = nextStatus;
        if (request.SkipFeedback)
        {
            entity.AlimFeedbackSkipped = true;
        }
        entity.UpdatedAt = DateTime.UtcNow;
        if (entity.Status == "completed")
        {
            var serviceRequest = await db.ServiceRequests.FindAsync(entity.ServiceRequestId);
            if (serviceRequest is not null)
            {
                serviceRequest.Status = "completed";
                serviceRequest.UpdatedAt = entity.UpdatedAt;
                if (!wasCompleted) await ScheduleNextRecurringOccurrence(serviceRequest, entity);
            }
        }
        await db.SaveChangesAsync();
        return Ok(entity);
    }

    // Complete hone wali recurring service ke aglay occurrence ko appointment mein convert karta hai.
    private async Task ScheduleNextRecurringOccurrence(ServiceRequest completedRequest, Appointment completedAppointment)
    {
        var root = completedRequest.ParentRequestId.HasValue
            ? await db.ServiceRequests.FirstOrDefaultAsync(x => x.Id == completedRequest.ParentRequestId.Value)
            : completedRequest;
        if (root is null || !root.IsRecurring || root.AlimId is null || string.IsNullOrWhiteSpace(root.RecurrenceType)) return;
        // All dates in a recurring series are pre-created as child requests. Make sure every remaining
        // occurrence has an appointment, including series accepted before they were scheduled together.
        var precreatedOccurrences = await db.ServiceRequests
            .Where(x => x.ParentRequestId == root.Id && x.Status == "pending")
            .OrderBy(x => x.RequestDate)
            .ToListAsync();
        if (await db.ServiceRequests.AnyAsync(x => x.ParentRequestId == root.Id))
        {
            foreach (var occurrence in precreatedOccurrences)
            {
                occurrence.Status = "accepted";
                occurrence.UpdatedAt = DateTime.UtcNow;
                var existingAppointment = await db.Appointments.FirstOrDefaultAsync(x => x.ServiceRequestId == occurrence.Id);
                if (existingAppointment is null)
                {
                    db.Appointments.Add(new Appointment
                    {
                        ServiceRequestId = occurrence.Id,
                        ScheduledAt = occurrence.RequestDate!.Value.ToDateTime(occurrence.RequestTime ?? TimeOnly.MinValue),
                        DurationMinutes = completedAppointment.DurationMinutes,
                        Status = "scheduled",
                        CreatedAt = DateTime.UtcNow
                    });
                }
                else if (existingAppointment.Status == "cancelled")
                {
                    existingAppointment.Status = "scheduled";
                    existingAppointment.UpdatedAt = DateTime.UtcNow;
                }
            }
            return;
        }

        var currentDate = completedRequest.RequestDate ?? DateOnly.FromDateTime(completedAppointment.ScheduledAt);
        var nextRequest = await db.ServiceRequests
            .Where(x => x.ParentRequestId == root.Id && x.Status == "pending" && x.RequestDate > currentDate)
            .OrderBy(x => x.RequestDate)
            .FirstOrDefaultAsync();

        if (nextRequest is null)
        {
            DateOnly nextDate;
            if (root.RecurrenceType.Equals("weekly", StringComparison.OrdinalIgnoreCase))
            {
                nextDate = currentDate.AddDays(1);
                if (root.RecurrenceDay.HasValue)
                {
                    while ((int)nextDate.DayOfWeek != root.RecurrenceDay.Value) nextDate = nextDate.AddDays(1);
                }
                else
                {
                    nextDate = currentDate.AddDays(7);
                }
            }
            else if (root.RecurrenceType.Equals("monthly", StringComparison.OrdinalIgnoreCase))
            {
                var targetMonth = new DateOnly(currentDate.Year, currentDate.Month, 1).AddMonths(1);
                var requestedDay = root.RecurrenceDate ?? root.StartDate?.Day ?? currentDate.Day;
                nextDate = targetMonth.AddDays(Math.Min(requestedDay, DateTime.DaysInMonth(targetMonth.Year, targetMonth.Month)) - 1);
            }
            else
            {
                return;
            }

            if (root.EndDate.HasValue && nextDate > root.EndDate.Value) return;

            nextRequest = new ServiceRequest
            {
                CustomerId = root.CustomerId,
                AlimId = root.AlimId,
                ServiceId = root.ServiceId,
                Fiqh = root.Fiqh,
                Location = root.Location,
                Latitude = root.Latitude,
                Longitude = root.Longitude,
                RequestDate = nextDate,
                RequestTime = root.RequestTime,
                Notes = root.Notes,
                ParentRequestId = root.Id,
                Status = "pending",
                CreatedAt = DateTime.UtcNow
            };
            db.ServiceRequests.Add(nextRequest);
            await db.SaveChangesAsync();
        }

        if (await db.Appointments.AnyAsync(x => x.ServiceRequestId == nextRequest.Id)) return;

        nextRequest.Status = "accepted";
        nextRequest.UpdatedAt = DateTime.UtcNow;
        db.Appointments.Add(new Appointment
        {
            ServiceRequestId = nextRequest.Id,
            ScheduledAt = nextRequest.RequestDate!.Value.ToDateTime(nextRequest.RequestTime ?? TimeOnly.MinValue),
            DurationMinutes = completedAppointment.DurationMinutes,
            Status = "scheduled",
            CreatedAt = DateTime.UtcNow
        });
    }

    private static DateTime BuildScheduledAt(string? appointmentDate, string? appointmentTime, DateTime? scheduledAt)
    {
        if (scheduledAt.HasValue)
        {
            return scheduledAt.Value;
        }

        if (DateOnly.TryParse(appointmentDate, out var date) && TimeOnly.TryParse(appointmentTime, out var time))
        {
            return date.ToDateTime(time);
        }

        return DateTime.UtcNow;
    }
}
