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
    public IActionResult Create(CreateServiceRequestRequest request)
    {
        if (!User.OwnsCustomer(request.CustomerId)) return StatusCode(403, new { message = "Forbidden" });

        try
        {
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

            var requestedTime = TimeOnly.TryParse(request.RequestedTime, out var parsedTime)
                ? parsedTime
                : TimeOnly.MinValue;

            var serviceRequest = new ServiceRequest
            {
                CustomerId = request.CustomerId,
                ServiceId = service.ServiceId,
                AlimId = request.AlimId,
                Status = "pending",
                RequestedDate = request.RequestedDate,
                RequestedTime = requestedTime,
                StudentAge = request.StudentAge,
                StudentPhone = request.StudentPhone?.Trim(),
                PreferredDays = string.Join(", ", request.PreferredDays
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
        catch (Exception ex)
        {
            return BadRequest(new { message = "Error creating request", error = ex.Message, details = ex.InnerException?.Message });
        }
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
    public IActionResult UpdateStatus(int id, UpdateServiceRequestStatusRequest request)
    {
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

        existing.Status = nextStatus;

        // If accepted, create an appointment
        if (nextStatus == "accepted")
        {
            var appointmentExists = _dbContext.Appointments.Any(appointment =>
                appointment.AlimId == existing.AlimId
                && appointment.CustomerId == existing.CustomerId
                && appointment.ServiceId == existing.ServiceId
                && appointment.AppointmentDate == existing.RequestedDate
                && appointment.AppointmentTime == existing.RequestedTime);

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
    public List<string> PreferredDays { get; set; } = new();
    public bool IncludeOtherTimes { get; set; }
    public string? SearchArea { get; set; }
    public string? Notes { get; set; }
}

public class UpdateServiceRequestStatusRequest
{
    public string Status { get; set; } = string.Empty;
}
