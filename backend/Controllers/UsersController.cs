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
    private readonly ApplicationDbContext _dbContext;

    public UsersController(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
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
    public IActionResult Update(int id, UpdateUserRequest request)
    {
        if (!User.OwnsUser(id)) return StatusCode(403, new { message = "Forbidden" });

        var user = _dbContext.Users.FirstOrDefault(u => u.UserId == id);
        if (user == null) return NotFound(new { message = "User not found." });

        user.FullName = request.FullName;
        user.PhoneNumber = request.PhoneNumber;
        user.City = request.City;
        user.ProfilePicture = request.ProfilePicture;
        user.UpdatedAt = DateTime.UtcNow;
        _dbContext.SaveChanges();

        return Ok(user);
    }

    [HttpPut("{id}/alim-profile")]
    public IActionResult UpdateAlimProfile(int id, UpdateAlimProfileRequest request)
    {
        if (!User.OwnsUser(id) || !User.IsAlim()) return StatusCode(403, new { message = "Forbidden" });

        var user = _dbContext.Users.FirstOrDefault(u => u.UserId == id);
        if (user == null) return NotFound(new { message = "User not found." });

        var alim = _dbContext.Alims.FirstOrDefault(a => a.UserId == id);
        if (alim == null) return NotFound(new { message = "Alim profile not found." });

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

        user.FullName = request.FullName;
        user.PhoneNumber = request.PhoneNumber;
        user.City = request.City;
        user.ProfilePicture = request.ProfilePicture;
        user.Latitude = request.Latitude;
        user.Longitude = request.Longitude;
        alim.Qualification = request.Qualification;
        alim.SelectedFiqh = request.SelectedFiqh;
        alim.ServiceRadius = request.ServiceRadius;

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

        return Ok(new { user, alim, selectedServiceIds });
    }
}

public class UpdateUserRequest
{
    public string FullName { get; set; } = string.Empty;
    public string PhoneNumber { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public string ProfilePicture { get; set; } = string.Empty;
}

public class UpdateAlimProfileRequest
{
    public string FullName { get; set; } = string.Empty;
    public string PhoneNumber { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public string ProfilePicture { get; set; } = string.Empty;
    public string Qualification { get; set; } = string.Empty;
    public string SelectedFiqh { get; set; } = string.Empty;
    [Range(5, 100)]
    public int ServiceRadius { get; set; } = 5;
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public List<int>? SelectedServiceIds { get; set; }
}
