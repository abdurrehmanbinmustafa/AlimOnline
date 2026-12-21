using AlimOnlineBackend.Models;
using AlimOnlineBackend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimOnlineBackend.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class AppointmentsController : ControllerBase
{
    private readonly ApplicationDbContext _dbContext;

    public AppointmentsController(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    [HttpGet]
    public IActionResult GetAll()
    {
        // No admin role exists: callers only ever see their own appointments.
        var customerId = User.CustomerId();
        var alimId = User.AlimId();
        var appointments = _dbContext.Appointments
            .Where(a => (customerId.HasValue && a.CustomerId == customerId.Value)
                || (alimId.HasValue && a.AlimId == alimId.Value))
            .Include(a => a.Alim)
            .Include(a => a.Customer)
            .Include(a => a.Service)
            .ToList();
        return Ok(appointments);
    }

    [HttpGet("alim/{alimId}")]
    public IActionResult GetForAlim(int alimId)
    {
        if (!User.OwnsAlim(alimId)) return StatusCode(403, new { message = "Forbidden" });

        var appointments = _dbContext.Appointments
            .Where(a => a.AlimId == alimId)
            .Include(a => a.Customer)
            .Include(a => a.Service)
            .ToList();
        return Ok(appointments);
    }

    [HttpGet("customer/{customerId}")]
    public IActionResult GetForCustomer(int customerId)
    {
        if (!User.OwnsCustomer(customerId)) return StatusCode(403, new { message = "Forbidden" });

        var appointments = _dbContext.Appointments
            .Where(a => a.CustomerId == customerId)
            .Include(a => a.Alim)
            .Include(a => a.Service)
            .ToList();
        return Ok(appointments);
    }

    [HttpGet("history/customer/{customerId}")]
    public IActionResult GetCustomerHistory(int customerId)
    {
        if (!User.OwnsCustomer(customerId)) return StatusCode(403, new { message = "Forbidden" });

        try
        {
            var history = _dbContext.Appointments
                .Where(a => a.CustomerId == customerId)
                .Include(a => a.Alim)
                .ThenInclude(a => a.User)
                .Include(a => a.Service)
                .Include(a => a.Rating)
                .OrderByDescending(a => a.AppointmentDate)
                .ThenByDescending(a => a.AppointmentTime)
                .Select(a => new
                {
                    a.AppointmentId,
                    a.Status,
                    a.AppointmentDate,
                    a.AppointmentTime,
                    Service = a.Service.ServiceName,
                    AlimName = a.Alim.User.FullName,
                    AlimCity = a.Alim.User.City,
                    AlimFiqh = a.Alim.SelectedFiqh,
                    AlimId = a.AlimId,
                    CustomerId = a.CustomerId,
                    CreatedAt = a.Alim.User.CreatedAt,
                    IsFavorite = _dbContext.FavoriteAlims.Any(favorite => favorite.CustomerId == a.CustomerId && favorite.AlimId == a.AlimId),
                    AlimRating = a.Rating == null ? (int?)null : a.Rating.Rating,
                    Feedback = a.Rating == null ? null : a.Rating.Review,
                    AlimFeedbackRating = a.AlimFeedbackRating,
                    AlimFeedback = a.AlimFeedback,
                    AlimFeedbackAt = a.AlimFeedbackAt
                })
                .ToList();

            return Ok(history);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = "Error fetching customer history", error = ex.Message });
        }
    }

    [HttpGet("history/alim/{alimId}")]
    public IActionResult GetAlimHistory(int alimId)
    {
        if (!User.OwnsAlim(alimId)) return StatusCode(403, new { message = "Forbidden" });

        try
        {
            var history = _dbContext.Appointments
                .Where(a => a.AlimId == alimId)
                .Include(a => a.Customer)
                .ThenInclude(c => c.User)
                .Include(a => a.Service)
                .Include(a => a.Rating)
                .OrderByDescending(a => a.AppointmentDate)
                .ThenByDescending(a => a.AppointmentTime)
                .Select(a => new
                {
                    a.AppointmentId,
                    a.Status,
                    a.AppointmentDate,
                    a.AppointmentTime,
                    Service = a.Service.ServiceName,
                    CustomerName = a.Customer.User.FullName,
                    CustomerCity = a.Customer.User.City,
                    CustomerPhone = a.Customer.User.PhoneNumber,
                    CustomerId = a.CustomerId,
                    AlimId = a.AlimId,
                    CreatedAt = a.Customer.User.CreatedAt,
                    CustomerRating = a.Rating == null ? (int?)null : a.Rating.Rating,
                    Feedback = a.Rating == null ? null : a.Rating.Review,
                    AlimFeedbackRating = a.AlimFeedbackRating,
                    AlimFeedback = a.AlimFeedback,
                    AlimFeedbackAt = a.AlimFeedbackAt
                })
                .ToList();

            return Ok(history);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = "Error fetching alim history", error = ex.Message });
        }
    }

    [HttpGet("nearby")]
    public IActionResult GetNearbyAlims(double customerLatitude, double customerLongitude, double radiusKm = 50.0, int? customerId = null, bool outOfRangeOnly = false)
    {
        // Authenticated search; a supplied customerId may only be the caller's own
        // (it drives the isFavorite flag).
        if (customerId.HasValue && !User.OwnsCustomer(customerId.Value)) return StatusCode(403, new { message = "Forbidden" });

        radiusKm = Math.Clamp(radiusKm, 0, 100);
        try
        {
            // Get all active Alims with their user and availability data
            var alims = _dbContext.Alims
                .Include(a => a.User)
                .Include(a => a.Availabilities)
                .Where(a => a.User.IsActive && a.User.Latitude.HasValue && a.User.Longitude.HasValue)
                .ToList();

            var ratingsByAlim = _dbContext.AlimRatings
                .GroupBy(rating => rating.AlimId)
                .Select(group => new
                {
                    AlimId = group.Key,
                    AverageRating = group.Average(rating => (double)rating.Rating),
                    RatingCount = group.Count(),
                })
                .ToDictionary(summary => summary.AlimId);

            var favoriteAlimIds = customerId.HasValue
                ? _dbContext.FavoriteAlims
                    .Where(favorite => favorite.CustomerId == customerId.Value)
                    .Select(favorite => favorite.AlimId)
                    .ToHashSet()
                : new HashSet<int>();

            // Calculate distance and filter by radius
            var nearbyAlims = alims
                .Select(a => new
                {
                    alimId = a.AlimId,
                    userId = a.UserId,
                    fullName = a.User.FullName,
                    city = a.User.City,
                    fiqh = a.SelectedFiqh,
                    qualification = a.Qualification,
                    serviceRadius = a.ServiceRadius,
                    isInServiceRange = a.User.Latitude.HasValue && a.User.Longitude.HasValue
                        && CalculateDistance(customerLatitude, customerLongitude, a.User.Latitude.Value, a.User.Longitude.Value) <= a.ServiceRadius,
                    availability = a.Availabilities.Select(slot => new
                    {
                        day = slot.AvailableDay,
                        startTime = slot.StartTime,
                        endTime = slot.EndTime
                    }).ToList(),
                    distance = (a.User.Latitude.HasValue && a.User.Longitude.HasValue) 
                        ? CalculateDistance(customerLatitude, customerLongitude, a.User.Latitude.Value, a.User.Longitude.Value)
                        : 0.0, // Default to 0 so they appear if location is not set
                    latitude = a.User.Latitude,
                    longitude = a.User.Longitude,
                    isAvailable = a.Availabilities.Any(),
                    averageRating = ratingsByAlim.TryGetValue(a.AlimId, out var rating) ? rating.AverageRating : 0,
                    ratingCount = ratingsByAlim.TryGetValue(a.AlimId, out rating) ? rating.RatingCount : 0,
                    isFavorite = favoriteAlimIds.Contains(a.AlimId)
                })
                .Where(a => a.distance <= radiusKm && (outOfRangeOnly
                    ? a.distance > a.serviceRadius
                    : a.distance <= a.serviceRadius))
                .OrderBy(a => a.distance)
                .ToList();

            return Ok(new
            {
                totalFound = nearbyAlims.Count,
                radiusKm = radiusKm,
                alims = nearbyAlims
            });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = "Error fetching nearby alims", error = ex.Message });
        }
    }

    /// <summary>
    /// Calculate distance between two coordinates using Haversine formula
    /// Returns distance in kilometers
    /// </summary>
    private double CalculateDistance(double lat1, double lon1, double lat2, double lon2)
    {
        const double earthRadiusKm = 6371; // Earth's radius in kilometers

        double dLat = ToRadians(lat2 - lat1);
        double dLon = ToRadians(lon2 - lon1);

        double a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                   Math.Cos(ToRadians(lat1)) * Math.Cos(ToRadians(lat2)) *
                   Math.Sin(dLon / 2) * Math.Sin(dLon / 2);

        double c = 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
        return earthRadiusKm * c;
    }

    private double ToRadians(double degrees)
    {
        return degrees * Math.PI / 180.0;
    }

    [HttpPost]
    public IActionResult Create([FromBody] CreateAppointmentRequest request)
    {
        try
        {
            // Validate request
            if (request == null)
            {
                return BadRequest(new { message = "Request body is null" });
            }

            if (!User.OwnsCustomer(request.CustomerId)) return StatusCode(403, new { message = "Forbidden" });

            if (request.AlimId <= 0 || request.CustomerId <= 0 || request.ServiceId <= 0)
            {
                return BadRequest(new { message = $"Invalid IDs: AlimId={request.AlimId}, CustomerId={request.CustomerId}, ServiceId={request.ServiceId}" });
            }

            // Check if entities exist
            var alimExists = _dbContext.Alims.Any(a => a.AlimId == request.AlimId);
            var customerExists = _dbContext.Customers.Any(c => c.CustomerId == request.CustomerId);
            var serviceExists = _dbContext.Services.Any(s => s.ServiceId == request.ServiceId);

            if (!alimExists) return BadRequest(new { message = $"Alim with ID {request.AlimId} not found" });
            if (!customerExists) return BadRequest(new { message = $"Customer with ID {request.CustomerId} not found" });
            if (!serviceExists) return BadRequest(new { message = $"Service with ID {request.ServiceId} not found" });

            // Parse time string to TimeOnly
            TimeOnly appointmentTime;
            try
            {
                appointmentTime = TimeOnly.Parse(request.AppointmentTime);
            }
            catch
            {
                return BadRequest(new { message = $"Invalid time format: {request.AppointmentTime}. Use HH:mm or HH:mm:ss format" });
            }

            var appointment = new Appointment
            {
                AlimId = request.AlimId,
                CustomerId = request.CustomerId,
                ServiceId = request.ServiceId,
                Status = "scheduled",
                AppointmentDate = request.AppointmentDate,
                AppointmentTime = appointmentTime
            };

            _dbContext.Appointments.Add(appointment);
            _dbContext.SaveChanges();

            return CreatedAtAction(nameof(GetById), new { id = appointment.AppointmentId }, appointment);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { message = "Error creating appointment", error = ex.Message });
        }
    }

    [HttpGet("{id}")]
    public IActionResult GetById(int id)
    {
        var appointment = _dbContext.Appointments
            .Include(a => a.Alim)
            .Include(a => a.Customer)
            .Include(a => a.Service)
            .FirstOrDefault(a => a.AppointmentId == id);
        if (appointment == null) return NotFound();
        if (!User.OwnsCustomer(appointment.CustomerId) && !User.OwnsAlim(appointment.AlimId)) return StatusCode(403, new { message = "Forbidden" });

        return Ok(appointment);
    }

    [HttpPut("{id}/complete")]
    public IActionResult MarkComplete(int id)
    {
        var appointment = _dbContext.Appointments.FirstOrDefault(item => item.AppointmentId == id);
        if (appointment is null) return NotFound(new { message = "Appointment not found." });
        if (!User.OwnsCustomer(appointment.CustomerId) && !User.OwnsAlim(appointment.AlimId)) return StatusCode(403, new { message = "Forbidden" });
        if (string.Equals(appointment.Status, "cancelled", StringComparison.OrdinalIgnoreCase))
        {
            return Conflict(new { message = "Cancelled appointments cannot be completed." });
        }

        appointment.Status = "completed";
        _dbContext.SaveChanges();
        return Ok(new { appointment.AppointmentId, appointment.Status });
    }

    [HttpPut("{id}/status")]
    public IActionResult UpdateStatus(int id, UpdateAppointmentStatusRequest request)
    {
        var appointment = _dbContext.Appointments.FirstOrDefault(a => a.AppointmentId == id);
        if (appointment == null) return NotFound();
        if (!User.OwnsCustomer(appointment.CustomerId) && !User.OwnsAlim(appointment.AlimId)) return StatusCode(403, new { message = "Forbidden" });

        var nextStatus = request.Status.Trim().ToLowerInvariant();
        if (nextStatus is not "scheduled" and not "completed" and not "cancelled")
        {
            return BadRequest(new { message = "Status must be scheduled, completed or cancelled." });
        }

        appointment.Status = nextStatus;
        _dbContext.SaveChanges();
        return Ok(appointment);
    }
}

public class CreateAppointmentRequest
{
    public int AlimId { get; set; }
    public int CustomerId { get; set; }
    public int ServiceId { get; set; }
    [System.ComponentModel.DataAnnotations.DataType(System.ComponentModel.DataAnnotations.DataType.Date)]
    public DateTime AppointmentDate { get; set; }
    public string AppointmentTime { get; set; } = string.Empty; // Accept as string (HH:mm format)
}

public class UpdateAppointmentStatusRequest
{
    public string Status { get; set; } = string.Empty;
}
