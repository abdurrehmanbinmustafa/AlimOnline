// Ye controller registration aur login ke endpoints provide karta hai.
using AlimNext.Api.Data;
using AlimNext.Api.Dtos;
using AlimNext.Api.Models;
using AlimNext.Api.Services;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authorization;
using System.Security.Claims;
using System.Net.Mail;
using System.Net;
using System.Security.Cryptography;
using System.Text;

namespace AlimNext.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController(AlimNextDbContext db, ILogger<AuthController> logger, IWebHostEnvironment environment, IConfiguration builderConfiguration) : ControllerBase
{
    // Naya user create karke us ka session data frontend ko return karta hai.
    [HttpPost("register")]
    public async Task<ActionResult<RegisterResponse>> Register(RegisterRequest request)
    {
        try
        {
            var email = request.Email.Trim().ToLowerInvariant();
            var role = request.Role.Trim().ToLowerInvariant();
            if (request.FullName.Trim().Length is < 2 or > 200)
                return BadRequest(new { error = "Enter a name between 2 and 200 characters." });
            if (!MailAddress.TryCreate(email, out _))
                return BadRequest(new { error = "Enter a valid email address." });
            if (!IsStrongPassword(request.Password))
                return BadRequest(new { error = "Password must be at least 12 characters and include uppercase, lowercase, a number, and a symbol." });
            var phone = request.PhoneNumber ?? request.Phone;
            if (!IsValidPhone(phone))
                return BadRequest(new { error = "Enter a valid phone number with 7 to 15 digits." });
            if (role is not ("customer" or "alim"))
            {
                return BadRequest(new { error = "Unsupported account role." });
            }
            if (!GenderNormalizer.TryNormalize(request.Gender, out var gender))
                return BadRequest(new { error = "Select Male or Female for gender." });
            var exists = await db.Users.AnyAsync(x => x.Email.ToLower() == email);
            if (exists)
            {
                return Conflict(new { error = "Email already exists." });
            }
            if (!string.IsNullOrWhiteSpace(request.ReferralCode)
                && !await db.Users.AnyAsync(x => x.ReferralCode == request.ReferralCode.Trim().ToUpperInvariant() && x.IsActive))
                return BadRequest(new { error = "That referral code was not found. Check it and try again." });

            var user = new User
            {
                Role = role,
                FullName = request.FullName.Trim(),
                Email = email,
                PasswordHash = PasswordHasherService.HashPassword(new User(), request.Password),
                Phone = phone?.Trim(),
                Age = request.Age,
                Gender = gender,
                City = request.City,
                Fiqh = request.Fiqh,
                ReferredByUserId = await ResolveReferrer(request.ReferralCode),
                ReferralCode = CreateReferralCode(),
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            };

            db.Users.Add(user);
            await db.SaveChangesAsync();

            if (user.Role == "alim")
            {
                db.AlimProfiles.Add(new AlimProfile
                {
                    UserId = user.Id,
                    Bio = request.Bio,
                    ExperienceYears = request.ExperienceYears,
                    Area = request.Area,
                    Latitude = request.Latitude,
                    Longitude = request.Longitude,
                    RatingAvg = 0,
                    RatingCount = 0,
                    CreatedAt = DateTime.UtcNow
                });
                await db.SaveChangesAsync();
            }

            await SignInUserAsync(user);

            var response = new RegisterResponse
            {
                UserId = user.Id,
                User = MapUser(user)
            };

            return Ok(response);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Register failed for email {Email}", request.Email);
            return StatusCode(StatusCodes.Status500InternalServerError, new
            {
                error = environment.IsDevelopment()
                    ? $"Registration failed: {ex.GetBaseException().Message}"
                    : "Registration failed. Please try again."
            });
        }
    }

    // Email aur password verify karke login user ka profile return karta hai.
    [HttpPost("login")]
    public async Task<ActionResult<SessionUserDto>> Login(LoginRequest request)
    {
        try
        {
            var email = request.Email.Trim().ToLowerInvariant();
            var user = await db.Users.FirstOrDefaultAsync(x => x.Email.ToLower() == email);

            if (user is null || !user.IsActive)
            {
                return Unauthorized(new { error = "Invalid email or password." });
            }

            if (!PasswordHasherService.VerifyPassword(user, user.PasswordHash, request.Password))
            {
                return Unauthorized(new { error = "Invalid email or password." });
            }

            await SignInUserAsync(user);
            return Ok(MapUser(user));
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Login failed for email {Email}", request.Email);
            return StatusCode(StatusCodes.Status500InternalServerError, new
            {
                error = "Login failed. Please try again."
            });
        }
    }

    [Authorize]
    [HttpGet("session")]
    public async Task<ActionResult<SessionUserDto>> GetSession()
    {
        Response.Headers.CacheControl = "no-store";
        var idValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(idValue, out var userId))
            return Unauthorized(new { error = "Your session is invalid. Please sign in again." });

        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(x => x.Id == userId && x.IsActive);
        if (user is null)
        {
            await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return Unauthorized(new { error = "Your account is unavailable. Please sign in again." });
        }

        return Ok(MapUser(user));
    }

    [Authorize]
    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        return NoContent();
    }

    [HttpPost("password/forgot")]
    public async Task<IActionResult> ForgotPassword(ForgotPasswordRequest request)
    {
        var smtpHost = builderConfiguration["Email:SmtpHost"];
        var sender = builderConfiguration["Email:From"];
        if (string.IsNullOrWhiteSpace(smtpHost) || string.IsNullOrWhiteSpace(sender))
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { error = "Password recovery email is not configured yet. Set Email:SmtpHost and Email:From in API configuration." });

        var email = request.Email.Trim().ToLowerInvariant();
        if (!MailAddress.TryCreate(email, out _))
            return BadRequest(new { error = "Enter a valid email address." });
        var user = await db.Users.FirstOrDefaultAsync(x => x.Email.ToLower() == email && x.IsActive);
        if (user is null) return Ok(new { message = "If an active account matches that email, a password reset link has been sent." });

        var rawToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
        var tokenHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(rawToken))).ToLowerInvariant();
        var now = DateTime.UtcNow;
        var previousTokens = await db.PasswordResetTokens.Where(x => x.UserId == user.Id && x.UsedAtUtc == null).ToListAsync();
        db.PasswordResetTokens.RemoveRange(previousTokens);
        db.PasswordResetTokens.Add(new PasswordResetToken { UserId = user.Id, TokenHash = tokenHash, CreatedAtUtc = now, ExpiresAtUtc = now.AddMinutes(30) });
        await db.SaveChangesAsync();

        var baseUrl = builderConfiguration["Frontend:BaseUrl"]?.TrimEnd('/') ?? "http://localhost:3000";
        var resetUrl = $"{baseUrl}/reset-password?email={WebUtility.UrlEncode(email)}&token={rawToken}";
        try
        {
            using var message = new MailMessage(sender, email)
            {
                Subject = "Reset your Alim Online password",
                Body = $"A password reset was requested for your Alim Online account. This link expires in 30 minutes:\n\n{resetUrl}\n\nIf you did not request this, you can ignore this email.",
                IsBodyHtml = false
            };
            using var client = new SmtpClient(smtpHost, builderConfiguration.GetValue<int?>("Email:SmtpPort") ?? 587)
            {
                EnableSsl = builderConfiguration.GetValue<bool?>("Email:EnableSsl") ?? true,
                DeliveryMethod = SmtpDeliveryMethod.Network
            };
            var username = builderConfiguration["Email:Username"];
            var password = builderConfiguration["Email:Password"];
            if (!string.IsNullOrWhiteSpace(username)) client.Credentials = new NetworkCredential(username, password);
            await client.SendMailAsync(message);
            return Ok(new { message = "If an active account matches that email, a password reset link has been sent." });
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Could not send password reset email for user {UserId}", user.Id);
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { error = "Could not send the password reset email. Check the email provider settings and try again." });
        }
    }

    [HttpPost("password/reset")]
    public async Task<IActionResult> ResetPassword(ResetPasswordRequest request)
    {
        if (!MailAddress.TryCreate(request.Email.Trim(), out _)) return BadRequest(new { error = "Enter a valid email address." });
        if (!IsStrongPassword(request.NewPassword)) return BadRequest(new { error = "Password must be at least 12 characters and include uppercase, lowercase, a number, and a symbol." });
        if (request.Token.Length != 64 || !request.Token.All(Uri.IsHexDigit)) return BadRequest(new { error = "This reset link is invalid or expired. Request a new link." });

        var tokenHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(request.Token.ToLowerInvariant()))).ToLowerInvariant();
        var now = DateTime.UtcNow;
        var resetToken = await db.PasswordResetTokens.Include(x => x.User)
            .FirstOrDefaultAsync(x => x.TokenHash == tokenHash && x.UsedAtUtc == null && x.ExpiresAtUtc > now && x.User != null && x.User.Email.ToLower() == request.Email.Trim().ToLower());
        if (resetToken?.User is null || !resetToken.User.IsActive) return BadRequest(new { error = "This reset link is invalid or expired. Request a new link." });

        resetToken.User.PasswordHash = PasswordHasherService.HashPassword(resetToken.User, request.NewPassword);
        resetToken.User.UpdatedAt = now;
        resetToken.UsedAtUtc = now;
        var otherTokens = await db.PasswordResetTokens.Where(x => x.UserId == resetToken.UserId && x.Id != resetToken.Id && x.UsedAtUtc == null).ToListAsync();
        foreach (var token in otherTokens) token.UsedAtUtc = now;
        await db.SaveChangesAsync();
        return Ok(new { message = "Password updated. Sign in using your new password." });
    }

    private static SessionUserDto MapUser(User user) => new()
    {
        Id = user.Id,
        UserId = user.Id,
        Role = user.Role,
        FullName = user.FullName,
        Email = user.Email,
        PhoneNumber = user.Phone,
        Age = user.Age,
        Gender = user.Gender,
        City = user.City,
        Fiqh = user.Fiqh,
        ReferralCode = user.ReferralCode
    };

    private async Task SignInUserAsync(User user)
    {
        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Name, user.Email),
            new Claim(ClaimTypes.Role, user.Role)
        };
        var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
        var principal = new ClaimsPrincipal(identity);
        var properties = new AuthenticationProperties
        {
            IsPersistent = true,
            ExpiresUtc = DateTimeOffset.UtcNow.AddDays(14)
        };

        await HttpContext.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, principal, properties);
    }

    private async Task<int?> ResolveReferrer(string? code)
    {
        if (string.IsNullOrWhiteSpace(code)) return null;
        var normalized = code.Trim().ToUpperInvariant();
        var referrer = await db.Users.AsNoTracking().FirstOrDefaultAsync(x => x.ReferralCode == normalized && x.IsActive);
        return referrer?.Id;
    }

    private static string CreateReferralCode() => "ALIM" + Convert.ToHexString(RandomNumberGenerator.GetBytes(5));

    private static bool IsStrongPassword(string value)
        => value.Length >= 12 && value.Any(char.IsUpper) && value.Any(char.IsLower)
            && value.Any(char.IsDigit) && value.Any(character => !char.IsLetterOrDigit(character));

    private static bool IsValidPhone(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return true;
        var trimmed = value.Trim();
        var digits = trimmed.Count(char.IsDigit);
        return digits is >= 7 and <= 15 && trimmed.All(character => char.IsDigit(character) || "+ ()-".Contains(character));
    }
}
