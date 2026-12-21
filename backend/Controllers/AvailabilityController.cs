using System.Collections.Generic;
using AlimOnlineBackend.Models;
using AlimOnlineBackend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimOnlineBackend.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class AvailabilityController : ControllerBase
{
    private static readonly string[] CanonicalDays =
        { "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday" };

    // Hourly slots for a full week is 168; anything beyond that is junk input.
    private const int MaxEntries = 200;

    private readonly ApplicationDbContext _dbContext;

    public AvailabilityController(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    [HttpGet("alim/{alimId}")]
    public IActionResult GetForAlim(int alimId)
    {
        // The owning Alim manages it; customers may view it to book.
        // Other Alims have no need to read a colleague's schedule.
        if (!User.OwnsAlim(alimId) && !User.IsCustomer())
            return StatusCode(403, new { message = "Forbidden" });

        var availability = _dbContext.Availabilities
            .Where(a => a.AlimId == alimId)
            .ToList()  // Load to memory first
            .OrderBy(a => GetDayOrder(a.AvailableDay))
            .ThenBy(a => a.StartTime)
            .ToList();
        return Ok(availability);
    }

    [HttpGet("alim/{alimId}/prayer-times")]
    public IActionResult GetPrayerTimes(int alimId)
    {
        // Same read access as the schedule itself: the owning Alim, or
        // any customer deciding when to book.
        if (!User.OwnsAlim(alimId) && !User.IsCustomer())
            return StatusCode(403, new { message = "Forbidden" });

        var alim = _dbContext.Alims.FirstOrDefault(a => a.AlimId == alimId);
        if (alim == null) return NotFound(new { message = "Alim profile not found." });

        return Ok(new { alimId = alim.AlimId, prayerTimes = PrayerTimes.ToDto(alim) });
    }

    [HttpPut("alim/{alimId}/prayer-times")]
    public IActionResult UpdatePrayerTimes(int alimId, UpdatePrayerTimesRequest? request)
    {
        // Owner only: an Alim sets their own namaz windows.
        if (!User.OwnsAlim(alimId)) return StatusCode(403, new { message = "Forbidden" });
        if (request?.PrayerTimes == null)
        {
            return BadRequest(new { message = "Prayer times are required. Send { prayerTimes: { fajr, zuhr, asr, maghrib, isha } }." });
        }

        var alim = _dbContext.Alims.FirstOrDefault(a => a.AlimId == alimId);
        if (alim == null) return NotFound(new { message = "Alim profile not found." });

        // Replaces all five windows; a null prayer clears that prayer.
        if (!PrayerTimes.TryParse(request.PrayerTimes, out var ranges, out var error))
        {
            return BadRequest(new { message = error });
        }

        PrayerTimes.Apply(alim, ranges);
        _dbContext.SaveChanges();

        return Ok(new { alimId = alim.AlimId, prayerTimes = PrayerTimes.ToDto(alim) });
    }

    [HttpPost]
    public IActionResult Create(CreateAvailabilityRequest? request)
    {
        if (request?.Availability == null)
        {
            return BadRequest(new { message = "No availability data provided" });
        }

        if (!User.OwnsAlim(request.AlimId)) return StatusCode(403, new { message = "Forbidden" });

        var alim = _dbContext.Alims.FirstOrDefault(a => a.AlimId == request.AlimId);
        if (alim == null)
        {
            return NotFound(new { message = "Alim profile not found." });
        }

        if (request.Availability.Count > MaxEntries)
        {
            return BadRequest(new { message = "Too many availability entries." });
        }

        // Validate everything before touching existing rows, so a bad
        // payload never wipes a previously saved schedule. An empty list
        // is valid and simply clears the schedule.
        var normalized = new List<Availability>();
        foreach (var item in request.Availability)
        {
            if (item == null || !TryNormalizeDay(item.Day, out var day))
            {
                return BadRequest(new { message = "Each availability entry needs a valid day (Monday to Sunday)." });
            }
            if (item.StartTime >= item.EndTime)
            {
                return BadRequest(new { message = $"Availability on {day} must start before it ends." });
            }
            // Services are unavailable during namaz: an availability entry
            // may touch a prayer window but never overlap it.
            var prayerOverlap = PrayerTimes.FindOverlap(alim, item.StartTime, item.EndTime);
            if (prayerOverlap != null)
            {
                return BadRequest(new
                {
                    message = $"Availability on {day} overlaps {prayerOverlap.Name} namaz (prayer) time ({prayerOverlap.Label}). Please choose times outside namaz time."
                });
            }
            normalized.Add(new Availability
            {
                AlimId = request.AlimId,
                AvailableDay = day,
                StartTime = item.StartTime,
                EndTime = item.EndTime,
            });
        }

        if (HasOverlap(normalized))
        {
            return BadRequest(new { message = "Availability entries for the same day must not overlap." });
        }

        // Replace existing availability for this alim.
        var existingEntries = _dbContext.Availabilities.Where(a => a.AlimId == request.AlimId).ToList();
        _dbContext.Availabilities.RemoveRange(existingEntries);
        _dbContext.Availabilities.AddRange(normalized);
        _dbContext.SaveChanges();

        return Ok(new { success = true, message = "Availability saved successfully" });
    }

    [HttpPut("{id}")]
    public IActionResult Update(int id, UpdateAvailabilityRequest? request)
    {
        var existing = _dbContext.Availabilities.FirstOrDefault(a => a.AvailabilityId == id);
        if (existing == null) return NotFound();
        if (!User.OwnsAlim(existing.AlimId)) return StatusCode(403, new { message = "Forbidden" });

        if (request == null || !TryNormalizeDay(request.AvailableDay, out var day))
        {
            return BadRequest(new { message = "A valid day (Monday to Sunday) is required." });
        }
        if (request.StartTime >= request.EndTime)
        {
            return BadRequest(new { message = "Availability must start before it ends." });
        }

        var alim = _dbContext.Alims.FirstOrDefault(a => a.AlimId == existing.AlimId);
        var prayerOverlap = alim == null
            ? null
            : PrayerTimes.FindOverlap(alim, request.StartTime, request.EndTime);
        if (prayerOverlap != null)
        {
            return BadRequest(new
            {
                message = $"Availability on {day} overlaps {prayerOverlap.Name} namaz (prayer) time ({prayerOverlap.Label}). Please choose times outside namaz time."
            });
        }

        var overlaps = _dbContext.Availabilities.Any(a =>
            a.AlimId == existing.AlimId
            && a.AvailabilityId != id
            && a.AvailableDay == day
            && a.StartTime < request.EndTime
            && request.StartTime < a.EndTime);
        if (overlaps)
        {
            return BadRequest(new { message = "Availability entries for the same day must not overlap." });
        }

        existing.AvailableDay = day;
        existing.StartTime = request.StartTime;
        existing.EndTime = request.EndTime;
        _dbContext.SaveChanges();

        return Ok(existing);
    }

    [HttpDelete("{id}")]
    public IActionResult Delete(int id)
    {
        var existing = _dbContext.Availabilities.FirstOrDefault(a => a.AvailabilityId == id);
        if (existing == null) return NotFound();
        if (!User.OwnsAlim(existing.AlimId)) return StatusCode(403, new { message = "Forbidden" });

        _dbContext.Availabilities.Remove(existing);
        _dbContext.SaveChanges();
        return Ok(new { success = true });
    }

    /// <summary>Accepts full day names (any case) and 3-letter abbreviations.</summary>
    internal static bool TryNormalizeDay(string? value, out string day)
    {
        day = string.Empty;
        if (string.IsNullOrWhiteSpace(value)) return false;

        var trimmed = value.Trim();
        foreach (var canonical in CanonicalDays)
        {
            if (string.Equals(trimmed, canonical, StringComparison.OrdinalIgnoreCase)
                || string.Equals(trimmed, canonical[..3], StringComparison.OrdinalIgnoreCase))
            {
                day = canonical;
                return true;
            }
        }
        return false;
    }

    private static bool HasOverlap(List<Availability> entries)
    {
        foreach (var dayGroup in entries.GroupBy(e => e.AvailableDay))
        {
            var ordered = dayGroup.OrderBy(e => e.StartTime).ToList();
            for (var i = 1; i < ordered.Count; i++)
            {
                // Adjacent slots (end == next start) are fine.
                if (ordered[i].StartTime < ordered[i - 1].EndTime) return true;
            }
        }
        return false;
    }

    private int GetDayOrder(string day)
    {
        return day.ToLower() switch
        {
            "monday" => 1,
            "tuesday" => 2,
            "wednesday" => 3,
            "thursday" => 4,
            "friday" => 5,
            "saturday" => 6,
            "sunday" => 7,
            _ => 8
        };
    }
}

public class UpdatePrayerTimesRequest
{
    public PrayerTimesDto? PrayerTimes { get; set; }
}

public class CreateAvailabilityRequest
{
    public int AlimId { get; set; }
    public List<DayAvailability> Availability { get; set; } = new();
}

public class DayAvailability
{
    public string Day { get; set; } = string.Empty;
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
}

public class UpdateAvailabilityRequest
{
    public string AvailableDay { get; set; } = string.Empty;
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
}
