// Ye controller Aalim listing, profile, services aur distance search handle karta hai.
using AlimNext.Api.Data;
using AlimNext.Api.Dtos;
using AlimNext.Api.Models;
using AlimNext.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimNext.Api.Controllers;

[ApiController]
[Route("api/alims")]
public class AlimsController(AlimNextDbContext db, IConfiguration configuration, ILogger<AlimsController> logger, IWebHostEnvironment environment) : ControllerBase
{
    // Query filters ke mutabiq available Aalims ki list banata hai.
    [HttpGet]
    public async Task<ActionResult> GetAll(
        [FromQuery] string? city,
        [FromQuery] string? location,
        [FromQuery] string? fiqh,
        [FromQuery] string? gender = null,
        [FromQuery] int? serviceId,
        [FromQuery] string? requestDate,
        [FromQuery] string? requestTime,
        [FromQuery] string? sort,
        [FromQuery] bool includeOutOfRange = false,
        [FromQuery] bool outOfRange = false,
        [FromQuery] string? name = null,
        [FromQuery] string? phone = null,
        [FromQuery] int? excludeAlimId = null,
        [FromQuery] double? latitude = null,
        [FromQuery] double? longitude = null,
        [FromQuery] int? customerId = null)
    {
        DateOnly parsedDate = default;
        TimeOnly parsedTime = default;
        var hasRequestedSchedule =
            DateOnly.TryParse(requestDate, out parsedDate) &&
            TimeOnly.TryParse(requestTime, out parsedTime);

        var all = await BuildAlimCardsAsync(
            serviceId,
            fiqh,
            location,
            hasRequestedSchedule ? parsedDate : null,
            hasRequestedSchedule ? parsedTime : null,
            latitude,
            longitude);
        all = all.Where(x => x.IsAvailable).ToList();
        if (customerId.HasValue)
        {
            var blockedIds = await db.UserBlocks.AsNoTracking().Where(x => x.BlockerUserId == customerId.Value).Select(x => x.BlockedUserId).ToListAsync();
            all = all.Where(x => !blockedIds.Contains(x.Id)).ToList();
        }

        if (!string.IsNullOrWhiteSpace(fiqh))
        {
            all = all.Where(x => string.Equals(x.Fiqh, fiqh, StringComparison.OrdinalIgnoreCase)).ToList();
        }

        // Parent bachche ke liye Aalima (Female) dhoond sake.
        if (GenderNormalizer.TryNormalize(gender, out var wantedGender) && wantedGender is not null)
        {
            all = all.Where(x => string.Equals(x.Gender, wantedGender, StringComparison.OrdinalIgnoreCase)).ToList();
        }

        if (!string.IsNullOrWhiteSpace(name))
        {
            var term = name.Trim();
            all = all.Where(x => x.Name.Contains(term, StringComparison.OrdinalIgnoreCase)).ToList();
        }
        if (!string.IsNullOrWhiteSpace(phone))
        {
            var digits = new string(phone.Where(char.IsDigit).ToArray());
            all = all.Where(x => !string.IsNullOrEmpty(x.Phone) && new string(x.Phone.Where(char.IsDigit).ToArray()).Contains(digits, StringComparison.Ordinal)).ToList();
        }
        if (excludeAlimId.HasValue)
        {
            all = all.Where(x => x.Id != excludeAlimId.Value).ToList();
        }
        if (!string.IsNullOrWhiteSpace(city))
        {
            all = all.Where(x => (x.City ?? string.Empty).Contains(city.Trim(), StringComparison.OrdinalIgnoreCase) || (x.AreaLocation ?? string.Empty).Contains(city.Trim(), StringComparison.OrdinalIgnoreCase) || (x.CoverageCities ?? string.Empty).Contains(city.Trim(), StringComparison.OrdinalIgnoreCase)).ToList();
        }

        // Customer ke location ke mutabiq Alim ki saved range ke andar ya bahar filter karta hai.
        if (latitude.HasValue && longitude.HasValue)
        {
            // Out of Range Search mein customer ko selected fiqh/service ke tamam Aalims milte hain.
            if (!outOfRange && !includeOutOfRange)
            {
                all = all.Where(x => x.IsWithinSearchRadius).ToList();
            }
        }

        all = string.Equals(sort, "rating", StringComparison.OrdinalIgnoreCase)
            ? all.OrderByDescending(x => x.TrustedReviewer)
                .ThenByDescending(x => x.Rating)
                .ThenByDescending(x => x.Reviews)
                .ThenBy(x => x.Name)
                .ToList()
            : all.OrderBy(x => x.DistanceKm ?? double.MaxValue).ThenBy(x => x.Name).ToList();

        return Ok(new { alims = all });
    }

    // Ek Aalim ka complete profile aur related data return karta hai.
    [HttpGet("{id:int}")]
    public async Task<ActionResult> GetById(int id)
    {
        var alim = (await BuildAlimCardsAsync()).FirstOrDefault(x => x.Id == id);
        return alim is null ? NotFound(new { error = "Alim not found." }) : Ok(alim);
    }

    // Aalim ka profile/location data create ya update karta hai.
    [HttpPut("{id:int}")]
    public async Task<ActionResult> Update(int id, AlimProfileUpsertRequest request)
    {
        if (request.BookingBufferMinutes is < 0 or > 120)
            return BadRequest(new { error = "Booking buffer must be between 0 and 120 minutes." });
        if (request.TravelFeePerKm is < 0 or > 100_000)
            return BadRequest(new { error = "Travel fee must be between 0 and 100,000 PKR per kilometre." });
        if (request.ServicePrices?.Values.Any(price => price is < 0 or > 1_000_000) == true)
            return BadRequest(new { error = "Service prices must be between 0 and 1,000,000 PKR." });
        if (!GenderNormalizer.TryNormalize(request.Gender, out var gender))
            return BadRequest(new { error = "Select Male or Female for gender." });
        var prayerTimeInputs = new[] { request.FajrTime, request.FajrEndTime, request.DhuhrTime, request.DhuhrEndTime, request.JummahTime, request.JummahEndTime, request.AsrTime, request.AsrEndTime, request.MaghribTime, request.MaghribEndTime, request.IshaTime, request.IshaEndTime };
        if (prayerTimeInputs.Any(value => !string.IsNullOrWhiteSpace(value) && !TimeOnly.TryParse(value, out _)))
            return BadRequest(new { error = "Enter valid prayer times." });

        var fajrTime = ParsePrayerTime(request.FajrTime);
        var fajrEndTime = ParsePrayerTime(request.FajrEndTime);
        var dhuhrTime = ParsePrayerTime(request.DhuhrTime);
        var dhuhrEndTime = ParsePrayerTime(request.DhuhrEndTime);
        var jummahTime = ParsePrayerTime(request.JummahTime);
        var jummahEndTime = ParsePrayerTime(request.JummahEndTime);
        var asrTime = ParsePrayerTime(request.AsrTime);
        var asrEndTime = ParsePrayerTime(request.AsrEndTime);
        var maghribTime = ParsePrayerTime(request.MaghribTime);
        var maghribEndTime = ParsePrayerTime(request.MaghribEndTime);
        var ishaTime = ParsePrayerTime(request.IshaTime);
        var ishaEndTime = ParsePrayerTime(request.IshaEndTime);
        var prayerRanges = new[] { ("Fajr", fajrTime, fajrEndTime), ("Dhuhr", dhuhrTime, dhuhrEndTime), ("Jummah", jummahTime, jummahEndTime), ("Asr", asrTime, asrEndTime), ("Maghrib", maghribTime, maghribEndTime), ("Isha", ishaTime, ishaEndTime) };
        if (prayerRanges.Any(range => range.Item3.HasValue && (!range.Item2.HasValue || range.Item3.Value <= range.Item2.Value)))
            return BadRequest(new { error = "Each prayer end time must be later than its start time." });
        var user = await db.Users.FindAsync(id);
        if (user is null || user.Role != "alim" || !user.IsActive)
        {
            return NotFound(new { error = "Alim not found." });
        }

        if (gender is not null) user.Gender = gender;
        user.City = request.City ?? user.City;
        user.Fiqh = request.Fiqh is { Length: > 0 } ? request.Fiqh : user.Fiqh;
        user.UpdatedAt = DateTime.UtcNow;

        var profile = await db.AlimProfiles.FindAsync(id);
        if (profile is null)
        {
            profile = new AlimProfile
            {
                UserId = id,
                Bio = request.Bio,
                ExperienceYears = request.ExperienceYears,
                Qualification = request.Qualification,
                Area = request.Area,
                CoverageCities = NormalizeCoverageCities(request.CoverageCities),
                Latitude = request.Latitude,
                Longitude = request.Longitude,
                SearchRadiusKm = request.SearchRadiusKm is > 0 ? request.SearchRadiusKm.Value : 25,
                BookingBufferMinutes = request.BookingBufferMinutes ?? 0,
                TravelFeePerKm = request.TravelFeePerKm ?? 0,
                FajrTime = fajrTime,
                FajrEndTime = fajrEndTime,
                DhuhrTime = dhuhrTime,
                DhuhrEndTime = dhuhrEndTime,
                JummahTime = jummahTime,
                JummahEndTime = jummahEndTime,
                AsrTime = asrTime,
                AsrEndTime = asrEndTime,
                MaghribTime = maghribTime,
                MaghribEndTime = maghribEndTime,
                IshaTime = ishaTime,
                IshaEndTime = ishaEndTime,
                IsAvailable = request.IsAvailable ?? true,
                WeekendOff = request.WeekendOff ?? false,
                CreatedAt = DateTime.UtcNow
            };
            db.AlimProfiles.Add(profile);
        }
        else
        {
            profile.Bio = request.Bio;
            profile.ExperienceYears = request.ExperienceYears;
            profile.Qualification = request.Qualification;
            profile.Area = request.Area;
            profile.CoverageCities = NormalizeCoverageCities(request.CoverageCities);
            profile.Latitude = request.Latitude;
            profile.Longitude = request.Longitude;
            if (request.SearchRadiusKm is > 0)
            {
                profile.SearchRadiusKm = request.SearchRadiusKm.Value;
            }
            if (request.BookingBufferMinutes.HasValue) profile.BookingBufferMinutes = request.BookingBufferMinutes.Value;
            if (request.TravelFeePerKm.HasValue) profile.TravelFeePerKm = request.TravelFeePerKm.Value;
            profile.FajrTime = fajrTime;
            profile.FajrEndTime = fajrEndTime;
            profile.DhuhrTime = dhuhrTime;
            profile.DhuhrEndTime = dhuhrEndTime;
            profile.JummahTime = jummahTime;
            profile.JummahEndTime = jummahEndTime;
            profile.AsrTime = asrTime;
            profile.AsrEndTime = asrEndTime;
            profile.MaghribTime = maghribTime;
            profile.MaghribEndTime = maghribEndTime;
            profile.IshaTime = ishaTime;
            profile.IshaEndTime = ishaEndTime;
            if (request.IsAvailable.HasValue) profile.IsAvailable = request.IsAvailable.Value;
            if (request.WeekendOff.HasValue) profile.WeekendOff = request.WeekendOff.Value;
            profile.UpdatedAt = DateTime.UtcNow;
        }

        if (request.Services is not null)
        {
            var selectedNames = request.Services
                .Where(name => !string.IsNullOrWhiteSpace(name))
                .Select(name => name.Trim())
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();
            var activeServices = await db.Services.Where(service => service.IsActive).ToListAsync();
            var selectedServices = new List<Service>();
            foreach (var name in selectedNames)
            {
                var service = activeServices.FirstOrDefault(candidate =>
                    string.Equals(name, candidate.Name, StringComparison.OrdinalIgnoreCase) ||
                    (string.Equals(name, "Janaza", StringComparison.OrdinalIgnoreCase) &&
                     string.Equals(candidate.Name, "Janazah", StringComparison.OrdinalIgnoreCase)));
                if (service is null)
                {
                    service = await db.Services.FirstOrDefaultAsync(candidate =>
                        !candidate.IsActive && candidate.Name.ToLower() == name.ToLower());
                    if (service is not null)
                    {
                        service.IsActive = true;
                        service.UpdatedAt = DateTime.UtcNow;
                        activeServices.Add(service);
                    }
                    else
                    {
                        service = new Service
                        {
                            Name = name,
                            IsActive = true,
                            CreatedAt = DateTime.UtcNow
                        };
                        db.Services.Add(service);
                        activeServices.Add(service);
                    }
                }

                selectedServices.Add(service);
            }
            var currentAssignments = await db.AlimServices
                .Where(assignment => assignment.AlimUserId == id)
                .ToListAsync();

            db.AlimServices.RemoveRange(currentAssignments
                .Where(assignment => !selectedServices.Any(service =>
                    service.Id > 0 && service.Id == assignment.ServiceId)));
            foreach (var service in selectedServices)
            {
                decimal? priceOverride = null;
                var hasPrice = request.ServicePrices is not null && request.ServicePrices.TryGetValue(service.Name, out priceOverride);
                var assignment = service.Id > 0
                    ? currentAssignments.FirstOrDefault(item => item.ServiceId == service.Id)
                    : null;
                if (assignment is not null)
                {
                    if (hasPrice) assignment.PriceOverride = priceOverride;
                    continue;
                }

                db.AlimServices.Add(new AlimService
                {
                    AlimUserId = id,
                    Service = service,
                    PriceOverride = hasPrice ? priceOverride : null
                });
            }
        }

        try
        {
            await db.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Alim profile update failed for user {UserId}", id);
            return StatusCode(StatusCodes.Status500InternalServerError, new
            {
                error = environment.IsDevelopment()
                    ? $"Profile update failed: {ex.GetBaseException().Message}"
                    : "Could not save the Alim profile. Please try again."
            });
        }
        var savedServices = await db.AlimServices.AsNoTracking()
            .Where(x => x.AlimUserId == id)
            .Join(db.Services, assignment => assignment.ServiceId, service => service.Id, (_, service) => service.Name)
            .ToListAsync();
        return Ok(new { success = true, services = savedServices });
    }

    // Alim apni profile se available/not available aur weekend off set karta hai.
    [HttpPatch("{id:int}/availability-status")]
    public async Task<IActionResult> UpdateAvailabilityStatus(int id, AlimAvailabilityStatusRequest request)
    {
        var user = await db.Users.FindAsync(id);
        if (user is null || user.Role != "alim" || !user.IsActive)
            return NotFound(new { error = "Alim not found." });
        var profile = await db.AlimProfiles.FindAsync(id);
        if (profile is null)
        {
            profile = new AlimProfile { UserId = id, CreatedAt = DateTime.UtcNow };
            db.AlimProfiles.Add(profile);
        }
        if (request.IsAvailable.HasValue) profile.IsAvailable = request.IsAvailable.Value;
        if (request.WeekendOff.HasValue) profile.WeekendOff = request.WeekendOff.Value;
        profile.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { id, isAvailable = profile.IsAvailable, weekendOff = profile.WeekendOff });
    }

    // Aalim ke profile ke saath service attach karta hai.
    [HttpPost("services")]
    public async Task<IActionResult> AddService(AlimServiceUpsertRequest request)
    {
        if (!await db.Users.AnyAsync(u => u.Id == request.AlimUserId && u.Role == "alim"))
        {
            return BadRequest(new { error = "Alim user not found." });
        }

        var service = await db.Services.FindAsync(request.ServiceId);
        if (service is null || !service.IsActive)
        {
            return BadRequest(new { error = "Service not found or inactive." });
        }

        var exists = await db.AlimServices.FindAsync(request.AlimUserId, request.ServiceId);
        if (exists is not null)
        {
            return Conflict(new { error = "Service already added for this alim." });
        }

        db.AlimServices.Add(new AlimService
        {
            AlimUserId = request.AlimUserId,
            ServiceId = request.ServiceId,
            PriceOverride = request.PriceOverride
        });

        await db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    // Aalim ke profile se service remove karta hai.
    [HttpDelete("services/{alimUserId:int}/{serviceId:int}")]
    public async Task<IActionResult> RemoveService(int alimUserId, int serviceId)
    {
        var entity = await db.AlimServices.FindAsync(alimUserId, serviceId);
        if (entity is null)
        {
            return NotFound(new { error = "Alim service not found." });
        }

        db.AlimServices.Remove(entity);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // Database records ko cards mein map karke distance calculate karta hai.
    private async Task<List<AlimCardDto>> BuildAlimCardsAsync(
        int? serviceId = null,
        string? requestedFiqh = null,
        string? requestedLocation = null,
        DateOnly? requestedDate = null,
        TimeOnly? requestedTime = null,
        double? requestedLatitude = null,
        double? requestedLongitude = null)
    {
        var prayerTimesEnabled = configuration.GetValue<bool>("Features:PrayerTimesEnabled");
        var users = await db.Users.AsNoTracking()
            .Where(x => x.Role == "alim" && x.IsActive)
            .OrderBy(x => x.FullName)
            .Select(x => new User
            {
                Id = x.Id,
                Role = x.Role,
                FullName = x.FullName,
                Email = x.Email,
                Phone = x.Phone,
                AvatarUrl = x.AvatarUrl,
                Gender = x.Gender,
                City = x.City,
                Fiqh = x.Fiqh,
                ShowPhoneToCustomers = x.ShowPhoneToCustomers,
                ShowEmailToCustomers = x.ShowEmailToCustomers,
                ShowExactLocationToCustomers = x.ShowExactLocationToCustomers,
                IsActive = x.IsActive
            })
            .ToListAsync();

        var alimServices = await db.AlimServices.AsNoTracking().ToListAsync();
        var services = await db.Services.AsNoTracking().ToListAsync();
        var profiles = await db.AlimProfiles.AsNoTracking().ToListAsync();
        var languages = await db.AlimLanguages.AsNoTracking().ToListAsync();
        var reviews = await db.Reviews.AsNoTracking().ToListAsync();
        var trustedReviewerIds = (await db.Reviews.AsNoTracking()
            .Where(review => review.ReviewerId.HasValue && review.Rating >= 4 && review.AppointmentId.HasValue &&
                db.Appointments.Any(appointment => appointment.Id == review.AppointmentId && appointment.Status == "completed" &&
                    appointment.ServiceRequest != null && appointment.ServiceRequest.Status == "completed"))
            .GroupBy(review => review.ReviewerId!.Value)
            .Select(group => new { UserId = group.Key, Count = group.Select(review => review.AppointmentId).Distinct().Count() })
            .Where(item => item.Count >= 5)
            .Select(item => item.UserId)
            .ToListAsync()).ToHashSet();
        var availability = await db.AlimAvailability.AsNoTracking().ToListAsync();
        var bookingRows = await db.Appointments.AsNoTracking()
            .Where(x => (x.Status == "scheduled" || x.Status == "in_progress") && x.ServiceRequest!.AlimId != null)
            .Select(x => new { alimId = x.ServiceRequest!.AlimId!.Value, x.ScheduledAt, duration = x.DurationMinutes ?? x.ServiceRequest.Service!.DurationMinutes ?? 60 })
            .ToListAsync();
        var busyIntervals = bookingRows.Select(x => (x.alimId, x.ScheduledAt, x.ScheduledAt.AddMinutes(x.duration))).ToList();
        var pendingRows = await db.ServiceRequests.AsNoTracking()
            .Where(x => x.Status == "pending" && x.AlimId != null && x.RequestDate.HasValue && x.RequestTime.HasValue && !db.Appointments.Any(a => a.ServiceRequestId == x.Id))
            .Select(x => new { alimId = x.AlimId!.Value, requestDate = x.RequestDate!.Value, requestTime = x.RequestTime!.Value, duration = x.Service!.DurationMinutes ?? 60 })
            .ToListAsync();
        busyIntervals.AddRange(pendingRows.Select(x =>
        {
            var start = x.requestDate.ToDateTime(x.requestTime);
            return (x.alimId, start, start.AddMinutes(x.duration));
        }));
        var quranSchedules = await db.QuranEnrollmentScheduleDays.AsNoTracking()
            .Where(x => x.Enrollment!.IsActive && x.Enrollment.Status == "accepted")
            .Select(x => new { teacherId = x.Enrollment!.TeacherId, x.DayOfWeek, x.ScheduleTime })
            .ToListAsync();
        var now = PakistanNow();
        var requestedDuration = serviceId.HasValue
            ? await db.Services.AsNoTracking().Where(x => x.Id == serviceId.Value).Select(x => x.DurationMinutes).FirstOrDefaultAsync() ?? 60
            : 60;

        var eligibleUsers = users.Where(u =>
        {
            if (serviceId.HasValue && !alimServices.Any(x => x.AlimUserId == u.Id && x.ServiceId == serviceId.Value))
            {
                return false;
            }

            if (requestedDate.HasValue && requestedTime.HasValue)
            {
                var requestDateTime = requestedDate.Value.ToDateTime(requestedTime.Value);
                var requestEnd = requestDateTime.AddMinutes(requestedDuration);
                var alimProfile = profiles.FirstOrDefault(profile => profile.UserId == u.Id);
                if (alimProfile is not null && !alimProfile.IsAvailable) return false;
                if (alimProfile?.WeekendOff == true &&
                    requestedDate.Value.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday) return false;
                var bufferMinutes = alimProfile?.BookingBufferMinutes ?? 0;
                // Next-week date slots us date ke liye weekly template ko
                // override karte hain: date slots hon to sirf wohi chalenge.
                var dateSlotsThatDay = availability.Where(a =>
                    a.AlimUserId == u.Id && !a.IsRecurring && !a.IsBooked &&
                    a.StartDateTime.HasValue && a.StartDateTime.Value.Date == requestedDate.Value.ToDateTime(TimeOnly.MinValue).Date).ToList();
                var hasMatchingAvailability = dateSlotsThatDay.Count > 0
                    ? dateSlotsThatDay.Any(a => a.EndDateTime.HasValue &&
                        a.StartDateTime!.Value <= requestDateTime && a.EndDateTime.Value >= requestEnd)
                    : availability.Any(a =>
                    a.AlimUserId == u.Id && !a.IsBooked &&
                    (a.IsRecurring
                        ? a.Weekday == (byte)requestedDate.Value.DayOfWeek &&
                          a.StartTime.HasValue && a.EndTime.HasValue &&
                          a.StartTime.Value <= requestedTime.Value && a.EndTime.Value >= TimeOnly.FromDateTime(requestEnd.AddMinutes(bufferMinutes))
                        : a.StartDateTime.HasValue && a.EndDateTime.HasValue &&
                          a.StartDateTime.Value <= requestDateTime && a.EndDateTime.Value >= requestEnd));
                var overlapsService = busyIntervals.Any(x => x.alimId == u.Id && x.Item2.AddMinutes(-bufferMinutes) < requestEnd && x.Item3.AddMinutes(bufferMinutes) > requestDateTime && x.Item3 > now);
                var overlapsBlock = availability.Any(a => a.AlimUserId == u.Id && a.IsBooked && !a.IsRecurring && a.StartDateTime.HasValue && a.EndDateTime.HasValue && a.StartDateTime.Value < requestEnd.AddMinutes(bufferMinutes) && a.EndDateTime.Value > requestDateTime.AddMinutes(-bufferMinutes));
                var overlapsQuranClass = quranSchedules.Any(x =>
                {
                    if (x.teacherId != u.Id || x.DayOfWeek != (byte)requestedDate.Value.DayOfWeek || !x.ScheduleTime.HasValue) return false;
                    var classStart = requestedDate.Value.ToDateTime(x.ScheduleTime.Value);
                    return classStart.AddMinutes(-bufferMinutes) < requestEnd && classStart.AddHours(1).AddMinutes(bufferMinutes) > requestDateTime;
                });
                if (!hasMatchingAvailability || overlapsService || overlapsQuranClass || overlapsBlock)
                {
                    return false;
                }
            }

            if (!string.IsNullOrWhiteSpace(requestedFiqh) && !string.Equals(NormalizeFiqh(u.Fiqh), requestedFiqh, StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }

            return true;
        }).ToList();

        return eligibleUsers.Select(u =>
        {
            var profile = profiles.FirstOrDefault(p => p.UserId == u.Id);
            var reviewSet = reviews.Where(r => r.RevieweeId == u.Id).ToList();
            var avgRating = reviewSet.Count == 0
                ? profile?.RatingAvg ?? 0m
                : (decimal)Math.Round(reviewSet.Average(r => r.Rating), 2);
            var ratingCount = reviewSet.Count == 0 ? profile?.RatingCount ?? 0 : reviewSet.Count;
            var alimLanguages = languages.Where(l => l.AlimUserId == u.Id).Select(l => l.Language).ToList();
            var nextAvailability = availability
                .Where(a => a.AlimUserId == u.Id)
                .Where(a => !a.IsBooked)
                .Where(a => !prayerTimesEnabled || !IsPrayerTimeSlot(profile, a))
                .Where(a => !quranSchedules.Any(classSlot => classSlot.teacherId == u.Id && classSlot.DayOfWeek == a.Weekday && classSlot.ScheduleTime.HasValue && a.StartTime.HasValue && a.EndTime.HasValue && a.StartTime.Value < classSlot.ScheduleTime.Value.AddHours(1) && a.EndTime.Value > classSlot.ScheduleTime.Value))
                .OrderByDescending(a => a.IsRecurring)
                .ThenBy(a => a.StartDateTime ?? DateTime.MaxValue)
                .FirstOrDefault();

            var allAvailability = availability
                // Customer-facing profile schedules omit fixed prayer breaks, booked slots,
                // and recurring Quran-class blocks.
                .Where(a => a.AlimUserId == u.Id && a.IsRecurring && !a.IsBooked && !IsPrayerTimeSlot(profile, a) &&
                    !(profile?.WeekendOff == true && a.Weekday is 0 or 6) &&
                    !quranSchedules.Any(classSlot => classSlot.teacherId == u.Id && classSlot.DayOfWeek == a.Weekday && classSlot.ScheduleTime.HasValue && a.StartTime.HasValue && a.EndTime.HasValue && a.StartTime.Value < classSlot.ScheduleTime.Value.AddHours(1) && a.EndTime.Value > classSlot.ScheduleTime.Value))
                .OrderBy(a => a.Weekday)
                .ThenBy(a => a.StartTime)
                .Select(a =>
                {
                    var day = a.Weekday.HasValue
                        ? (DayOfWeek)a.Weekday.Value
                        : a.StartDateTime?.DayOfWeek ?? DayOfWeek.Sunday;
                    return new AlimAvailabilityDto
                    {
                        Id = a.Id,
                        DayOfWeek = (int)day,
                        Day = day.ToString(),
                        StartTime = a.IsRecurring && a.StartTime.HasValue
                            ? a.StartTime.Value.ToString("HH:mm")
                            : a.StartDateTime?.ToString("yyyy-MM-dd HH:mm") ?? "",
                        EndTime = a.IsRecurring && a.EndTime.HasValue
                            ? a.EndTime.Value.ToString("HH:mm")
                            : a.EndDateTime?.ToString("yyyy-MM-dd HH:mm") ?? "",
                        IsRecurring = a.IsRecurring,
                        StartDateTime = a.StartDateTime,
                        EndDateTime = a.EndDateTime
                    };
                })
                .ToList();

            var time = nextAvailability is null
                ? "Available on request"
                : nextAvailability.IsRecurring && nextAvailability.StartTime.HasValue && nextAvailability.EndTime.HasValue
                    ? $"{nextAvailability.StartTime:hh\\:mm} - {nextAvailability.EndTime:hh\\:mm}"
                    : nextAvailability.StartDateTime.HasValue && nextAvailability.EndDateTime.HasValue
                        ? $"{nextAvailability.StartDateTime:hh\\:mm tt} - {nextAvailability.EndDateTime:hh\\:mm tt}"
                        : "Available on request";

            var distanceKm = requestedLatitude.HasValue && requestedLongitude.HasValue &&
                profile?.Latitude.HasValue == true && profile.Longitude.HasValue
                ? CalculateDistanceKm(requestedLatitude.Value, requestedLongitude.Value, (double)profile.Latitude.Value, (double)profile.Longitude.Value)
                : (double?)null;

            return new AlimCardDto
            {
                Id = u.Id,
                Name = u.FullName,
                Email = u.ShowEmailToCustomers ? u.Email : null,
                Phone = u.ShowPhoneToCustomers ? u.Phone : null,
                Initials = MakeInitials(u.FullName),
                AvatarUrl = u.AvatarUrl,
                Distance = distanceKm.HasValue ? $"{distanceKm.Value:0.0} KM" : "Distance unavailable",
                DistanceLabel = distanceKm.HasValue ? $"{distanceKm.Value:0.0} KM" : null,
                DistanceKm = distanceKm,
                Rating = avgRating,
                Reviews = ratingCount,
                TrustedReviewer = trustedReviewerIds.Contains(u.Id),
                Time = time,
                Area = u.ShowExactLocationToCustomers ? profile?.Area ?? u.City ?? "Location not provided" : u.City ?? "Location not provided",
                AreaLocation = u.ShowExactLocationToCustomers ? profile?.Area ?? u.City : u.City,
                City = u.City,
                CoverageCities = profile?.CoverageCities,
                Latitude = u.ShowExactLocationToCustomers ? profile?.Latitude : null,
                Longitude = u.ShowExactLocationToCustomers ? profile?.Longitude : null,
                Gender = u.Gender,
                Title = u.Gender == "Female" ? "Aalima" : "Alim",
                Fiqh = NormalizeFiqh(u.Fiqh),
                Experience = profile?.ExperienceYears is null ? "0 years" : $"{profile.ExperienceYears} years",
                ExperienceYears = profile?.ExperienceYears,
                Languages = alimLanguages.Count == 0 ? "Urdu" : string.Join(", ", alimLanguages),
                Bio = profile?.Bio ?? "Profile not completed yet.",
                Qualification = profile?.Qualification,
                // Keep saved prayer times visible in the profile even while prayer-slot booking rules are disabled.
                PrayerTimes = GetPrayerTimes(profile),
                PrayerTimeConflict = prayerTimesEnabled && requestedDate.HasValue && requestedTime.HasValue
                    ? GetPrayerTimeConflict(profile, requestedDate.Value.ToDateTime(requestedTime.Value), requestedDate.Value.ToDateTime(requestedTime.Value).AddMinutes(requestedDuration))
                    : null,
                Availability = allAvailability,
                IsAvailable = profile?.IsAvailable ?? true,
                WeekendOff = profile?.WeekendOff ?? false,
                SearchRadiusKm = profile?.SearchRadiusKm > 0 ? profile.SearchRadiusKm : 25,
                BookingBufferMinutes = profile?.BookingBufferMinutes ?? 0,
                TravelFeePerKm = profile?.TravelFeePerKm ?? 0,
                IsWithinSearchRadius = distanceKm.HasValue && distanceKm.Value <= (double)(profile?.SearchRadiusKm > 0 ? profile.SearchRadiusKm : 25),
                Services = alimServices
                    .Where(assignment => assignment.AlimUserId == u.Id)
                    .Join(services, assignment => assignment.ServiceId, service => service.Id, (_, service) => service.Name)
                    .ToList(),
                ServicePrices = alimServices
                    .Where(assignment => assignment.AlimUserId == u.Id)
                    .Join(services, assignment => assignment.ServiceId, service => service.Id,
                        (assignment, service) => new AlimServicePriceDto
                        {
                            ServiceId = service.Id,
                            ServiceName = service.Name,
                            Price = assignment.PriceOverride ?? service.Price,
                            PriceOverride = assignment.PriceOverride
                        })
                    .ToList(),
                ReviewsList = reviewSet
                    .OrderByDescending(r => r.CreatedAt)
                    .Select(r => new AlimReviewDto
                    {
                        Rating = r.Rating,
                        Comment = r.Comment,
                        CreatedAt = r.CreatedAt
                    })
                    .ToList()
            };
        }).ToList();
    }


    private static double ParseDistance(string value)
    {
        var number = value.Replace(" KM", "", StringComparison.OrdinalIgnoreCase);
        return double.TryParse(number, out var d) ? d : double.MaxValue;
    }

    private static string? NormalizeCoverageCities(string? value)
    {
        var cities = (value ?? string.Empty).Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Where(city => city.Length <= 100)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Take(20)
            .ToArray();
        var normalized = string.Join(", ", cities);
        return normalized.Length == 0 ? null : normalized[..Math.Min(normalized.Length, 1000)];
    }

    private static TimeOnly? ParsePrayerTime(string? value)
        => TimeOnly.TryParse(value, out var parsed) ? parsed : null;

    private static List<PrayerTimeDto> GetPrayerTimes(AlimProfile? profile)
    {
        if (profile is null) return [];
        var times = new (string Name, TimeOnly? Start, TimeOnly? End)[]
        {
            ("Fajr", profile.FajrTime, profile.FajrEndTime), ("Dhuhr", profile.DhuhrTime, profile.DhuhrEndTime), ("Jummah", profile.JummahTime, profile.JummahEndTime),
            ("Asr", profile.AsrTime, profile.AsrEndTime), ("Maghrib", profile.MaghribTime, profile.MaghribEndTime),
            ("Isha", profile.IshaTime, profile.IshaEndTime)
        };
        return times.Where(x => x.Start.HasValue)
            .Select(x => new PrayerTimeDto { Name = x.Name, Time = x.Start!.Value.ToString("HH:mm"), EndTime = (x.End ?? x.Start.Value.AddHours(1)).ToString("HH:mm") })
            .ToList();
    }

    private static string? GetPrayerTimeConflict(AlimProfile? profile, DateTime start, DateTime end)
    {
        if (profile is null) return null;
        for (var date = start.Date; date <= end.Date; date = date.AddDays(1))
        {
            var conflict = GetPrayerTimes(profile)
                .Where(prayer => prayer.Name != "Jummah" || date.DayOfWeek == DayOfWeek.Friday)
                .FirstOrDefault(prayer =>
            {
                var prayerStart = date.Add(TimeOnly.Parse(prayer.Time).ToTimeSpan());
                var prayerEndTime = TimeOnly.Parse(prayer.EndTime ?? prayer.Time);
                var prayerEnd = date.Add(prayerEndTime.ToTimeSpan());
                if (prayerEnd <= prayerStart) prayerEnd = prayerEnd.AddDays(1);
                return prayerStart < end && prayerEnd > start;
            });
            if (conflict is not null) return conflict.Name;
        }
        return null;
    }

    private static bool IsPrayerTimeSlot(AlimProfile? profile, AlimAvailability slot)
    {
        if (profile is null) return false;
        var start = slot.IsRecurring
            ? slot.StartTime
            : slot.StartDateTime.HasValue ? TimeOnly.FromDateTime(slot.StartDateTime.Value) : null;
        var end = slot.IsRecurring
            ? slot.EndTime
            : slot.EndDateTime.HasValue ? TimeOnly.FromDateTime(slot.EndDateTime.Value) : null;
        if (!start.HasValue || !end.HasValue) return false;
        var slotDay = slot.IsRecurring
            ? (slot.Weekday.HasValue ? (DayOfWeek)slot.Weekday.Value : (DayOfWeek?)null)
            : slot.StartDateTime?.DayOfWeek;
        return GetPrayerTimes(profile)
            .Where(prayer => prayer.Name != "Jummah" || slotDay == DayOfWeek.Friday)
            .Any(prayer =>
        {
            var prayerStart = TimeOnly.Parse(prayer.Time);
            var prayerEnd = TimeOnly.Parse(prayer.EndTime ?? prayer.Time);
            return start.Value < prayerEnd && end.Value > prayerStart;
        });
    }

    private static double CalculateDistanceKm(double latitude1, double longitude1, double latitude2, double longitude2)
    {
        const double earthRadiusKm = 6371;
        var latitudeDelta = DegreesToRadians(latitude2 - latitude1);
        var longitudeDelta = DegreesToRadians(longitude2 - longitude1);
        var a = Math.Sin(latitudeDelta / 2) * Math.Sin(latitudeDelta / 2) +
                Math.Cos(DegreesToRadians(latitude1)) * Math.Cos(DegreesToRadians(latitude2)) *
                Math.Sin(longitudeDelta / 2) * Math.Sin(longitudeDelta / 2);
        return earthRadiusKm * 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
    }

    private static double DegreesToRadians(double value) => value * Math.PI / 180;

    private static string MakeInitials(string fullName)
    {
        var parts = fullName.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (parts.Length == 0) return "A";
        if (parts.Length == 1) return parts[0].Substring(0, Math.Min(2, parts[0].Length)).ToUpperInvariant();
        return string.Concat(parts.Take(2).Select(p => char.ToUpperInvariant(p[0])));
    }

    private static string NormalizeFiqh(string? fiqh)
    {
        return string.IsNullOrWhiteSpace(fiqh) ? "Hanafi" : fiqh.Trim();
    }

    private static DateTime PakistanNow()
    {
        TimeZoneInfo zone;
        try { zone = TimeZoneInfo.FindSystemTimeZoneById("Pakistan Standard Time"); }
        catch (TimeZoneNotFoundException) { zone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Karachi"); }
        return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, zone);
    }
}
