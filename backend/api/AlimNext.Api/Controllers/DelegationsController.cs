using AlimNext.Api.Data;
using AlimNext.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimNext.Api.Controllers;

[ApiController]
[Route("api/delegations")]
public class DelegationsController(AlimNextDbContext db) : ControllerBase
{
    public record CreateDelegationRequest(int SubstituteAlimId, string Reason, string? SubstituteNote, DateTime? ProposedScheduledAt);
    public record DelegationDecision(string Decision);

    [HttpGet("service-candidates")]
    public async Task<IActionResult> Candidates([FromQuery] int appointmentId, [FromQuery] int alimId,
        [FromQuery] string? search = null, [FromQuery] string? fiqh = null, [FromQuery] string? area = null,
        [FromQuery] double? radiusKm = null, [FromQuery] bool availabilityOnly = true, [FromQuery] decimal? minRating = null,
        [FromQuery] DateTime? scheduledAt = null)
    {
        var appointment = await db.Appointments.Include(x => x.ServiceRequest).ThenInclude(x => x!.Service)
            .FirstOrDefaultAsync(x => x.Id == appointmentId && x.ServiceRequest!.AlimId == alimId);
        if (appointment?.ServiceRequest?.ServiceId is not int serviceId) return NotFound(new { error = "Appointment not found." });

        var start = scheduledAt ?? appointment.ScheduledAt;
        var end = start.AddMinutes(appointment.DurationMinutes ?? appointment.ServiceRequest.Service?.DurationMinutes ?? 60);
        var weekday = (byte)start.DayOfWeek;
        var startTime = TimeOnly.FromDateTime(start);
        var endTime = TimeOnly.FromDateTime(end);
        var userRows = await db.Users.AsNoTracking().Where(x => x.Id != alimId && x.IsActive && x.Role == "alim")
            .Select(x => new { x.Id, x.FullName, x.Phone, x.City, x.Fiqh,
                Area = x.AlimProfile == null ? null : x.AlimProfile.Area,
                Latitude = x.AlimProfile == null ? null : x.AlimProfile.Latitude,
                Longitude = x.AlimProfile == null ? null : x.AlimProfile.Longitude,
                Radius = x.AlimProfile == null ? 25m : x.AlimProfile.SearchRadiusKm,
                Rating = x.AlimProfile == null ? 0m : x.AlimProfile.RatingAvg,
                RatingCount = x.AlimProfile == null ? 0 : x.AlimProfile.RatingCount })
            .ToListAsync();
        var candidateIds = userRows.Select(x => x.Id).ToList();
        var serviceIds = await db.AlimServices.AsNoTracking().Where(x => x.ServiceId == serviceId && candidateIds.Contains(x.AlimUserId))
            .Select(x => x.AlimUserId).ToListAsync();
        var availability = await db.AlimAvailability.AsNoTracking().Where(x => candidateIds.Contains(x.AlimUserId) && !x.IsBooked).ToListAsync();
        var busyIds = await db.Appointments.AsNoTracking().Where(x => x.Id != appointmentId && x.ScheduledAt < end &&
            x.ScheduledAt.AddMinutes(x.DurationMinutes ?? 60) > start && (x.Status == "scheduled" || x.Status == "in_progress"))
            .Select(x => x.ServiceRequest!.AlimId).ToListAsync();
        var request = appointment.ServiceRequest;
        var candidates = userRows.Select(user =>
        {
            var serviceMatch = serviceIds.Contains(user.Id);
            var hasAvailability = availability.Any(x => x.AlimUserId == user.Id &&
                ((x.IsRecurring && x.Weekday == weekday && x.StartTime <= startTime && x.EndTime >= endTime) ||
                 (!x.IsRecurring && x.StartDateTime <= start && x.EndDateTime >= end)));
            var isAvailable = hasAvailability && !busyIds.Contains(user.Id);
            double? distance = null;
            if (request?.Latitude is decimal lat && request.Longitude is decimal lon && user.Latitude.HasValue && user.Longitude.HasValue)
                distance = DistanceKm((double)lat, (double)lon, (double)user.Latitude.Value, (double)user.Longitude.Value);
            var withinRadius = distance.HasValue && distance.Value <= (double)user.Radius;
            var withinSelectedRadius = distance.HasValue && (radiusKm is null || distance.Value <= radiusKm.Value);
            var areaLabel = user.Area ?? user.City ?? "Location not provided";
            var locationMatches = string.IsNullOrWhiteSpace(area) || areaLabel.Contains(area.Trim(), StringComparison.OrdinalIgnoreCase) ||
                (user.City?.Contains(area.Trim(), StringComparison.OrdinalIgnoreCase) ?? false);
            return new { id = user.Id, fullName = user.FullName, phone = user.Phone, city = user.City, area = areaLabel,
                fiqh = user.Fiqh, ratingAvg = user.Rating, ratingCount = user.RatingCount, serviceMatch, isAvailable,
                availabilityReason = isAvailable ? "Available at this time" : hasAvailability ? "Busy at this time" : "No availability at this time",
                distanceKm = distance.HasValue ? Math.Round(distance.Value, 1) : (double?)null, withinRadius, withinSelectedRadius,
                withinAlimServiceRadius = withinRadius, isSelectable = serviceMatch && isAvailable &&
                    (radiusKm is null || ((!distance.HasValue || distance <= radiusKm) && (!distance.HasValue || withinRadius))),
                locationMatches };
        }).Where(x => (string.IsNullOrWhiteSpace(search) || x.fullName.Contains(search.Trim(), StringComparison.OrdinalIgnoreCase) ||
                       (x.phone?.Contains(search.Trim(), StringComparison.OrdinalIgnoreCase) ?? false) ||
                       (x.city?.Contains(search.Trim(), StringComparison.OrdinalIgnoreCase) ?? false) ||
                       x.area.Contains(search.Trim(), StringComparison.OrdinalIgnoreCase)) &&
                     (string.IsNullOrWhiteSpace(fiqh) || fiqh.Equals("Any", StringComparison.OrdinalIgnoreCase) ||
                      string.Equals(x.fiqh, fiqh, StringComparison.OrdinalIgnoreCase)) && x.locationMatches &&
                     (!minRating.HasValue || x.ratingAvg >= minRating.Value) && (!availabilityOnly || x.isAvailable))
            .OrderByDescending(x => x.isSelectable).ThenBy(x => x.distanceKm ?? double.MaxValue).ThenByDescending(x => x.ratingAvg).ToList();
        return Ok(new { service = request?.Service?.Name, date = start, time = startTime.ToString("HH:mm"),
            location = request?.Location, fiqh = request?.Fiqh, candidates });
    }

    [HttpPost("service")]
    public async Task<IActionResult> Create([FromQuery] int appointmentId, [FromQuery] int alimId, [FromBody] CreateDelegationRequest input)
    {
        var appointment = await db.Appointments.Include(x => x.ServiceRequest).ThenInclude(x => x!.Service)
            .FirstOrDefaultAsync(x => x.Id == appointmentId && x.ServiceRequest!.AlimId == alimId);
        if (appointment?.ServiceRequest is not { } request) return NotFound(new { error = "Appointment not found." });
        var proposedStart = input.ProposedScheduledAt ?? appointment.ScheduledAt;
        if (proposedStart <= DateTime.Now || appointment.Status is "completed" or "cancelled")
            return BadRequest(new { error = "Only a future active appointment can be delegated." });
        if (string.IsNullOrWhiteSpace(input.Reason)) return BadRequest(new { error = "Please provide a reason for delegation." });
        if (input.SubstituteAlimId == alimId) return BadRequest(new { error = "Choose another Alim." });
        if (await db.ServiceDelegations.AnyAsync(x => x.AppointmentId == appointmentId && (x.Status == "pending_substitute" || x.Status == "pending_customer")))
            return Conflict(new { error = "A delegation request is already awaiting approval." });

        var substitute = await db.Users.FirstOrDefaultAsync(x => x.Id == input.SubstituteAlimId && x.Role == "alim" && x.IsActive);
        if (substitute is null || request.ServiceId is not int serviceId ||
            !await db.AlimServices.AnyAsync(x => x.AlimUserId == input.SubstituteAlimId && x.ServiceId == serviceId))
            return BadRequest(new { error = "This Alim does not provide the requested service." });

        var start = proposedStart;
        var end = start.AddMinutes(appointment.DurationMinutes ?? request.Service?.DurationMinutes ?? 60);
        var weekday = (byte)start.DayOfWeek;
        var startTime = TimeOnly.FromDateTime(start);
        var endTime = TimeOnly.FromDateTime(end);
        var hasAvailability = await db.AlimAvailability.AnyAsync(x => x.AlimUserId == input.SubstituteAlimId && !x.IsBooked &&
            ((x.IsRecurring && x.Weekday == weekday && x.StartTime <= startTime && x.EndTime >= endTime) ||
             (!x.IsRecurring && x.StartDateTime <= start && x.EndDateTime >= end)));
        var hasConflict = await db.Appointments.AnyAsync(x => x.ServiceRequest!.AlimId == input.SubstituteAlimId &&
            x.ScheduledAt < end && x.ScheduledAt.AddMinutes(x.DurationMinutes ?? 60) > start &&
            (x.Status == "scheduled" || x.Status == "in_progress"));
        if (!hasAvailability || hasConflict) return Conflict(new { error = "This Alim is no longer available at that time." });

        var now = DateTime.UtcNow;
        var delegation = new ServiceDelegation { AppointmentId = appointment.Id, ServiceRequestId = request.Id,
            OriginalAlimId = alimId, SubstituteAlimId = input.SubstituteAlimId, CustomerId = request.CustomerId,
            Reason = input.Reason.Trim(), SubstituteNote = input.SubstituteNote?.Trim(), ProposedScheduledAt = proposedStart,
            Status = "pending_substitute", CreatedAt = now, UpdatedAt = now };
        db.ServiceDelegations.Add(delegation);
        await db.SaveChangesAsync();
        return Ok(new { id = delegation.Id, status = delegation.Status });
    }

    private static double DistanceKm(double latitude1, double longitude1, double latitude2, double longitude2)
    {
        const double earthRadiusKm = 6371;
        var lat1 = Math.PI * latitude1 / 180;
        var lat2 = Math.PI * latitude2 / 180;
        var deltaLat = Math.PI * (latitude2 - latitude1) / 180;
        var deltaLon = Math.PI * (longitude2 - longitude1) / 180;
        var a = Math.Pow(Math.Sin(deltaLat / 2), 2) + Math.Cos(lat1) * Math.Cos(lat2) * Math.Pow(Math.Sin(deltaLon / 2), 2);
        return earthRadiusKm * 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
    }

    [HttpGet("incoming")]
    public async Task<IActionResult> Incoming([FromQuery] int alimId) => Ok(await db.ServiceDelegations.AsNoTracking()
        .Where(x => x.SubstituteAlimId == alimId && x.Status == "pending_substitute")
        .Select(x => new { x.Id, x.Reason, x.SubstituteNote, x.Status, x.CreatedAt, appointment = new { ScheduledAt = x.ProposedScheduledAt ?? x.Appointment.ScheduledAt, x.Appointment.DurationMinutes },
            serviceRequestId = x.ServiceRequestId,
            service = new { id = x.ServiceRequest.Service!.Id, name = x.ServiceRequest.Service.Name, durationMinutes = x.ServiceRequest.Service.DurationMinutes },
            location = x.ServiceRequest.Location, fiqh = x.ServiceRequest.Fiqh, notes = x.ServiceRequest.Notes,
            requestDate = x.ServiceRequest.RequestDate.HasValue ? x.ServiceRequest.RequestDate.Value.ToString("yyyy-MM-dd") : null,
            requestTime = x.ServiceRequest.RequestTime.HasValue ? x.ServiceRequest.RequestTime.Value.ToString("HH:mm") : null,
            isRecurring = x.ServiceRequest.IsRecurring || x.ServiceRequest.ParentRequest != null,
            recurrenceType = x.ServiceRequest.ParentRequest != null ? x.ServiceRequest.ParentRequest.RecurrenceType : x.ServiceRequest.RecurrenceType,
            recurrenceDay = x.ServiceRequest.ParentRequest != null ? x.ServiceRequest.ParentRequest.RecurrenceDay : x.ServiceRequest.RecurrenceDay,
            recurrenceDate = x.ServiceRequest.ParentRequest != null ? x.ServiceRequest.ParentRequest.RecurrenceDate : x.ServiceRequest.RecurrenceDate,
            customer = new { id = x.CustomerId, fullName = x.Customer.FullName, email = x.Customer.Email, phone = x.Customer.Phone,
                city = x.Customer.City, fiqh = x.Customer.Fiqh,
                ratingAvg = db.Reviews.Where(r => r.RevieweeId == x.CustomerId).Select(r => (double?)r.Rating).Average(),
                ratingCount = db.Reviews.Count(r => r.RevieweeId == x.CustomerId) },
            originalAlim = new { id = x.OriginalAlimId, fullName = x.OriginalAlim.FullName, email = x.OriginalAlim.Email,
                phone = x.OriginalAlim.Phone, city = x.OriginalAlim.City, fiqh = x.OriginalAlim.Fiqh,
                bio = x.OriginalAlim.AlimProfile!.Bio, qualification = x.OriginalAlim.AlimProfile.Qualification,
                experienceYears = x.OriginalAlim.AlimProfile.ExperienceYears, area = x.OriginalAlim.AlimProfile.Area,
                ratingAvg = x.OriginalAlim.AlimProfile.RatingAvg, ratingCount = x.OriginalAlim.AlimProfile.RatingCount,
                activeAccount = x.OriginalAlim.IsActive, verificationStatus = "No verification record" } })
        .OrderByDescending(x => x.CreatedAt).ToListAsync());

    [HttpGet("outgoing")]
    public async Task<IActionResult> Outgoing([FromQuery] int alimId) => Ok(await db.ServiceDelegations.AsNoTracking()
        .Where(x => x.OriginalAlimId == alimId)
        .Select(x => new { x.Id, x.AppointmentId, x.Status, x.Reason, substituteAlim = x.SubstituteAlim.FullName })
        .ToListAsync());

    [HttpGet("customer")]
    public async Task<IActionResult> Customer([FromQuery] int customerId) => Ok(await db.ServiceDelegations.AsNoTracking()
        .Where(x => x.CustomerId == customerId && x.Status == "pending_customer")
        .Select(x => new { x.Id, x.Reason, x.Status, appointment = new { ScheduledAt = x.ProposedScheduledAt ?? x.Appointment.ScheduledAt, x.Appointment.DurationMinutes },
            service = x.ServiceRequest.Service!.Name, originalAlim = x.OriginalAlim.FullName,
            substituteAlimId = x.SubstituteAlimId, substituteAlim = x.SubstituteAlim.FullName })
        .ToListAsync());

    [HttpPatch("{id:int}/substitute")]
    public async Task<IActionResult> SubstituteDecision(int id, [FromQuery] int alimId, [FromBody] DelegationDecision input)
    {
        var record = await db.ServiceDelegations.FirstOrDefaultAsync(x => x.Id == id && x.SubstituteAlimId == alimId);
        if (record is null) return NotFound(new { error = "Delegation request not found." });
        if (record.Status != "pending_substitute") return Conflict(new { error = "This delegation request has already been answered." });
        if (input.Decision is not ("approve" or "reject")) return BadRequest(new { error = "Choose approve or reject." });
        record.Status = input.Decision == "approve" ? "pending_customer" : "rejected";
        record.SubstituteRespondedAt = record.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { record.Id, record.Status });
    }

    [HttpPatch("{id:int}/customer")]
    public async Task<IActionResult> CustomerDecision(int id, [FromQuery] int customerId, [FromBody] DelegationDecision input)
    {
        var record = await db.ServiceDelegations.FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == customerId);
        if (record is null) return NotFound(new { error = "Delegation request not found." });
        if (record.Status != "pending_customer") return Conflict(new { error = "This delegation request has already been answered." });
        if (input.Decision is not ("approve" or "reject")) return BadRequest(new { error = "Choose approve or reject." });
        var now = DateTime.UtcNow;
        record.Status = input.Decision == "approve" ? "approved" : "rejected";
        record.CustomerRespondedAt = record.UpdatedAt = now;
        if (input.Decision == "approve")
        {
            var request = await db.ServiceRequests.FirstOrDefaultAsync(x => x.Id == record.ServiceRequestId);
            var appointment = await db.Appointments.FirstOrDefaultAsync(x => x.Id == record.AppointmentId);
            if (request is null || appointment is null || request.AlimId != record.OriginalAlimId)
                return Conflict(new { error = "The appointment changed before the delegation was approved." });
            request.AlimId = record.SubstituteAlimId;
            request.UpdatedAt = now;
            if (record.ProposedScheduledAt is DateTime proposedStart)
            {
                appointment.ScheduledAt = proposedStart;
                appointment.UpdatedAt = now;
                request.RequestDate = DateOnly.FromDateTime(proposedStart);
                request.RequestTime = TimeOnly.FromDateTime(proposedStart);
            }
        }
        await db.SaveChangesAsync();
        return Ok(new { record.Id, record.Status });
    }
}
