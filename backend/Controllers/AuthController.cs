using AlimOnlineBackend.Models;
using AlimOnlineBackend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimOnlineBackend.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly ApplicationDbContext _dbContext;
    private readonly JwtTokenService _jwtTokenService;

    public AuthController(ApplicationDbContext dbContext, JwtTokenService jwtTokenService)
    {
        _dbContext = dbContext;
        _jwtTokenService = jwtTokenService;
    }

    private (int? CustomerId, int? AlimId) GetRoleRecordIds(User user)
    {
        if (user.Role.Equals("customer", StringComparison.OrdinalIgnoreCase))
        {
            return (_dbContext.Customers
                .Where(c => c.UserId == user.UserId)
                .Select(c => (int?)c.CustomerId)
                .FirstOrDefault(), null);
        }

        if (user.Role.Equals("alim", StringComparison.OrdinalIgnoreCase))
        {
            return (null, _dbContext.Alims
                .Where(a => a.UserId == user.UserId)
                .Select(a => (int?)a.AlimId)
                .FirstOrDefault());
        }

        return (null, null);
    }

    [AllowAnonymous]
    [HttpGet("health")]
    public IActionResult Health()
    {
        return Ok(new { message = "Backend is healthy", timestamp = DateTime.UtcNow, baseUrl = $"{Request.Scheme}://{Request.Host}" });
    }

    [AllowAnonymous]
    [HttpPost("register")]
    public IActionResult Register(RegisterRequest request)
    {
        try
        {
            var normalizedEmail = request.Email.Trim().ToLowerInvariant();
            var normalizedRole = request.Role.Trim().ToLowerInvariant();
            string? normalizedFiqh = null;
            if (normalizedRole == "alim")
            {
                normalizedFiqh = UsersController.NormalizeFiqh(request.Fiqh);
                if (normalizedFiqh == null)
                {
                    return BadRequest(new { message = "Select a valid fiqh (Hanafi, Shafi, Maliki or Hanbali)." });
                }
            }
            if (_dbContext.Users.Any(u => u.Email.ToLower() == normalizedEmail))
            {
                return BadRequest(new { message = "Email already in use." });
            }

            if (_dbContext.Users.Any(u => u.PhoneNumber == request.PhoneNumber.Trim()))
            {
                return BadRequest(new { message = "Phone number already registered." });
            }

            var user = new User
            {
                FullName = request.FullName.Trim(),
                Email = normalizedEmail,
                PasswordHash = PasswordHasher.Hash(request.Password),
                PhoneNumber = request.PhoneNumber.Trim(),
                City = string.IsNullOrWhiteSpace(request.City) ? null : request.City.Trim(),
                Role = normalizedRole,
                IsActive = true
            };

            _dbContext.Users.Add(user);
            _dbContext.SaveChanges();

            // Create Customer or Alim record based on role
            if (normalizedRole == "customer")
            {
                var customer = new Customer { UserId = user.UserId };
                _dbContext.Customers.Add(customer);
            }
            else if (normalizedRole == "alim")
            {
                var alim = new Alim
                {
                    UserId = user.UserId,
                    SelectedFiqh = normalizedFiqh,
                    ServiceRadius = 5
                };
                _dbContext.Alims.Add(alim);
            }

            _dbContext.SaveChanges();

            var (customerId, alimId) = GetRoleRecordIds(user);
            var (token, expiresAtUtc) = _jwtTokenService.CreateToken(user, customerId, alimId);

            return CreatedAtAction(nameof(GetProfile), new { id = user.UserId }, new
            {
                userId = user.UserId,
                fullName = user.FullName,
                email = user.Email,
                phoneNumber = user.PhoneNumber,
                city = user.City,
                role = user.Role,
                isActive = user.IsActive,
                customerId,
                alimId,
                token,
                tokenType = "Bearer",
                expiresAt = expiresAtUtc,
            });
        }
        catch (DbUpdateException ex)
        {
            // Handle database constraint violations
            if (ex.InnerException?.Message.Contains("PhoneNumber") == true)
            {
                return BadRequest(new { message = "Phone number already registered." });
            }
            if (ex.InnerException?.Message.Contains("Email") == true)
            {
                return BadRequest(new { message = "Email already in use." });
            }
            
            return StatusCode(500, new { message = "Database error occurred during registration." });
        }
        catch (Exception)
        {
            return StatusCode(500, new { message = "An error occurred during registration." });
        }
    }

    [AllowAnonymous]
    [HttpPost("login")]
    public IActionResult Login(LoginRequest request)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = _dbContext.Users.FirstOrDefault(u => u.Email.ToLower() == normalizedEmail);
        if (user == null || !user.IsActive || !PasswordHasher.Verify(request.Password, user.PasswordHash))
        {
            return Unauthorized(new { message = "Invalid credentials." });
        }

        // Transparently upgrade legacy (unsalted SHA-256) hashes to PBKDF2.
        if (PasswordHasher.NeedsRehash(user.PasswordHash))
        {
            user.PasswordHash = PasswordHasher.Hash(request.Password);
            user.UpdatedAt = DateTime.UtcNow;
            _dbContext.SaveChanges();
        }

        var (customerId, alimId) = GetRoleRecordIds(user);
        var (token, expiresAtUtc) = _jwtTokenService.CreateToken(user, customerId, alimId);

        return Ok(new
        {
            message = "Login successful",
            userId = user.UserId,
            role = user.Role,
            customerId,
            alimId,
            token,
            tokenType = "Bearer",
            expiresAt = expiresAtUtc,
        });
    }

    [Authorize]
    [HttpGet("profile/{id}")]
    public IActionResult GetProfile(int id)
    {
        if (!User.OwnsUser(id)) return StatusCode(403, new { message = "Forbidden" });

        var user = _dbContext.Users.FirstOrDefault(u => u.UserId == id);
        if (user == null) return NotFound(new { message = "User not found." });
        
        var profileDto = new UserDto
        {
            UserId = user.UserId,
            FullName = user.FullName,
            Email = user.Email,
            PhoneNumber = user.PhoneNumber,
            City = user.City,
            ProfilePicture = user.ProfilePicture,
            // Alias the profile screens read.
            ProfileImageUrl = user.ProfilePicture,
            Latitude = user.Latitude,
            Longitude = user.Longitude,
            Role = user.Role,
            IsActive = user.IsActive,
            CreatedAt = user.CreatedAt
        };
        
        // Fetch Alim-specific data if user is an Alim
        if (user.Role.ToLower() == "alim")
        {
            var alim = _dbContext.Alims.FirstOrDefault(a => a.UserId == id);
            if (alim != null)
            {
                profileDto.AlimId = alim.AlimId;
                profileDto.SelectedFiqh = alim.SelectedFiqh;
                profileDto.ServiceRadius = alim.ServiceRadius;
                profileDto.Qualification = alim.Qualification;
                profileDto.PrayerTimes = PrayerTimes.ToDto(alim);
                var selectedServiceIds = _dbContext.AlimServices
                    .Where(alimService => alimService.AlimId == alim.AlimId)
                    .Select(alimService => alimService.ServiceId)
                    .ToArray();
                if (selectedServiceIds.Length > 0)
                {
                    profileDto.SelectedServiceIds = selectedServiceIds;
                }
            }
        }
        else if (user.Role.ToLower() == "customer")
        {
            var customer = _dbContext.Customers.FirstOrDefault(c => c.UserId == id);
            if (customer != null)
            {
                profileDto.CustomerId = customer.CustomerId;
            }
        }
        
        return Ok(profileDto);
    }

    [Authorize]
    [HttpPost("update-location/{id}")]
    public IActionResult UpdateLocation(int id, UpdateLocationRequest? request)
    {
        if (!User.OwnsUser(id)) return StatusCode(403, new { message = "Forbidden" });

        if (request == null
            || !double.IsFinite(request.Latitude) || request.Latitude is < -90 or > 90
            || !double.IsFinite(request.Longitude) || request.Longitude is < -180 or > 180)
        {
            return BadRequest(new { message = "Latitude must be between -90 and 90 and longitude between -180 and 180." });
        }

        try
        {
            var user = _dbContext.Users.FirstOrDefault(u => u.UserId == id);
            if (user == null) return NotFound(new { message = "User not found." });

            user.Latitude = request.Latitude;
            user.Longitude = request.Longitude;
            user.UpdatedAt = DateTime.UtcNow;

            _dbContext.Users.Update(user);
            _dbContext.SaveChanges();

            return Ok(new { message = "Location updated successfully", userId = id });
        }
        catch (Exception)
        {
            return StatusCode(500, new { message = "Error updating location" });
        }
    }
}

public class UserDto
{
    public int UserId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PhoneNumber { get; set; } = string.Empty;
    public string? City { get; set; }
    public string? ProfilePicture { get; set; }
    public string? ProfileImageUrl { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public string Role { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public DateTime CreatedAt { get; set; }
    
    // Alim-specific fields
    public int? AlimId { get; set; }
    public string? SelectedFiqh { get; set; }
    public int ServiceRadius { get; set; } = 5;
    public string? Qualification { get; set; }
    public int[]? SelectedServiceIds { get; set; }
    // Namaz unavailability windows; null for customers.
    public PrayerTimesDto? PrayerTimes { get; set; }
    
    // Customer-specific fields
    public int? CustomerId { get; set; }
}

public class UpdateLocationRequest
{
    public double Latitude { get; set; }
    public double Longitude { get; set; }
}
