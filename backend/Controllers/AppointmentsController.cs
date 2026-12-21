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
            .Include(a => a.Alim).ThenInclude(a => a.User)
            .Include(a => a.Customer).ThenInclude(c => c.User)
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
            .Include(a => a.Customer).ThenInclude(c => c.User)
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
            .Include(a => a.Alim).ThenInclude(a => a.User)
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
        catch (Exception)
        {
            return StatusCode(500, new { message = "Error fetching customer history" });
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
        catch (Exception)
        {
            return StatusCode(500, new { message = "Error fetching alim history" });
        }
    }

    [HttpGet("nearby")]
    public IActionResult GetNearbyAlims(
        double customerLatitude,
        double customerLongitude,
        double radiusKm = 50.0,
        int? customerId = null,
        bool outOfRangeOnly = false,
        string? fiqh = null,
        int? serviceId = null,
        string? day = null,
        string? time = null)
    {
        // Authenticated search; a supplied customerId may only be the caller's own
        // (it drives the isFavorite flag).
        if (customerId.HasValue && !User.OwnsCustomer(customerId.Value)) return StatusCode(403, new { message = "Forbidden" });

        if (!double.IsFinite(customerLatitude) || customerLatitude is < -90 or > 90
            || !double.IsFinite(customerLongitude) || customerLongitude is < -180 or > 180)
        {
            return BadRequest(new { message = "Valid customer latitude and longitude are required." });
        }
        if (!double.IsFinite(radiusKm) || radiusKm < 0)
        {
            return BadRequest(new { message = "Search radius must be a non-negative number of kilometres." });
        }
        // Search radius is not the Alim's service radius: the app searches
        // up to 2500 km for out-of-range Quran teachers, so do not clamp
        // this to the 100 km service-area maximum.
        radiusKm = Math.Clamp(radiusKm, 0, 5000);

        string? availabilityDay = null;
        if (!string.IsNullOrWhiteSpace(day)
            && !AvailabilityController.TryNormalizeDay(day, out availabilityDay))
        {
            return BadRequest(new { message = "Day must be a weekday name (Monday to Sunday)." });
        }
        TimeOnly? availabilityTime = null;
        if (!string.IsNullOrWhiteSpace(time))
        {
            if (!TimeOnly.TryParse(time, CultureInfo.InvariantCulture, out var parsedTime))
            {
                return BadRequest(new { message = "Time must be in HH:mm format." });
            }
            availabilityTime = parsedTime;
        }
        if (serviceId.HasValue && serviceId.Value <= 0)
        {
            return BadRequest(new { message = "Service id must be positive." });
        }
        try
        {
            // Get all active Alims with their user and availability data
            var alims = _dbContext.Alims
                .Include(a => a.User)
                .Include(a => a.Availabilities)
                .Include(a => a.SupportedServices)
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

            // Calculate distance and filter by radius. When a time is
            // given, Aalims whose namaz window contains it are excluded:
            // services are unavailable during prayer time.
            var nearbyAlims = alims
                .Where(a => !availabilityTime.HasValue
                    || PrayerTimes.FindContaining(a, availabilityTime.Value) == null)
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
                    isFavorite = favoriteAlimIds.Contains(a.AlimId),
                    selectedServiceIds = a.SupportedServices.Select(s => s.ServiceId).ToList(),
                    prayerTimes = PrayerTimes.ToDto(a)
                })
                .Where(a => a.distance <= radiusKm && (outOfRangeOnly
                    ? a.distance > a.serviceRadius
                    : a.distance <= a.serviceRadius))
                // Fiqh: exact match, but keep Alims with no fiqh recorded
                // (mirrors the app's deliberate data-gap behaviour).
                .Where(a => string.IsNullOrWhiteSpace(fiqh)
                    || string.IsNullOrWhiteSpace(a.fiqh)
                    || string.Equals(a.fiqh, fiqh.Trim(), StringComparison.OrdinalIgnoreCase))
                // Service: Alims who configured their services must offer
                // it; legacy Alims with no service list are kept.
                .Where(a => !serviceId.HasValue
                    || a.selectedServiceIds.Count == 0
                    || a.selectedServiceIds.Contains(serviceId.Value))
                // Availability: a slot on the requested day, covering the
                // requested time when one is given.
                .Where(a => availabilityDay == null || a.availability.Any(slot =>
                    string.Equals(slot.day, availabilityDay, StringComparison.OrdinalIgnoreCase)
                    && (!availabilityTime.HasValue
                        || (slot.startTime <= availabilityTime.Value
                            && availabilityTime.Value < slot.endTime))))
                .OrderBy(a => a.distance)
                .ToList();

            return Ok(new
            {
                totalFound = nearbyAlims.Count,
                radiusKm = radiusKm,
                alims = nearbyAlims
            });
        }
        catch (Exception)
        {
            return StatusCode(500, new { message = "Error fetching nearby alims" });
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
    public IActionResult Create([FromBody] CreateAppointmentRequest? request)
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
        var alim = _dbContext.Alims.FirstOrDefault(a => a.AlimId == request.AlimId);
        var customerExists = _dbContext.Customers.Any(c => c.CustomerId == request.CustomerId);
        var serviceExists = _dbContext.Services.Any(s => s.ServiceId == request.ServiceId);

        if (alim == null) return BadRequest(new { message = $"Alim with ID {request.AlimId} not found" });
        if (!customerExists) return BadRequest(new { message = $"Customer with ID {request.CustomerId} not found" });
        if (!serviceExists) return BadRequest(new { message = $"Service with ID {request.ServiceId} not found" });

        // Parse time string to TimeOnly
        if (!TimeOnly.TryParse(request.AppointmentTime, CultureInfo.InvariantCulture, out var appointmentTime))
        {
            return BadRequest(new { message = "Invalid time format. Use HH:mm or HH:mm:ss format" });
        }

        var appointmentDate = request.AppointmentDate.Date;
        if (appointmentDate < PakistanTime.Today)
        {
            return BadRequest(new { message = "Appointment date cannot be in the past." });
        }

        // Defense in depth (requests/acceptance already check this):
        // never create an appointment inside a namaz window.
        var prayerConflict = PrayerTimes.FindContaining(alim, appointmentTime);
        if (prayerConflict != null)
        {
            return BadRequest(new { message = PrayerTimes.UnavailableMessage(appointmentTime, prayerConflict) });
        }

        // Appointments are created when an Alim accepts a request; a
        // customer must not be able to book an Alim directly without
        // that acceptance.
        var hasAcceptedRequest = _dbContext.ServiceRequests.Any(serviceRequest =>
            serviceRequest.CustomerId == request.CustomerId
            && serviceRequest.AlimId == request.AlimId
            && serviceRequest.ServiceId == request.ServiceId
            && serviceRequest.RequestedDate == appointmentDate
            && serviceRequest.RequestedTime == appointmentTime
            && serviceRequest.Status.ToLower() == "accepted");
        if (!hasAcceptedRequest)
        {
            return Conflict(new { message = "An appointment can only be created after the Alim accepts your request." });
        }

        var alreadyBooked = _dbContext.Appointments.Any(appointment =>
            appointment.CustomerId == request.CustomerId
            && appointment.AlimId == request.AlimId
            && appointment.ServiceId == request.ServiceId
            && appointment.AppointmentDate == appointmentDate
            && appointment.AppointmentTime == appointmentTime
            && appointment.Status.ToLower() != "cancelled");
        if (alreadyBooked)
        {
            return Conflict(new { message = "This appointment already exists." });
        }

        var appointment = new Appointment
        {
            AlimId = request.AlimId,
            CustomerId = request.CustomerId,
            ServiceId = request.ServiceId,
            Status = "scheduled",
            AppointmentDate = appointmentDate,
            AppointmentTime = appointmentTime
        };

        _dbContext.Appointments.Add(appointment);
        _dbContext.SaveChanges();

        return CreatedAtAction(nameof(GetById), new { id = appointment.AppointmentId }, appointment);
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

    /// <summary>
    /// Same-fiqh Aalims this accepted appointment can be shuffled to:
    /// offer the service, available at that date/time (weekly slots +
    /// namaz windows), no double-booking, customer inside their radius.
    /// </summary>
    [HttpGet("{id}/transfer-candidates")]
    public IActionResult GetTransferCandidates(int id)
    {
        var appointment = LoadTransferable(id, out var error);
        if (appointment == null) return error!;

        var busyAlimIds = BusyAlimIdsAt(appointment.AppointmentDate, appointment.AppointmentTime);
        var ratingsByAlim = RatingsByAlim();

        var candidates = _dbContext.Alims
            .Include(a => a.User)
            .Include(a => a.Availabilities)
            .Include(a => a.SupportedServices)
            .Where(a => a.AlimId != appointment.AlimId && a.User.IsActive)
            .ToList()
            .Select(target => new
            {
                Target = target,
                Rejection = EvaluateTransfer(appointment, target, busyAlimIds, out var distanceKm),
                DistanceKm = distanceKm,
            })
            .Where(candidate => candidate.Rejection == null)
            .Select(candidate => new
            {
                alimId = candidate.Target.AlimId,
                fullName = candidate.Target.User.FullName,
                city = candidate.Target.User.City,
                fiqh = candidate.Target.SelectedFiqh,
                qualification = candidate.Target.Qualification,
                serviceRadius = candidate.Target.ServiceRadius,
                distanceKm = candidate.DistanceKm.HasValue
                    ? Math.Round(candidate.DistanceKm.Value, 1)
                    : (double?)null,
                averageRating = ratingsByAlim.TryGetValue(candidate.Target.AlimId, out var rating)
                    ? rating.AverageRating
                    : 0,
                ratingCount = ratingsByAlim.TryGetValue(candidate.Target.AlimId, out rating)
                    ? rating.RatingCount
                    : 0,
            })
            .OrderBy(candidate => candidate.distanceKm ?? double.MaxValue)
            .ThenByDescending(candidate => candidate.averageRating)
            .ToList();

        return Ok(new
        {
            appointmentId = appointment.AppointmentId,
            fiqh = appointment.Alim.SelectedFiqh,
            serviceId = appointment.ServiceId,
            appointmentDate = appointment.AppointmentDate,
            appointmentTime = appointment.AppointmentTime,
            totalFound = candidates.Count,
            candidates,
        });
    }

    /// <summary>
    /// Shuffle an accepted appointment to another same-fiqh Alim. The
    /// appointment (and its accepted request) keep id/status/date/time;
    /// only the assigned Alim changes, with a history row recorded.
    /// </summary>
    [HttpPost("{id}/transfer")]
    public IActionResult Transfer(int id, TransferAppointmentRequest? request)
    {
        if (request == null || request.ToAlimId <= 0)
        {
            return BadRequest(new { message = "Choose an Alim to transfer this appointment to." });
        }
        if (request.Reason?.Length > 500)
        {
            return BadRequest(new { message = "Transfer reason must be 500 characters or fewer." });
        }

        var appointment = LoadTransferable(id, out var error);
        if (appointment == null) return error!;

        if (request.ToAlimId == appointment.AlimId)
        {
            return BadRequest(new { message = "This appointment is already assigned to that Alim." });
        }

        var target = _dbContext.Alims
            .Include(a => a.User)
            .Include(a => a.Availabilities)
            .Include(a => a.SupportedServices)
            .FirstOrDefault(a => a.AlimId == request.ToAlimId);
        if (target == null || !target.User.IsActive)
        {
            return BadRequest(new { message = "The selected Alim was not found. Please choose another Alim." });
        }

        var busyAlimIds = BusyAlimIdsAt(appointment.AppointmentDate, appointment.AppointmentTime);
        var rejection = EvaluateTransfer(appointment, target, busyAlimIds, out _);
        if (rejection != null)
        {
            return rejection.Code == "conflict"
                ? Conflict(new { message = rejection.Message, type = rejection.Code })
                : BadRequest(new { message = rejection.Message, type = rejection.Code });
        }

        var fromAlimId = appointment.AlimId;
        // The accepted request behind this appointment moves with it, so
        // the customer sees the new Alim everywhere (requests, history).
        var acceptedRequest = _dbContext.ServiceRequests.FirstOrDefault(serviceRequest =>
            serviceRequest.CustomerId == appointment.CustomerId
            && serviceRequest.AlimId == fromAlimId
            && serviceRequest.ServiceId == appointment.ServiceId
            && serviceRequest.RequestedDate == appointment.AppointmentDate
            && serviceRequest.RequestedTime == appointment.AppointmentTime
            && serviceRequest.Status.ToLower() == "accepted");

        using var transaction = _dbContext.Database.BeginTransaction();
        appointment.AlimId = target.AlimId;
        if (acceptedRequest != null)
        {
            acceptedRequest.AlimId = target.AlimId;
        }
        _dbContext.AppointmentTransfers.Add(new AppointmentTransfer
        {
            AppointmentId = appointment.AppointmentId,
            RequestId = acceptedRequest?.RequestId,
            FromAlimId = fromAlimId,
            ToAlimId = target.AlimId,
            Reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim(),
            TransferredAt = DateTimeOffset.UtcNow,
        });
        _dbContext.SaveChanges();
        transaction.Commit();

        return Ok(new
        {
            appointment.AppointmentId,
            appointment.Status,
            fromAlimId,
            toAlimId = target.AlimId,
            toAlimName = target.User.FullName,
            message = $"Appointment transferred to {target.User.FullName}.",
        });
    }

    /// <summary>
    /// Loads an appointment the caller may shuffle, or sets
    /// <paramref name="error"/>: 404 unknown, 403 not the assigned Alim,
    /// 409 not scheduled/accepted or already in the past.
    /// </summary>
    private Appointment? LoadTransferable(int id, out IActionResult? error)
    {
        error = null;
        var appointment = _dbContext.Appointments
            .Include(a => a.Alim)
            .Include(a => a.Customer).ThenInclude(c => c.User)
            .Include(a => a.Service)
            .FirstOrDefault(a => a.AppointmentId == id);
        if (appointment == null)
        {
            error = NotFound(new { message = "Appointment not found." });
            return null;
        }
        // Only the Alim currently assigned may shuffle it.
        if (!User.OwnsAlim(appointment.AlimId))
        {
            error = StatusCode(403, new { message = "Forbidden" });
            return null;
        }
        if (!TransferRules.IsTransferableStatus(appointment.Status))
        {
            error = Conflict(new
            {
                message = $"A {appointment.Status.Trim().ToLowerInvariant()} appointment cannot be transferred.",
            });
            return null;
        }
        if (!PakistanTime.IsFuture(appointment.AppointmentDate, appointment.AppointmentTime))
        {
            error = Conflict(new { message = "A past appointment cannot be transferred." });
            return null;
        }
        return appointment;
    }

    /// <summary>Alims already booked (appointment or accepted request) at a slot.</summary>
    private HashSet<int> BusyAlimIdsAt(DateTime date, TimeOnly time)
    {
        var busy = _dbContext.Appointments
            .Where(a => a.AppointmentDate == date
                && a.AppointmentTime == time
                && a.Status.ToLower() != "cancelled")
            .Select(a => a.AlimId)
            .ToHashSet();
        foreach (var alimId in _dbContext.ServiceRequests
            .Where(r => r.RequestedDate == date
                && r.RequestedTime == time
                && r.Status.ToLower() == "accepted")
            .Select(r => r.AlimId))
        {
            busy.Add(alimId);
        }
        return busy;
    }

    private Dictionary<int, (double AverageRating, int RatingCount)> RatingsByAlim() =>
        _dbContext.AlimRatings
            .GroupBy(rating => rating.AlimId)
            .Select(group => new
            {
                AlimId = group.Key,
                AverageRating = group.Average(rating => (double)rating.Rating),
                RatingCount = group.Count(),
            })
            .ToDictionary(
                summary => summary.AlimId,
                summary => (summary.AverageRating, summary.RatingCount));

    /// <summary>Runs the shared eligibility rules for one transfer target.</summary>
    private TransferRejection? EvaluateTransfer(
        Appointment appointment, Alim target, HashSet<int> busyAlimIds, out double? distanceKm)
    {
        var customerUser = appointment.Customer.User;
        distanceKm = customerUser.Latitude.HasValue && customerUser.Longitude.HasValue
            && target.User.Latitude.HasValue && target.User.Longitude.HasValue
            ? CalculateDistance(
                customerUser.Latitude.Value, customerUser.Longitude.Value,
                target.User.Latitude.Value, target.User.Longitude.Value)
            : null;

        var offeredServiceIds = target.SupportedServices.Select(s => s.ServiceId).ToList();
        var dayName = appointment.AppointmentDate.DayOfWeek.ToString();
        var availabilityCoversTime = target.Availabilities.Any(slot =>
            string.Equals(slot.AvailableDay, dayName, StringComparison.OrdinalIgnoreCase)
            && slot.StartTime <= appointment.AppointmentTime
            && appointment.AppointmentTime < slot.EndTime);

        return TransferRules.Evaluate(
            sourceFiqh: appointment.Alim.SelectedFiqh,
            targetFiqh: target.SelectedFiqh,
            // Legacy Alims with no configured service list are not blocked.
            targetOffersService: offeredServiceIds.Count == 0
                ? null
                : offeredServiceIds.Contains(appointment.ServiceId),
            availabilityConfigured: target.Availabilities.Count > 0,
            availabilityCoversTime: availabilityCoversTime,
            prayerConflict: PrayerTimes.FindContaining(target, appointment.AppointmentTime),
            appointmentTime: appointment.AppointmentTime,
            hasConflict: busyAlimIds.Contains(target.AlimId),
            distanceKm: distanceKm,
            serviceRadiusKm: target.ServiceRadius);
    }

    [HttpPut("{id}/complete")]
    public IActionResult MarkComplete(int id)
    {
        var appointment = _dbContext.Appointments.FirstOrDefault(item => item.AppointmentId == id);
        if (appointment is null) return NotFound(new { message = "Appointment not found." });
        if (!User.OwnsCustomer(appointment.CustomerId) && !User.OwnsAlim(appointment.AlimId)) return StatusCode(403, new { message = "Forbidden" });
        if (string.Equals(appointment.Status, "completed", StringComparison.OrdinalIgnoreCase))
        {
            // Idempotent: completing twice is not an error.
            return Ok(new { appointment.AppointmentId, appointment.Status });
        }
        if (!string.Equals(appointment.Status, "scheduled", StringComparison.OrdinalIgnoreCase)
            && !string.Equals(appointment.Status, "accepted", StringComparison.OrdinalIgnoreCase))
        {
            return Conflict(new { message = "Only a scheduled appointment can be completed." });
        }
        if (PakistanTime.IsFuture(appointment.AppointmentDate, appointment.AppointmentTime))
        {
            return Conflict(new { message = "A future appointment cannot be marked complete yet." });
        }

        appointment.Status = "completed";
        _dbContext.SaveChanges();
        return Ok(new { appointment.AppointmentId, appointment.Status });
    }

    [HttpPut("{id}/status")]
    public IActionResult UpdateStatus(int id, UpdateAppointmentStatusRequest? request)
    {
        var appointment = _dbContext.Appointments.FirstOrDefault(a => a.AppointmentId == id);
        if (appointment == null) return NotFound();
        if (!User.OwnsCustomer(appointment.CustomerId) && !User.OwnsAlim(appointment.AlimId)) return StatusCode(403, new { message = "Forbidden" });

        if (request?.Status == null)
        {
            return BadRequest(new { message = "Status must be scheduled, completed or cancelled." });
        }
        var nextStatus = request.Status.Trim().ToLowerInvariant();
        if (nextStatus is not "scheduled" and not "completed" and not "cancelled")
        {
            return BadRequest(new { message = "Status must be scheduled, completed or cancelled." });
        }

        var currentStatus = appointment.Status.Trim().ToLowerInvariant();
        if (currentStatus == nextStatus)
        {
            return Ok(appointment); // Idempotent no-op.
        }
        // completed/cancelled are terminal; only a scheduled (or legacy
        // "accepted") appointment may move, to completed or cancelled.
        if (currentStatus is not "scheduled" and not "accepted")
        {
            return Conflict(new { message = $"A {currentStatus} appointment cannot be changed to {nextStatus}." });
        }
        if (nextStatus == "scheduled")
        {
            return Conflict(new { message = "An appointment cannot be moved back to scheduled." });
        }
        if (nextStatus == "completed"
            && PakistanTime.IsFuture(appointment.AppointmentDate, appointment.AppointmentTime))
        {
            return Conflict(new { message = "A future appointment cannot be marked complete yet." });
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

public class TransferAppointmentRequest
{
    public int ToAlimId { get; set; }
    public string? Reason { get; set; }
}
