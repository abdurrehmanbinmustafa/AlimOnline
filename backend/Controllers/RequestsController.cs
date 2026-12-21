using System.Globalization;
using AlimOnlineBackend.Models;
using AlimOnlineBackend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimOnlineBackend.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class RequestsController : ControllerBase
{
    private static readonly string[] SupportedDays = { "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday" };
    private readonly ApplicationDbContext _dbContext;

    public RequestsController(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    [HttpGet]
    public IActionResult GetAll()
    {
        // No admin role exists: callers only ever see their own requests.
        var customerId = User.CustomerId();
        var alimId = User.AlimId();
        var requests = _dbContext.ServiceRequests
            .Where(r => (customerId.HasValue && r.CustomerId == customerId.Value)
                || (alimId.HasValue && r.AlimId == alimId.Value))
            .Include(r => r.Customer)
            .Include(r => r.Service)
            .ToList();
        return Ok(requests);
    }

    [HttpPost]
    public IActionResult Create(CreateServiceRequestRequest? request)
    {
        if (request == null) return BadRequest(new { message = "Request body is required." });
        if (!User.OwnsCustomer(request.CustomerId)) return StatusCode(403, new { message = "Forbidden" });

        if (request.ServiceId <= 0)
        {
            return BadRequest(new { message = "A valid service is required before creating a request." });
        }

        if (request.StudentAge.HasValue && request.StudentAge is < 3 or > 100)
        {
            return BadRequest(new { message = "Student age must be between 3 and 100." });
        }
        if (request.StudentPhone?.Length > 20 || request.Notes?.Length > 1000)
        {
            return BadRequest(new { message = "Contact number or class notes exceed the allowed length." });
        }

        var customer = _dbContext.Customers.FirstOrDefault(c => c.CustomerId == request.CustomerId);
        if (customer == null)
        {
            return BadRequest(new { message = $"Customer with ID {request.CustomerId} not found. Are you logged in as a Customer?" });
        }

        var alim = _dbContext.Alims.FirstOrDefault(a => a.AlimId == request.AlimId);
        if (alim == null)
        {
            return BadRequest(new
            {
                message = $"Selected Alim with ID {request.AlimId} was not found. Please choose a valid nearby Alim.",
                type = "invalid_alim"
            });
        }

        var service = _dbContext.Services.FirstOrDefault(s => s.ServiceId == request.ServiceId);
        if (service == null)
        {
            var fallbackName = GetServiceNameFromLegacyId(request.ServiceId);
            if (fallbackName == null)
            {
                return BadRequest(new { message = $"Service with ID {request.ServiceId} is not supported." });
            }

            service = _dbContext.Services.FirstOrDefault(s => s.ServiceName == fallbackName);
            if (service == null)
            {
                return BadRequest(new { message = $"Service '{fallbackName}' is not available in the service catalog." });
            }
        }

        // Never silently turn an unparseable time into midnight.
        if (!TimeOnly.TryParse(request.RequestedTime, CultureInfo.InvariantCulture, out var requestedTime))
        {
            return BadRequest(new { message = "A valid requested time (HH:mm) is required." });
        }

        var requestedDate = request.RequestedDate.Date;
        if (requestedDate < PakistanTime.Today)
        {
            return BadRequest(new { message = "Requested date cannot be in the past." });
        }
        if (requestedDate > PakistanTime.Today.AddDays(366))
        {
            return BadRequest(new { message = "Requested date is too far in the future." });
        }

        // Services are unavailable during the Alim's namaz windows.
        var prayerConflict = PrayerTimes.FindContaining(alim, requestedTime);
        if (prayerConflict != null)
        {
            return BadRequest(new { message = PrayerTimes.UnavailableMessage(requestedTime, prayerConflict) });
        }

        // If the Alim has configured the services they offer, the
        // request must be for one of them. Alims who never saved a
        // service list (legacy accounts) are not blocked.
        var offeredServiceIds = _dbContext.AlimServices
            .Where(alimService => alimService.AlimId == request.AlimId)
            .Select(alimService => alimService.ServiceId)
            .ToList();
        if (offeredServiceIds.Count > 0 && !offeredServiceIds.Contains(service.ServiceId))
        {
            return BadRequest(new { message = "This Alim does not offer the selected service." });
        }

        var duplicatePending = _dbContext.ServiceRequests.Any(existing =>
            existing.CustomerId == request.CustomerId
            && existing.AlimId == request.AlimId
            && existing.ServiceId == service.ServiceId
            && existing.RequestedDate == requestedDate
            && existing.RequestedTime == requestedTime
            && existing.Status.ToLower() == "pending");
        if (duplicatePending)
        {
            return Conflict(new { message = "You already have a pending request for this Alim at that date and time." });
        }

        var serviceRequest = new ServiceRequest
        {
            CustomerId = request.CustomerId,
            ServiceId = service.ServiceId,
            AlimId = request.AlimId,
            Status = "pending",
            RequestedDate = requestedDate,
            RequestedTime = requestedTime,
            StudentAge = request.StudentAge,
            StudentPhone = request.StudentPhone?.Trim(),
            PreferredDays = string.Join(", ", (request.PreferredDays ?? new List<string>())
                .Where(day => SupportedDays.Contains(day, StringComparer.OrdinalIgnoreCase))
                .Distinct(StringComparer.OrdinalIgnoreCase)),
            IncludeOtherTimes = request.IncludeOtherTimes,
            SearchArea = request.SearchArea is "in-range" or "out-of-range" ? request.SearchArea : null,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim()
        };

        _dbContext.ServiceRequests.Add(serviceRequest);
        _dbContext.SaveChanges();

        return CreatedAtAction(nameof(GetById), new { id = serviceRequest.RequestId }, serviceRequest);
    }

    private static string? GetServiceNameFromLegacyId(int serviceId)
    {
        return serviceId switch
        {
            1 => "Quranic Consultation",
            2 => "Islamic Counseling",
            3 => "Fiqh Teaching",
            4 => "Nikah",
            5 => "Dua",
            6 => "Janaza",
            7 => "Quran Khawani",
            1001 => "Quran Teaching",
            _ => null,
        };
    }

    [HttpGet("{id}")]
    public IActionResult GetById(int id)
    {
        var request = _dbContext.ServiceRequests
            .Include(r => r.Customer).ThenInclude(c => c.User)
            .Include(r => r.Service)
            .Include(r => r.Alim).ThenInclude(a => a.User)
            .FirstOrDefault(r => r.RequestId == id);
        if (request == null) return NotFound();
        if (!User.OwnsCustomer(request.CustomerId) && !User.OwnsAlim(request.AlimId)) return StatusCode(403, new { message = "Forbidden" });

        return Ok(request);
    }

    [HttpGet("customer/{customerId}")]
    public IActionResult GetForCustomer(int customerId)
    {
        if (!User.OwnsCustomer(customerId)) return StatusCode(403, new { message = "Forbidden" });

        var requests = _dbContext.ServiceRequests
            .Where(r => r.CustomerId == customerId)
            .Include(r => r.Alim).ThenInclude(a => a.User)
            .Include(r => r.Service)
            .ToList();
        
        return Ok(requests);
    }

    [HttpGet("alim/{alimId}")]
    public IActionResult GetForAlim(int alimId)
    {
        if (!User.OwnsAlim(alimId)) return StatusCode(403, new { message = "Forbidden" });

        var requests = _dbContext.ServiceRequests
            .Where(r => r.AlimId == alimId)
            .Include(r => r.Customer).ThenInclude(c => c.User)
            .Include(r => r.Service)
            .ToList();
        
        return Ok(requests);
    }

    [HttpPut("{id}/status")]
    public IActionResult UpdateStatus(int id, UpdateServiceRequestStatusRequest? request)
    {
        if (request?.Status == null)
        {
            return BadRequest(new { message = "Status must be accepted or rejected." });
        }

        var existing = _dbContext.ServiceRequests
            .Include(r => r.Customer)
            .Include(r => r.Service)
            .Include(r => r.Alim)
            .FirstOrDefault(r => r.RequestId == id);
            
        if (existing == null) return NotFound();
        // Only the Alim the request was sent to may accept/reject it.
        if (!User.OwnsAlim(existing.AlimId)) return StatusCode(403, new { message = "Forbidden" });

        var nextStatus = request.Status.Trim().ToLowerInvariant();
        if (nextStatus is not "accepted" and not "rejected")
        {
            return BadRequest(new { message = "Status must be accepted or rejected." });
        }

        if (!string.Equals(existing.Status, "pending", StringComparison.OrdinalIgnoreCase))
        {
            return string.Equals(existing.Status, nextStatus, StringComparison.OrdinalIgnoreCase)
                ? Ok(existing)
                : Conflict(new { message = "This request has already been processed." });
        }

        if (nextStatus == "accepted" && existing.RequestedDate.Date < PakistanTime.Today)
        {
            return Conflict(new { message = "This request is for a date that has already passed." });
        }

        // The Alim may have set namaz windows after this request arrived;
        // accepting into one would book a service during prayer time.
        if (nextStatus == "accepted")
        {
            var prayerConflict = PrayerTimes.FindContaining(existing.Alim, existing.RequestedTime);
            if (prayerConflict != null)
            {
                return BadRequest(new { message = PrayerTimes.UnavailableMessage(existing.RequestedTime, prayerConflict) });
            }
        }

        // If accepted, create an appointment (unless this exact booking
        // already exists). A cancelled appointment at the same slot must
        // not block re-booking, and the Alim must not be double-booked
        // with someone else at the same date/time.
        if (nextStatus == "accepted")
        {
            var slotAppointments = _dbContext.Appointments
                .Where(appointment =>
                    appointment.AlimId == existing.AlimId
                    && appointment.AppointmentDate == existing.RequestedDate
                    && appointment.AppointmentTime == existing.RequestedTime
                    && appointment.Status.ToLower() != "cancelled")
                .ToList();

            var appointmentExists = slotAppointments.Any(appointment =>
                appointment.CustomerId == existing.CustomerId
                && appointment.ServiceId == existing.ServiceId);

            if (!appointmentExists && slotAppointments.Count > 0)
            {
                return Conflict(new { message = "You already have an appointment at that date and time." });
            }

            if (!appointmentExists)
            {
                var appointment = new Appointment
                {
                    AlimId = existing.AlimId,
                    CustomerId = existing.CustomerId,
                    ServiceId = existing.ServiceId,
                    AppointmentDate = existing.RequestedDate,
                    AppointmentTime = existing.RequestedTime,
                    Status = "scheduled"
                };
                _dbContext.Appointments.Add(appointment);
            }
        }

        existing.Status = nextStatus;
        _dbContext.SaveChanges();

        return Ok(existing);
    }
}

public class CreateServiceRequestRequest
{
    public int CustomerId { get; set; }
    public int ServiceId { get; set; }
    public int AlimId { get; set; }
    public DateTime RequestedDate { get; set; }
    public string RequestedTime { get; set; } = string.Empty;
    public int? StudentAge { get; set; }
    public string? StudentPhone { get; set; }
    public List<string>? PreferredDays { get; set; } = new();
    public bool IncludeOtherTimes { get; set; }
    public string? SearchArea { get; set; }
    public string? Notes { get; set; }
}

public class UpdateServiceRequestStatusRequest
{
    public string Status { get; set; } = string.Empty;
}
