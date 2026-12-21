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
    private readonly ApplicationDbContext _dbContext;

    public AvailabilityController(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    [HttpGet("alim/{alimId}")]
    public IActionResult GetForAlim(int alimId)
    {
        var availability = _dbContext.Availabilities
            .Where(a => a.AlimId == alimId)
            .ToList()  // Load to memory first
            .OrderBy(a => GetDayOrder(a.AvailableDay))
            .ToList();
        return Ok(availability);
    }

    [HttpPost]
    public IActionResult Create(CreateAvailabilityRequest request)
    {
        try
        {
            if (request != null && !User.OwnsAlim(request.AlimId)) return StatusCode(403, new { message = "Forbidden" });

            if (request == null || request.Availability == null || request.Availability.Count == 0)
            {
                return BadRequest(new { error = "No availability data provided" });
            }

            // Validate the request
            foreach (var item in request.Availability)
            {
                if (string.IsNullOrEmpty(item.Day))
                {
                    return BadRequest(new { error = "Day name is required for each availability" });
                }
            }

            // Remove existing availability for this alim
            var existingEntries = _dbContext.Availabilities.Where(a => a.AlimId == request.AlimId).ToList();
            _dbContext.Availabilities.RemoveRange(existingEntries);

            // Add new availability entries
            foreach (var dayEntry in request.Availability)
            {
                var entry = new Availability
                {
                    AlimId = request.AlimId,
                    AvailableDay = dayEntry.Day,
                    StartTime = dayEntry.StartTime,
                    EndTime = dayEntry.EndTime
                };
                _dbContext.Availabilities.Add(entry);
            }

            _dbContext.SaveChanges();
            return Ok(new { success = true, message = "Availability saved successfully" });
        }
        catch (Exception ex)
        {
            return BadRequest(new { error = ex.Message, details = ex.InnerException?.Message });
        }
    }

    [HttpPut("{id}")]
    public IActionResult Update(int id, UpdateAvailabilityRequest request)
    {
        var existing = _dbContext.Availabilities.FirstOrDefault(a => a.AvailabilityId == id);
        if (existing == null) return NotFound();
        if (!User.OwnsAlim(existing.AlimId)) return StatusCode(403, new { message = "Forbidden" });

        existing.AvailableDay = request.AvailableDay;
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
