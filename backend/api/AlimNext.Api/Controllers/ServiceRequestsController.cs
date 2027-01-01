// Ye controller customer service requests ko create, read aur status update karta hai.
using System.Data;
using AlimNext.Api.Data;
using AlimNext.Api.Dtos;
using AlimNext.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimNext.Api.Controllers;

[ApiController]
[Route("api/service-requests")]
public class ServiceRequestsController(AlimNextDbContext db, IConfiguration configuration) : ControllerBase
{
    // Customer ya Aalim ke filters ke mutabiq requests return karta hai.
    [HttpGet]
    public async Task<ActionResult> GetAll([FromQuery] int? customerId, [FromQuery] int? alimId, [FromQuery] string? status)
    {
        if (alimId.HasValue || customerId.HasValue)
        {
            await ExpireElapsedPendingRequests(alimId, customerId);
        }

        var query = db.ServiceRequests.AsNoTracking().AsQueryable();

        if (customerId.HasValue) query = query.Where(x => x.CustomerId == customerId.Value);
        if (alimId.HasValue) query = query.Where(x => x.AlimId == alimId.Value);
        if (!string.IsNullOrWhiteSpace(status)) query = query.Where(x => x.Status == status);
        // Recurrence occurrences are scheduled automatically after the previous appointment is completed.
        if (alimId.HasValue && string.Equals(status, "pending", StringComparison.OrdinalIgnoreCase))
            query = query.Where(x => x.ParentRequestId == null);

        var result = await query
            .OrderByDescending(x => x.CreatedAt)
            .Select(sr => new
            {
                id = sr.Id,
                customerId = sr.CustomerId,
                alimId = sr.AlimId,
                serviceId = sr.ServiceId,
                fiqh = sr.Fiqh,
                location = sr.Location,
                latitude = sr.Latitude,
                longitude = sr.Longitude,
                requestDate = sr.RequestDate.HasValue ? sr.RequestDate.Value.ToString("yyyy-MM-dd") : null,
                requestTime = sr.RequestTime.HasValue ? sr.RequestTime.Value.ToString("HH:mm") : null,
                status = sr.Status,
                notes = sr.Notes,
                isRecurring = sr.IsRecurring || sr.ParentRequest != null,
                recurrenceType = sr.ParentRequest != null ? sr.ParentRequest.RecurrenceType : sr.RecurrenceType,
                recurrenceDay = sr.ParentRequest != null ? sr.ParentRequest.RecurrenceDay : sr.RecurrenceDay,
                recurrenceDate = sr.ParentRequest != null ? sr.ParentRequest.RecurrenceDate : sr.RecurrenceDate,
                startDate = sr.ParentRequest != null ? sr.ParentRequest.StartDate : sr.StartDate,
                endDate = sr.ParentRequest != null ? sr.ParentRequest.EndDate : sr.EndDate,
                parentRequestId = sr.ParentRequestId,
                acceptedAt = db.Appointments
                    .Where(a => a.ServiceRequestId == sr.Id)
                    .OrderByDescending(a => a.CreatedAt)
                    .Select(a => (DateTime?)a.CreatedAt)
                    .FirstOrDefault(),
                createdAt = sr.CreatedAt,
                updatedAt = sr.UpdatedAt,
                customer = sr.Customer == null ? null : new
                {
                    id = sr.Customer.Id,
                    fullName = sr.Customer.FullName,
                    email = sr.Customer.Email,
                    phone = sr.Customer.Phone,
                    city = sr.Customer.City,
                    fiqh = sr.Customer.Fiqh,
                    ratingAvg = db.Reviews.Where(r => r.RevieweeId == sr.CustomerId).Select(r => (double?)r.Rating).Average(),
                    ratingCount = db.Reviews.Count(r => r.RevieweeId == sr.CustomerId),
                    trustedReviewer = db.Reviews.Where(review => review.ReviewerId == sr.CustomerId && review.Rating >= 4 && review.AppointmentId.HasValue && db.Appointments.Any(appointment => appointment.Id == review.AppointmentId && appointment.Status == "completed" && appointment.ServiceRequest != null && appointment.ServiceRequest.Status == "completed")).Select(review => review.AppointmentId).Distinct().Count() >= 5
                },
                alim = sr.Alim == null ? null : new
                {
                    id = sr.Alim.Id,
                    fullName = sr.Alim.FullName,
                    avatarUrl = sr.Alim.AvatarUrl,
                    email = customerId.HasValue && !sr.Alim.ShowEmailToCustomers ? null : sr.Alim.Email,
                    phone = customerId.HasValue && !sr.Alim.ShowPhoneToCustomers ? null : sr.Alim.Phone,
                    city = sr.Alim.City,
                    fiqh = sr.Alim.Fiqh,
                    trustedReviewer = db.Reviews.Where(review => review.ReviewerId == sr.AlimId && review.Rating >= 4 && review.AppointmentId.HasValue && db.Appointments.Any(appointment => appointment.Id == review.AppointmentId && appointment.Status == "completed" && appointment.ServiceRequest != null && appointment.ServiceRequest.Status == "completed")).Select(review => review.AppointmentId).Distinct().Count() >= 5
                },
                service = sr.Service == null ? null : new
                {
                    id = sr.Service.Id,
                    name = sr.Service.Name,
                    durationMinutes = sr.Service.DurationMinutes,
                    price = db.AlimServices
                        .Where(assignment => assignment.AlimUserId == sr.AlimId && assignment.ServiceId == sr.ServiceId)
                        .Select(assignment => assignment.PriceOverride)
                        .FirstOrDefault() ?? sr.Service.Price
                },
                appointment = db.Appointments
                    .Where(a => a.ServiceRequestId == sr.Id)
                    .OrderByDescending(a => a.CreatedAt)
                    .Select(a => new
                    {
                        id = a.Id,
                        serviceRequestId = a.ServiceRequestId,
                        scheduledAt = a.ScheduledAt,
                        startedAt = a.ScheduledAt,
                        endsAt = a.DurationMinutes.HasValue ? (DateTime?)a.ScheduledAt.AddMinutes(a.DurationMinutes.Value) : null,
                        completedAt = a.Status == "completed" ? a.UpdatedAt : null,
                        durationMinutes = a.DurationMinutes,
                        status = a.Status,
                        alimFeedbackSkipped = a.AlimFeedbackSkipped,
                        isFinished = a.Status == "completed",
                        customerCanReview = a.Status == "completed" ? !db.Reviews.Any(r => r.AppointmentId == a.Id && r.ReviewerId == sr.CustomerId && r.RevieweeId == sr.AlimId) : false,
                        alimCanReview = a.Status == "completed" ? !db.Reviews.Any(r => r.AppointmentId == a.Id && r.ReviewerId == sr.AlimId && r.RevieweeId == sr.CustomerId) : false,
                        customerReviewed = db.Reviews.Any(r => r.AppointmentId == a.Id && r.ReviewerId == sr.CustomerId && r.RevieweeId == sr.AlimId),
                        alimReviewed = db.Reviews.Any(r => r.AppointmentId == a.Id && r.ReviewerId == sr.AlimId && r.RevieweeId == sr.CustomerId)
                        ,alimFeedback = db.Reviews
                            .Where(r => r.AppointmentId == a.Id && r.ReviewerId == sr.AlimId && r.RevieweeId == sr.CustomerId)
                            .OrderByDescending(r => r.CreatedAt)
                            .Select(r => new { rating = r.Rating, comment = r.Comment, createdAt = r.CreatedAt })
                            .FirstOrDefault()
                        ,customerFeedback = db.Reviews
                            .Where(r => r.AppointmentId == a.Id && r.ReviewerId == sr.CustomerId && r.RevieweeId == sr.AlimId)
                            .OrderByDescending(r => r.CreatedAt)
                            .Select(r => new { rating = r.Rating, comment = r.Comment, createdAt = r.CreatedAt })
                            .FirstOrDefault()
                    })
                    .FirstOrDefault()
            })
            .ToListAsync();

        return Ok(result);
    }

    // Aalim ke accepted request ko appointment mein convert karta hai.
    [HttpPost("{id:int}/accept")]
    public async Task<IActionResult> Accept(int id, ServiceRequestAcceptRequest request)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var entity = await db.ServiceRequests
            .Include(x => x.Service)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (entity is null)
        {
            return NotFound();
        }

        List<ServiceRequest> groupedRequests = [];
        if (entity.RequestGroupId.HasValue)
        {
            groupedRequests = await db.ServiceRequests
                .FromSqlInterpolated($"SELECT * FROM dbo.service_requests WITH (UPDLOCK, HOLDLOCK) WHERE request_group_id = {entity.RequestGroupId.Value}")
                .ToListAsync();
            entity = groupedRequests.FirstOrDefault(x => x.Id == id);
            if (entity is null) return NotFound();
        }

        if (entity.Status != "pending")
        {
            return Conflict(new { error = "This request is no longer available to accept." });
        }

        if (HasRequestTimeElapsed(entity))
        {
            entity.Status = "cancelled";
            entity.Notes = "Request expired because the scheduled time passed without an Alim response.";
            entity.UpdatedAt = DateTime.UtcNow;
            await db.SaveChangesAsync();
            return Conflict(new { error = "This request expired because its scheduled time has passed." });
        }

        var alimId = request.AlimId ?? entity.AlimId;
        if (!alimId.HasValue)
        {
            return BadRequest(new { error = "Alim id is required." });
        }

        if (entity.AlimId.HasValue && entity.AlimId.Value != alimId.Value)
            return Forbid();

        var recurringOccurrences = entity.IsRecurring
            ? await db.ServiceRequests.Where(x => x.ParentRequestId == entity.Id && x.Status == "pending").OrderBy(x => x.RequestDate).ToListAsync()
            : [];
        var durationMinutes = request.DurationMinutes
            ?? entity.Service?.DurationMinutes
            ?? 60;
        var requestsToSchedule = new[] { entity }.Concat(recurringOccurrences);
        var prayerTimesEnabled = configuration.GetValue<bool>("Features:PrayerTimesEnabled");
        var alimPrayerProfile = prayerTimesEnabled
            ? await db.AlimProfiles.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == alimId.Value)
            : null;
        foreach (var occurrence in requestsToSchedule)
        {
            var occurrenceAt = BuildScheduledAt(occurrence.RequestDate, occurrence.RequestTime);
            if (prayerTimesEnabled)
            {
                var prayerConflict = GetPrayerTimeConflict(alimPrayerProfile, occurrenceAt, occurrenceAt.AddMinutes(durationMinutes));
                if (prayerConflict is not null)
                    return Conflict(new { error = $"This time overlaps the Alim's {prayerConflict} prayer time. Choose another time." });
            }
            if (await IsScheduleUnavailable(alimId.Value, occurrenceAt, durationMinutes, occurrence.Id))
                return Conflict(new { error = "This Alim is already booked for a Quran class or another service during one of these recurring times." });
        }

        var scheduledAt = BuildScheduledAt(entity.RequestDate, entity.RequestTime);

        var now = DateTime.UtcNow;
        entity.Status = "accepted";
        entity.UpdatedAt = now;
        if (entity.RequestGroupId.HasValue)
        {
            var losingRequests = groupedRequests.Where(x => x.Id != entity.Id && x.Status == "pending").ToList();
            foreach (var losingRequest in losingRequests)
            {
                losingRequest.Status = "unavailable";
                losingRequest.UpdatedAt = now;
            }

            var losingIds = losingRequests.Select(x => x.Id).ToList();
            if (losingIds.Count > 0)
            {
                var futureOccurrences = await db.ServiceRequests
                    .Where(x => x.ParentRequestId.HasValue && losingIds.Contains(x.ParentRequestId.Value) && x.Status == "pending")
                    .ToListAsync();
                foreach (var occurrence in futureOccurrences)
                {
                    occurrence.Status = "unavailable";
                    occurrence.UpdatedAt = now;
                }
            }
        }

        var appointment = await db.Appointments.FirstOrDefaultAsync(x => x.ServiceRequestId == entity.Id);
        if (appointment is null)
        {
            appointment = new Appointment
            {
                ServiceRequestId = entity.Id,
                ScheduledAt = scheduledAt,
                DurationMinutes = durationMinutes,
                Status = "scheduled",
                CreatedAt = DateTime.UtcNow
            };
            db.Appointments.Add(appointment);
        }
        else
        {
            appointment.ScheduledAt = scheduledAt;
            appointment.DurationMinutes = durationMinutes;
            if (appointment.Status == "cancelled")
            {
                appointment.Status = "scheduled";
            }
            appointment.UpdatedAt = DateTime.UtcNow;
        }

        foreach (var occurrence in recurringOccurrences)
        {
            occurrence.Status = "accepted";
            occurrence.UpdatedAt = now;
            var occurrenceAppointment = await db.Appointments.FirstOrDefaultAsync(x => x.ServiceRequestId == occurrence.Id);
            if (occurrenceAppointment is null)
            {
                db.Appointments.Add(new Appointment
                {
                    ServiceRequestId = occurrence.Id,
                    ScheduledAt = BuildScheduledAt(occurrence.RequestDate, occurrence.RequestTime),
                    DurationMinutes = durationMinutes,
                    Status = "scheduled",
                    CreatedAt = now
                });
            }
            else
            {
                occurrenceAppointment.ScheduledAt = BuildScheduledAt(occurrence.RequestDate, occurrence.RequestTime);
                occurrenceAppointment.DurationMinutes = durationMinutes;
                occurrenceAppointment.Status = "scheduled";
                occurrenceAppointment.UpdatedAt = now;
            }
        }

        await db.SaveChangesAsync();
        await transaction.CommitAsync();

        return Ok(new
        {
            requestId = entity.Id,
            serviceRequestId = entity.Id,
            appointmentId = appointment.Id,
            scheduledAt = appointment.ScheduledAt,
            durationMinutes = appointment.DurationMinutes,
            appointmentsCreated = 1 + recurringOccurrences.Count,
            status = entity.Status
        });
    }

    // ID ke zariye ek request ka detail record return karta hai.
    [HttpGet("{id:int}")]
    public async Task<ActionResult<ServiceRequest>> GetById(int id)
    {
        var request = await db.ServiceRequests.FindAsync(id);
        return request is null ? NotFound() : Ok(request);
    }

    // One-time ya recurring service request database mein save karta hai.
    [HttpPost]
    public async Task<ActionResult<ServiceRequest>> Create(ServiceRequestCreateRequest request)
    {
        var alimIds = (request.AlimIds is { Count: > 0 } ? request.AlimIds : request.AlimId.HasValue ? [request.AlimId.Value] : [])
            .Distinct()
            .ToList();
        if (alimIds.Count == 0)
            return BadRequest(new { error = "Select at least one Alim." });

        var location = request.LocationAddress ?? request.Location;
        var requestDate = ParseDate(request.RequestDate);
        var requestTime = ParseTime(request.RequestTime);
        if (requestTime.HasValue && requestTime.Value.Minute != 0)
        {
            return BadRequest(new { error = "Service requests must start on the hour (minutes must be 00)." });
        }
        var startDate = ParseDate(request.StartDate) ?? requestDate;
        var endDate = ParseDate(request.EndDate);

        if (request.IsRecurring && request.RecurrenceType is not ("weekly" or "monthly"))
        {
            return BadRequest(new { error = "Recurrence type must be weekly or monthly." });
        }
        if (request.IsRecurring && request.RecurrenceType == "weekly" && (!request.RecurrenceDay.HasValue || request.RecurrenceDay.Value > 6))
            return BadRequest(new { error = "Recurring weekday must be between 0 and 6." });
        if (request.IsRecurring && request.RecurrenceType == "monthly" && request.RecurrenceDate is < 1 or > 31)
            return BadRequest(new { error = "Recurring day of month must be between 1 and 31." });
        if (request.IsRecurring && !startDate.HasValue)
        {
            return BadRequest(new { error = "A start date is required for recurring requests." });
        }

        if (!await db.Users.AnyAsync(x => x.Id == request.CustomerId && x.Role == "customer"))
        {
            return BadRequest(new { error = "Invalid customer. Please sign in again." });
        }

        if (await db.Users.CountAsync(x => alimIds.Contains(x.Id) && x.Role == "alim") != alimIds.Count)
        {
            return BadRequest(new { error = "One or more selected Alims were not found." });
        }

        if (request.ServiceId.HasValue && !await db.Services.AnyAsync(x => x.Id == request.ServiceId.Value && x.IsActive))
        {
            return BadRequest(new { error = "Selected service was not found. Please go back and choose a service again." });
        }

        var serviceDuration = request.ServiceId.HasValue
            ? await db.Services.Where(x => x.Id == request.ServiceId.Value).Select(x => x.DurationMinutes).FirstOrDefaultAsync() ?? 60
            : 60;
        var prayerTimesEnabled = configuration.GetValue<bool>("Features:PrayerTimesEnabled");
        var prayerProfiles = prayerTimesEnabled
            ? await db.AlimProfiles.AsNoTracking().Where(x => alimIds.Contains(x.UserId)).ToDictionaryAsync(x => x.UserId)
            : new Dictionary<int, AlimProfile>();
        if (requestDate.HasValue && requestTime.HasValue)
        {
            foreach (var date in GetRequestedDates(requestDate.Value, request.IsRecurring, request.RecurrenceType, request.RecurrenceDay, request.RecurrenceDate, endDate))
            {
                var slotStart = date.ToDateTime(requestTime.Value);
                foreach (var alimId in alimIds)
                {
                    if (prayerTimesEnabled)
                    {
                        var prayerConflict = GetPrayerTimeConflict(prayerProfiles.GetValueOrDefault(alimId), slotStart, slotStart.AddMinutes(serviceDuration));
                        if (prayerConflict is not null)
                            return Conflict(new { error = $"The selected time overlaps an Alim's {prayerConflict} prayer time. Choose another Alim or time." });
                    }
                    if (await IsScheduleUnavailable(alimId, slotStart, serviceDuration))
                        return Conflict(new { error = "One of the selected Alims is already booked for a Quran class or another service during that time. Remove them or choose another time." });
                }
            }
        }

        var requestGroupId = alimIds.Count > 1 ? Guid.NewGuid() : (Guid?)null;
        var entities = alimIds.Select(alimId => new ServiceRequest
        {
            CustomerId = request.CustomerId,
            AlimId = alimId,
            ServiceId = request.ServiceId,
            Fiqh = request.Fiqh,
            Location = location,
            Latitude = request.Latitude,
            Longitude = request.Longitude,
            RequestDate = requestDate,
            RequestTime = requestTime,
            Notes = request.Notes,
            IsRecurring = request.IsRecurring,
            RecurrenceType = request.IsRecurring ? request.RecurrenceType!.Trim().ToLowerInvariant() : null,
            RecurrenceDay = request.RecurrenceDay,
            RecurrenceDate = request.RecurrenceDate,
            StartDate = startDate,
            EndDate = endDate,
            RequestGroupId = requestGroupId,
            Status = "pending",
            CreatedAt = DateTime.UtcNow
        }).ToList();

        db.ServiceRequests.AddRange(entities);
        await db.SaveChangesAsync();

        foreach (var entity in entities)
        {
          if (entity.IsRecurring && entity.StartDate.HasValue)
          {
            var occurrenceEnd = entity.EndDate ?? entity.StartDate.Value.AddMonths(3);
            var occurrenceDate = entity.StartDate.Value.AddDays(1);
            if (entity.RecurrenceType == "weekly" && entity.RecurrenceDay.HasValue)
            {
                while ((int)occurrenceDate.DayOfWeek != entity.RecurrenceDay.Value) occurrenceDate = occurrenceDate.AddDays(1);
            }
            else if (entity.RecurrenceType == "monthly")
            {
                var targetDay = entity.RecurrenceDate ?? entity.StartDate.Value.Day;
                occurrenceDate = new DateOnly(entity.StartDate.Value.Year, entity.StartDate.Value.Month, 1)
                    .AddDays(Math.Min(targetDay, DateTime.DaysInMonth(entity.StartDate.Value.Year, entity.StartDate.Value.Month)) - 1);
                if (occurrenceDate <= entity.StartDate.Value)
                {
                    var nextMonth = occurrenceDate.AddMonths(1);
                    occurrenceDate = new DateOnly(nextMonth.Year, nextMonth.Month, 1)
                        .AddDays(Math.Min(targetDay, DateTime.DaysInMonth(nextMonth.Year, nextMonth.Month)) - 1);
                }
            }
            var occurrences = new List<ServiceRequest>();
            while (occurrenceDate <= occurrenceEnd && occurrences.Count < 100)
            {
                occurrences.Add(new ServiceRequest
                {
                    CustomerId = entity.CustomerId, AlimId = entity.AlimId, ServiceId = entity.ServiceId, Fiqh = entity.Fiqh,
                    Location = entity.Location, Latitude = entity.Latitude, Longitude = entity.Longitude, RequestDate = occurrenceDate,
                    RequestTime = entity.RequestTime, Notes = entity.Notes, ParentRequestId = entity.Id, Status = "pending", CreatedAt = DateTime.UtcNow
                });

                if (entity.RecurrenceType == "monthly")
                {
                    var targetDay = entity.RecurrenceDate ?? entity.StartDate.Value.Day;
                    var nextMonth = occurrenceDate.AddMonths(1);
                    occurrenceDate = new DateOnly(nextMonth.Year, nextMonth.Month, 1)
                        .AddDays(Math.Min(targetDay, DateTime.DaysInMonth(nextMonth.Year, nextMonth.Month)) - 1);
                }
                else
                {
                    occurrenceDate = occurrenceDate.AddDays(7);
                }
            }

            if (occurrences.Count > 0)
            {
                db.ServiceRequests.AddRange(occurrences);
            }
          }
        }
        await db.SaveChangesAsync();
        return Ok(entities);
    }

    // Request ka pending, accepted, rejected ya cancelled status update karta hai.
    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> UpdateStatus(int id, ServiceRequestStatusUpdateRequest request)
    {
        var entity = await db.ServiceRequests.FindAsync(id);
        if (entity is null)
        {
            return NotFound();
        }

        entity.Status = request.Status.Trim().ToLowerInvariant();
        entity.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(entity);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> EditPendingRequest(int id, ServiceRequestEditRequest input)
    {
        var entity = await db.ServiceRequests.Include(x => x.Service).FirstOrDefaultAsync(x => x.Id == id);
        if (entity is null) return NotFound(new { error = "Request not found." });
        if (entity.CustomerId != input.CustomerId) return Forbid();
        if (entity.Status != "pending") return Conflict(new { error = "Only a pending request can be edited." });

        var requestDate = ParseDate(input.RequestDate);
        var requestTime = ParseTime(input.RequestTime);
        if (!requestDate.HasValue || !requestTime.HasValue)
            return BadRequest(new { error = "Choose a valid date and time." });
        if (requestTime.Value.Minute != 0)
            return BadRequest(new { error = "Choose an hour on the hour (minutes must be 00)." });
        if (requestDate.Value.ToDateTime(requestTime.Value) <= DateTime.UtcNow.AddHours(5))
            return BadRequest(new { error = "Choose a future date and time." });

        var duration = entity.Service?.DurationMinutes ?? 60;
        var scheduledAt = requestDate.Value.ToDateTime(requestTime.Value);
        var prayerTimesEnabled = configuration.GetValue<bool>("Features:PrayerTimesEnabled");
        var seriesRoot = entity.ParentRequestId.HasValue
            ? await db.ServiceRequests.FirstOrDefaultAsync(x => x.Id == entity.ParentRequestId.Value)
            : entity;
        if (input.ApplyToSeries && (seriesRoot is null || !seriesRoot.IsRecurring || entity.ParentRequestId.HasValue))
            return BadRequest(new { error = "Edit the recurring series from its first request." });

        var targets = new List<ServiceRequest> { entity };
        var dayShift = 0;
        if (input.ApplyToSeries && seriesRoot?.RequestDate is DateOnly seriesStart)
        {
            dayShift = requestDate.Value.DayNumber - seriesStart.DayNumber;
            targets = await db.ServiceRequests.Where(x => (x.Id == seriesRoot.Id || x.ParentRequestId == seriesRoot.Id) && x.Status == "pending" && x.RequestDate >= seriesStart)
                .OrderBy(x => x.RequestDate).ToListAsync();
            if (targets.Count == 0) return Conflict(new { error = "There are no pending sessions left in this series." });
        }

        foreach (var target in targets)
        {
            var targetDate = target.Id == entity.Id ? requestDate.Value : target.RequestDate!.Value.AddDays(dayShift);
            var targetStart = targetDate.ToDateTime(requestTime.Value);
            if (target.AlimId.HasValue && await IsScheduleUnavailable(target.AlimId.Value, targetStart, target.Service?.DurationMinutes ?? duration, target.Id))
                return Conflict(new { error = "The Alim is unavailable for one of these sessions. Choose another time or edit one session only." });
            if (prayerTimesEnabled && target.AlimId.HasValue)
            {
                var profile = await db.AlimProfiles.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == target.AlimId.Value);
                var conflict = GetPrayerTimeConflict(profile, targetStart, targetStart.AddMinutes(target.Service?.DurationMinutes ?? duration));
                if (conflict is not null) return Conflict(new { error = $"The selected time overlaps the Alim's {conflict} prayer time." });
            }
        }

        var locationAddress = input.LocationAddress?.Trim();
        if (!string.Equals(entity.Location?.Trim(), locationAddress, StringComparison.OrdinalIgnoreCase))
        {
            entity.Latitude = null;
            entity.Longitude = null;
        }
        foreach (var target in targets)
        {
            target.RequestDate = target.Id == entity.Id ? requestDate : target.RequestDate!.Value.AddDays(dayShift);
            target.RequestTime = requestTime;
            target.Location = locationAddress;
            target.Notes = input.Notes?.Trim();
            if (!string.Equals(entity.Location?.Trim(), locationAddress, StringComparison.OrdinalIgnoreCase))
            {
                target.Latitude = null;
                target.Longitude = null;
            }
            target.UpdatedAt = DateTime.UtcNow;
        }
        if (input.ApplyToSeries && seriesRoot is not null)
        {
            seriesRoot.StartDate = requestDate;
            if (seriesRoot.EndDate.HasValue) seriesRoot.EndDate = seriesRoot.EndDate.Value.AddDays(dayShift);
            if (seriesRoot.RecurrenceType == "weekly") seriesRoot.RecurrenceDay = (byte)requestDate.Value.DayOfWeek;
            else if (seriesRoot.RecurrenceType == "monthly") seriesRoot.RecurrenceDate = (byte)requestDate.Value.Day;
            seriesRoot.UpdatedAt = DateTime.UtcNow;
        }
        await db.SaveChangesAsync();
        return Ok(new { message = input.ApplyToSeries ? $"{targets.Count} pending sessions updated." : "Pending request updated.", id = entity.Id, requestDate = requestDate.Value.ToString("yyyy-MM-dd"), requestTime = requestTime.Value.ToString("HH:mm"), entity.Location, entity.Latitude, entity.Longitude, entity.Notes, entity.RecurrenceDay, entity.RecurrenceDate, entity.StartDate, updatedCount = targets.Count });
    }

    private async Task ExpireElapsedPendingRequests(int? alimId = null, int? customerId = null)
    {
        var pendingQuery = db.ServiceRequests.Where(x => x.Status == "pending" && x.RequestDate.HasValue && x.RequestTime.HasValue);
        if (alimId.HasValue) pendingQuery = pendingQuery.Where(x => x.AlimId == alimId.Value);
        if (customerId.HasValue) pendingQuery = pendingQuery.Where(x => x.CustomerId == customerId.Value);
        var pending = await pendingQuery.ToListAsync();
        var expired = pending.Where(HasRequestTimeElapsed).ToList();
        if (expired.Count == 0) return;

        var now = DateTime.UtcNow;
        foreach (var request in expired)
        {
            request.Status = "cancelled";
            request.Notes = "Request expired because the scheduled time passed without an Alim response.";
            request.UpdatedAt = now;
        }
        await db.SaveChangesAsync();
    }

    private static bool HasRequestTimeElapsed(ServiceRequest request)
    {
        if (!request.RequestDate.HasValue || !request.RequestTime.HasValue) return false;
        // Service request dates and times are entered in Pakistan local time.
        var pakistanNow = DateTime.UtcNow.AddHours(5);
        return request.RequestDate.Value.ToDateTime(request.RequestTime.Value) <= pakistanNow;
    }

    // User ki date string ko safe DateOnly value mein parse karta hai.
    private static DateOnly? ParseDate(string? value)
        => DateOnly.TryParse(value, out var parsed) ? parsed : null;

    // User ke time text ko safe TimeOnly value mein parse karta hai.
    private static TimeOnly? ParseTime(string? value)
    {
        if (TimeOnly.TryParse(value, out var parsed))
        {
            return parsed;
        }

        return null;
    }

    // Date aur time ko appointment scheduling ke DateTime mein combine karta hai.
    private static DateTime BuildScheduledAt(DateOnly? requestDate, TimeOnly? requestTime)
    {
        if (requestDate.HasValue && requestTime.HasValue)
        {
            return requestDate.Value.ToDateTime(requestTime.Value);
        }

        if (requestDate.HasValue)
        {
            return requestDate.Value.ToDateTime(TimeOnly.MinValue);
        }

        return DateTime.UtcNow;
    }

    private async Task<bool> IsScheduleUnavailable(int alimId, DateTime start, int durationMinutes, int? ignoredRequestId = null)
    {
        var end = start.AddMinutes(durationMinutes);
        var alimProfile = await db.AlimProfiles.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == alimId);
        // Alim ne profile mein not available kiya ho to booking nahi.
        if (alimProfile is not null && !alimProfile.IsAvailable) return true;
        // Weekend off: Saturday/Sunday booking nahi hogi.
        if (alimProfile?.WeekendOff == true && start.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday) return true;
        // Next-week date slots us date par weekly template ko override
        // karte hain: date slots hon aur time un mein na ho to unavailable.
        var dateSlotsThatDay = await db.AlimAvailability.AsNoTracking()
            .Where(x => x.AlimUserId == alimId && !x.IsRecurring && !x.IsBooked &&
                x.StartDateTime.HasValue && x.EndDateTime.HasValue &&
                x.StartDateTime.Value.Date == start.Date)
            .Select(x => new { x.StartDateTime, x.EndDateTime }).ToListAsync();
        if (dateSlotsThatDay.Count > 0 &&
            !dateSlotsThatDay.Any(x => x.StartDateTime!.Value <= start && x.EndDateTime!.Value >= end)) return true;
        var bufferMinutes = alimProfile?.BookingBufferMinutes ?? 0;
        var blocks = await db.AlimAvailability.AsNoTracking().Where(x => x.AlimUserId == alimId && !x.IsRecurring && x.IsBooked && x.StartDateTime.HasValue && x.EndDateTime.HasValue && x.StartDateTime < end && x.EndDateTime > start).AnyAsync();
        if (blocks) return true;
        var weekday = (byte)start.DayOfWeek;
        var classes = await db.QuranEnrollmentScheduleDays.AsNoTracking()
            .Where(x => x.Enrollment!.TeacherId == alimId && x.Enrollment.IsActive && x.Enrollment.Status == "accepted" && x.DayOfWeek == weekday && x.ScheduleTime.HasValue)
            .Select(x => x.ScheduleTime!.Value)
            .ToListAsync();
        if (classes.Any(time =>
        {
            var classStart = start.Date.Add(time.ToTimeSpan());
            return classStart.AddMinutes(-bufferMinutes) < end && classStart.AddHours(1 + bufferMinutes / 60d) > start;
        })) return true;

        var from = start.Date.AddDays(-1);
        var until = end.Date.AddDays(1);
        var appointments = await db.Appointments.AsNoTracking()
            .Where(x => x.ServiceRequest!.AlimId == alimId && (x.Status == "scheduled" || x.Status == "in_progress") && x.ScheduledAt >= from && x.ScheduledAt < until && (!ignoredRequestId.HasValue || x.ServiceRequestId != ignoredRequestId.Value))
            .Select(x => new { x.ScheduledAt, duration = x.DurationMinutes ?? x.ServiceRequest!.Service!.DurationMinutes ?? 60 })
            .ToListAsync();
        if (appointments.Any(x => x.ScheduledAt.AddMinutes(-bufferMinutes) < end && x.ScheduledAt.AddMinutes(x.duration + bufferMinutes) > start)) return true;

        var pending = await db.ServiceRequests.AsNoTracking()
            .Where(x => x.AlimId == alimId && x.Status == "pending" && x.RequestDate.HasValue && x.RequestTime.HasValue && (!ignoredRequestId.HasValue || x.Id != ignoredRequestId.Value) && !db.Appointments.Any(a => a.ServiceRequestId == x.Id))
            .Select(x => new { x.RequestDate, x.RequestTime, duration = x.Service!.DurationMinutes ?? 60 })
            .ToListAsync();
        return pending.Any(x =>
        {
            var pendingStart = x.RequestDate!.Value.ToDateTime(x.RequestTime!.Value);
            return pendingStart >= from && pendingStart < until && pendingStart.AddMinutes(-bufferMinutes) < end && pendingStart.AddMinutes(x.duration + bufferMinutes) > start;
        });
    }

    private static string? GetPrayerTimeConflict(AlimProfile? profile, DateTime start, DateTime end)
    {
        if (profile is null) return null;
        var prayers = new (string Name, TimeOnly? Time, TimeOnly? End)[]
        {
            ("Fajr", profile.FajrTime, profile.FajrEndTime), ("Dhuhr", profile.DhuhrTime, profile.DhuhrEndTime),
            ("Jummah", profile.JummahTime, profile.JummahEndTime),
            ("Asr", profile.AsrTime, profile.AsrEndTime), ("Maghrib", profile.MaghribTime, profile.MaghribEndTime),
            ("Isha", profile.IshaTime, profile.IshaEndTime)
        };
        for (var date = start.Date; date <= end.Date; date = date.AddDays(1))
        {
            var conflict = prayers.FirstOrDefault(prayer =>
            {
                if (!prayer.Time.HasValue) return false;
                if (prayer.Name == "Jummah" && date.DayOfWeek != DayOfWeek.Friday) return false;
                var prayerStart = date.Add(prayer.Time.Value.ToTimeSpan());
                var prayerEnd = date.Add((prayer.End ?? prayer.Time.Value.AddHours(1)).ToTimeSpan());
                if (prayerEnd <= prayerStart) prayerEnd = prayerEnd.AddDays(1);
                return prayerStart < end && prayerEnd > start;
            });
            if (conflict.Name is not null) return conflict.Name;
        }
        return null;
    }

    private List<DateOnly> GetRequestedDates(DateOnly startDate, bool recurring, string? recurrenceType, byte? recurrenceDay, byte? recurrenceDate, DateOnly? endDate)
    {
        var dates = new List<DateOnly> { startDate };
        if (!recurring) return dates;
        var occurrenceEnd = endDate ?? startDate.AddMonths(3);
        var occurrenceDate = startDate.AddDays(1);
        if (string.Equals(recurrenceType, "weekly", StringComparison.OrdinalIgnoreCase) && recurrenceDay.HasValue)
        {
            while ((int)occurrenceDate.DayOfWeek != recurrenceDay.Value) occurrenceDate = occurrenceDate.AddDays(1);
        }
        else if (string.Equals(recurrenceType, "monthly", StringComparison.OrdinalIgnoreCase))
        {
            var targetDay = recurrenceDate ?? startDate.Day;
            occurrenceDate = new DateOnly(startDate.Year, startDate.Month, 1)
                .AddDays(Math.Min(targetDay, DateTime.DaysInMonth(startDate.Year, startDate.Month)) - 1);
            if (occurrenceDate <= startDate)
            {
                var nextMonth = occurrenceDate.AddMonths(1);
                occurrenceDate = new DateOnly(nextMonth.Year, nextMonth.Month, 1)
                    .AddDays(Math.Min(targetDay, DateTime.DaysInMonth(nextMonth.Year, nextMonth.Month)) - 1);
            }
        }
        while (occurrenceDate <= occurrenceEnd && dates.Count < 100)
        {
            dates.Add(occurrenceDate);
            if (string.Equals(recurrenceType, "monthly", StringComparison.OrdinalIgnoreCase))
            {
                var targetDay = recurrenceDate ?? startDate.Day;
                var nextMonth = occurrenceDate.AddMonths(1);
                occurrenceDate = new DateOnly(nextMonth.Year, nextMonth.Month, 1)
                    .AddDays(Math.Min(targetDay, DateTime.DaysInMonth(nextMonth.Year, nextMonth.Month)) - 1);
            }
            else occurrenceDate = occurrenceDate.AddDays(7);
        }
        return dates;
    }
}
