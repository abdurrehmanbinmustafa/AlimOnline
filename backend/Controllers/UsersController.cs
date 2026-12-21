using AlimOnlineBackend.Models;
using AlimOnlineBackend.Services;
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimOnlineBackend.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class UsersController : ControllerBase
{
    internal static readonly string[] SupportedFiqh = { "Hanafi", "Shafi", "Maliki", "Hanbali" };

    private readonly ApplicationDbContext _dbContext;

    public UsersController(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    /// <summary>Canonical fiqh name, or null when the value is not supported.</summary>
    internal static string? NormalizeFiqh(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        return SupportedFiqh.FirstOrDefault(
            fiqh => string.Equals(fiqh, value.Trim(), StringComparison.OrdinalIgnoreCase));
    }

    [HttpGet("{id}")]
    public IActionResult Get(int id)
    {
        if (!User.OwnsUser(id)) return StatusCode(403, new { message = "Forbidden" });

        var user = _dbContext.Users.FirstOrDefault(u => u.UserId == id);
        if (user == null) return NotFound(new { message = "User not found." });
        return Ok(user);
    }

    [HttpPut("{id}")]
    public IActionResult Update(int id, UpdateUserRequest? request)
    {
        if (!User.OwnsUser(id)) return StatusCode(403, new { message = "Forbidden" });
        if (request == null) return BadRequest(new { message = "Request body is required." });

        var user = _dbContext.Users.FirstOrDefault(u => u.UserId == id);
        if (user == null) return NotFound(new { message = "User not found." });

        // Partial update: omitted (null) fields keep their saved values,
        // so a client that does not send e.g. the profile picture cannot
        // wipe it. The customer profile screen sends "profileImageUrl".
        var error = ApplyUserFields(user, request.FullName, request.PhoneNumber,
            request.City, request.ProfilePicture ?? request.ProfileImageUrl);
        if (error != null) return BadRequest(new { message = error });

        user.UpdatedAt = DateTime.UtcNow;
        _dbContext.SaveChanges();

        return Ok(user);
    }

    [HttpPut("{id}/alim-profile")]
    public IActionResult UpdateAlimProfile(int id, UpdateAlimProfileRequest? request)
    {
        if (!User.OwnsUser(id) || !User.IsAlim()) return StatusCode(403, new { message = "Forbidden" });
        if (request == null) return BadRequest(new { message = "Request body is required." });

        var user = _dbContext.Users.FirstOrDefault(u => u.UserId == id);
        if (user == null) return NotFound(new { message = "User not found." });

        var alim = _dbContext.Alims.FirstOrDefault(a => a.UserId == id);
        if (alim == null) return NotFound(new { message = "Alim profile not found." });

        // Validate everything before mutating, so a rejected payload
        // leaves the saved profile untouched.
        string? normalizedFiqh = null;
        if (request.SelectedFiqh != null)
        {
            normalizedFiqh = NormalizeFiqh(request.SelectedFiqh);
            if (normalizedFiqh == null)
            {
                return BadRequest(new { message = "Selected fiqh must be Hanafi, Shafi, Maliki or Hanbali." });
            }
        }
        if (request.Qualification is { Length: > 200 })
        {
            return BadRequest(new { message = "Qualification must be 200 characters or fewer." });
        }
        if (request.ServiceRadius.HasValue && request.ServiceRadius is < 5 or > 100)
        {
            return BadRequest(new { message = "Service radius must be between 5 and 100 km." });
        }
        // Location is a pair: sending only one coordinate, or values
        // outside the valid ranges, is rejected instead of persisting a
        // pin that breaks nearby search. Omitting both keeps the saved pin.
        if (request.Latitude.HasValue != request.Longitude.HasValue)
        {
            return BadRequest(new { message = "Latitude and longitude must be provided together." });
        }
        if (request.Latitude.HasValue
            && (!double.IsFinite(request.Latitude.Value) || request.Latitude is < -90 or > 90
                || !double.IsFinite(request.Longitude!.Value) || request.Longitude is < -180 or > 180))
        {
            return BadRequest(new { message = "Latitude must be between -90 and 90 and longitude between -180 and 180." });
        }

        // Optional namaz windows: when present they replace all five
        // (a null prayer clears it); when absent they stay unchanged.
        // Validated up front so a bad payload mutates nothing.
        IReadOnlyList<PrayerRange>? prayerRanges = null;
        if (request.PrayerTimes != null
            && !PrayerTimes.TryParse(request.PrayerTimes, out prayerRanges, out var prayerError))
        {
            return BadRequest(new { message = prayerError });
        }

        int[]? selectedServiceIds = null;
        if (request.SelectedServiceIds is not null)
        {
            selectedServiceIds = request.SelectedServiceIds.Distinct().ToArray();
            if (selectedServiceIds.Length == 0)
            {
                return BadRequest(new { message = "Select at least one service." });
            }

            var availableServiceIds = _dbContext.Services
                .Where(service => selectedServiceIds.Contains(service.ServiceId))
                .Select(service => service.ServiceId)
                .ToHashSet();
            if (availableServiceIds.Count != selectedServiceIds.Length)
            {
                return BadRequest(new { message = "One or more selected services are invalid." });
            }
        }

        var error = ApplyUserFields(user, request.FullName, request.PhoneNumber,
            request.City, request.ProfilePicture);
        if (error != null) return BadRequest(new { message = error });

        if (request.Latitude.HasValue)
        {
            user.Latitude = request.Latitude;
            user.Longitude = request.Longitude;
        }
        if (request.Qualification != null)
        {
            alim.Qualification = string.IsNullOrWhiteSpace(request.Qualification)
                ? null
                : request.Qualification.Trim();
        }
        if (normalizedFiqh != null) alim.SelectedFiqh = normalizedFiqh;
        if (prayerRanges != null) PrayerTimes.Apply(alim, prayerRanges);
        if (request.ServiceRadius.HasValue) alim.ServiceRadius = request.ServiceRadius.Value;
        user.UpdatedAt = DateTime.UtcNow;

        if (selectedServiceIds is not null)
        {
            var existingServices = _dbContext.AlimServices
                .Where(alimService => alimService.AlimId == alim.AlimId)
                .ToList();
            var existingServiceIds = existingServices
                .Select(alimService => alimService.ServiceId)
                .ToHashSet();
            var selectedServiceIdSet = selectedServiceIds.ToHashSet();
            _dbContext.AlimServices.RemoveRange(
                existingServices.Where(alimService => !selectedServiceIdSet.Contains(alimService.ServiceId)));
            _dbContext.AlimServices.AddRange(selectedServiceIds
                .Where(serviceId => !existingServiceIds.Contains(serviceId))
                .Select(serviceId => new AlimService
            {
                AlimId = alim.AlimId,
                ServiceId = serviceId,
            }));
        }

        _dbContext.SaveChanges();

        // Always report the Alim's actual selected services, even when
        // the request omitted selectedServiceIds (no change requested).
        selectedServiceIds ??= _dbContext.AlimServices
            .Where(alimService => alimService.AlimId == alim.AlimId)
            .Select(alimService => alimService.ServiceId)
            .ToArray();

        return Ok(new { user, alim, selectedServiceIds, prayerTimes = PrayerTimes.ToDto(alim) });
    }

    /// <summary>
    /// Applies provided (non-null) user fields after validation.
    /// Returns an error message, or null on success. Nothing is mutated
    /// when an error is returned.
    /// </summary>
    private static string? ApplyUserFields(
        User user, string? fullName, string? phoneNumber, string? city, string? profilePicture)
    {
        if (fullName != null && (fullName.Trim().Length is < 2 or > 100))
        {
            return "Full name must be between 2 and 100 characters.";
        }
        if (phoneNumber != null && (phoneNumber.Trim().Length is < 7 or > 20))
        {
            return "Phone number must be between 7 and 20 characters.";
        }
        if (city is { Length: > 50 })
        {
            return "City must be 50 characters or fewer.";
        }
        if (profilePicture is { Length: > 255 })
        {
            return "Profile picture reference must be 255 characters or fewer.";
        }

        if (fullName != null) user.FullName = fullName.Trim();
        if (phoneNumber != null) user.PhoneNumber = phoneNumber.Trim();
        if (city != null) user.City = string.IsNullOrWhiteSpace(city) ? null : city.Trim();
        // Screens send "" when they do not know the current picture, so
        // an empty value means "unchanged", not "remove".
        if (!string.IsNullOrWhiteSpace(profilePicture))
        {
            user.ProfilePicture = profilePicture.Trim();
        }
        return null;
    }
}

public class UpdateUserRequest
{
    public string? FullName { get; set; }
    public string? PhoneNumber { get; set; }
    public string? City { get; set; }
    public string? ProfilePicture { get; set; }
    // Alias sent by the customer profile screen.
    public string? ProfileImageUrl { get; set; }
}

public class UpdateAlimProfileRequest
{
    public string? FullName { get; set; }
    public string? PhoneNumber { get; set; }
    public string? City { get; set; }
    public string? ProfilePicture { get; set; }
    public string? Qualification { get; set; }
    public string? SelectedFiqh { get; set; }
    // Nullable so omitting it keeps the saved radius instead of resetting
    // it to the default. Range (5-100 km) matches the app's slider.
    [Range(5, 100)]
    public int? ServiceRadius { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public List<int>? SelectedServiceIds { get; set; }
    // Optional: present = replace all five namaz windows (null prayer =
    // cleared); absent = leave the saved windows unchanged.
    public PrayerTimesDto? PrayerTimes { get; set; }
}
