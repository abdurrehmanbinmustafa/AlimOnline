// Ye controller user profile ko read aur update karta hai.
using AlimNext.Api.Data;
using AlimNext.Api.Dtos;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Net.Mail;
using AlimNext.Api.Services;

namespace AlimNext.Api.Controllers;

[ApiController]
[Route("api/users")]
public class UsersController(AlimNextDbContext db) : ControllerBase
{
    [HttpPut("{id:int}/notification-preferences")]
    public async Task<IActionResult> UpdateNotificationPreferences(int id, NotificationPreferencesUpdateRequest request)
    {
        var user = await db.Users.FindAsync(id);
        if (user is null || !user.IsActive) return NotFound(new { error = "User not found." });
        user.NotifyServiceUpdates = request.NotifyServiceUpdates;
        user.NotifyDelegations = request.NotifyDelegations;
        user.NotifyQuranUpdates = request.NotifyQuranUpdates;
        user.NotifyReviews = request.NotifyReviews;
        user.NotifyReminders = request.NotifyReminders;
        user.Reminder24HoursBefore = request.Reminder24HoursBefore;
        user.Reminder1HourBefore = request.Reminder1HourBefore;
        user.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpGet("{id:int}/export")]
    public async Task<IActionResult> ExportData(int id)
    {
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id);
        if (user is null) return NotFound(new { error = "User not found." });
        var requests = await db.ServiceRequests.AsNoTracking().Where(x => x.CustomerId == id || x.AlimId == id)
            .Include(x => x.Service).Include(x => x.Customer).Include(x => x.Alim).OrderByDescending(x => x.CreatedAt)
            .Select(x => new { x.Id, x.Status, service = x.Service == null ? null : x.Service.Name, customerName = x.Customer == null ? null : x.Customer.FullName, alimName = x.Alim == null ? null : x.Alim.FullName, x.RequestDate, x.RequestTime, x.Location, x.Notes, x.IsRecurring, x.RecurrenceType, x.StartDate, x.EndDate, x.CreatedAt })
            .ToListAsync();
        var requestIds = requests.Select(x => x.Id).ToList();
        var appointments = await db.Appointments.AsNoTracking().Where(x => requestIds.Contains(x.ServiceRequestId))
            .OrderByDescending(x => x.ScheduledAt).Select(x => new { x.Id, x.ServiceRequestId, x.ScheduledAt, x.DurationMinutes, x.Status, x.CreatedAt }).ToListAsync();
        var reviews = await db.Reviews.AsNoTracking().Where(x => x.ReviewerId == id || x.RevieweeId == id)
            .OrderByDescending(x => x.CreatedAt).Select(x => new { x.Id, x.AppointmentId, x.ReviewerId, x.RevieweeId, x.Rating, x.Comment, x.CreatedAt }).ToListAsync();
        var enrollments = await db.QuranEnrollments.AsNoTracking().Where(x => x.StudentId == id || x.TeacherId == id)
            .Select(x => new { x.Id, x.StudentId, x.TeacherId, x.Status, x.ScheduleDay, x.ScheduleTime, x.CreatedAt }).ToListAsync();
        var lessons = await db.QuranLessons.AsNoTracking().Where(x => x.StudentId == id || x.TeacherId == id)
            .OrderByDescending(x => x.LessonDate).Select(x => new { x.Id, x.EnrollmentId, x.LessonTitle, x.LessonType, x.LessonReference, x.LessonDate, x.Status, x.Notes }).ToListAsync();

        return Ok(new
        {
            exportedAtUtc = DateTime.UtcNow,
            profile = new { user.Id, user.Role, user.FullName, user.Email, user.Phone, user.Age, user.Gender, user.City, user.Fiqh, user.CreatedAt, user.UpdatedAt },
            serviceRequests = requests,
            appointments,
            reviews,
            quranEnrollments = enrollments,
            quranLessons = lessons,
            quranAttendance = await db.QuranAttendance.AsNoTracking().Where(x => x.StudentId == id || x.TeacherId == id)
                .OrderByDescending(x => x.AttendanceDate).Select(x => new { x.EnrollmentId, x.AttendanceDate, x.Status, x.Notes }).ToListAsync()
        });
    }

    // User ID se basic profile return karta hai.
    [HttpGet("{id:int}")]
    public async Task<ActionResult> GetById(int id)
    {
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id);
        if (user is null || !user.IsActive)
        {
            return NotFound(new { error = "User not found." });
        }

        var userReviews = db.Reviews.AsNoTracking().Where(x => x.RevieweeId == id);
        var ratingCount = await userReviews.CountAsync();
        var ratingAverage = ratingCount == 0 ? 0 : await userReviews.AverageAsync(x => (double)x.Rating);
        var trustedReviewer = await db.Reviews.AsNoTracking()
            .Where(review => review.ReviewerId == id && review.Rating >= 4 && review.AppointmentId.HasValue &&
                db.Appointments.Any(appointment => appointment.Id == review.AppointmentId && appointment.Status == "completed" &&
                    appointment.ServiceRequest != null && appointment.ServiceRequest.Status == "completed"))
            .Select(review => review.AppointmentId)
            .Distinct()
            .CountAsync() >= 5;

        return Ok(new
        {
            id = user.Id,
            userId = user.Id,
            fullName = user.FullName,
            email = user.Email,
            role = user.Role,
            phoneNumber = user.Phone,
            avatarUrl = user.AvatarUrl,
            age = user.Age,
            gender = user.Gender,
            title = user.Role == "alim" ? (user.Gender == "Female" ? "Aalima" : "Alim") : null,
            city = user.City,
            fiqh = user.Fiqh,
            showPhoneToCustomers = user.ShowPhoneToCustomers,
            showEmailToCustomers = user.ShowEmailToCustomers,
            showExactLocationToCustomers = user.ShowExactLocationToCustomers,
            notifyServiceUpdates = user.NotifyServiceUpdates,
            notifyDelegations = user.NotifyDelegations,
            notifyQuranUpdates = user.NotifyQuranUpdates,
            notifyReviews = user.NotifyReviews,
            notifyReminders = user.NotifyReminders,
            reminder24HoursBefore = user.Reminder24HoursBefore,
            reminder1HourBefore = user.Reminder1HourBefore,
            ratingAverage,
            ratingCount,
            trustedReviewer
        });
    }

    // User ka naam, phone, age aur city update karta hai.
    [HttpPut("{id:int}")]
    public async Task<ActionResult> Update(int id, ProfileUpdateRequest request)
    {
        if (request.FullName is not null && request.FullName.Trim().Length is < 2 or > 200)
            return BadRequest(new { error = "Enter a name between 2 and 200 characters." });
        if (request.Email is not null && !MailAddress.TryCreate(request.Email.Trim(), out _))
            return BadRequest(new { error = "Enter a valid email address." });
        var requestedPhone = request.PhoneNumber ?? request.Phone;
        if (!IsValidPhone(requestedPhone))
            return BadRequest(new { error = "Enter a valid phone number with 7 to 15 digits." });
        if (!GenderNormalizer.TryNormalize(request.Gender, out var gender))
            return BadRequest(new { error = "Select Male or Female for gender." });
        if (request.AvatarUrl?.Length > 3_000_000)
        {
            return BadRequest(new { error = "Profile photo must be 2 MB or smaller." });
        }

        var user = await db.Users.FindAsync(id);
        if (user is null || !user.IsActive)
        {
            return NotFound(new { error = "User not found." });
        }

        var nextEmail = request.Email?.Trim().ToLowerInvariant();
        if (nextEmail is not null && await db.Users.AnyAsync(x => x.Id != id && x.Email.ToLower() == nextEmail))
            return Conflict(new { error = "This email is already used by another account." });

        user.FullName = request.FullName ?? user.FullName;
        user.Email = nextEmail ?? user.Email;
        user.Phone = requestedPhone?.Trim() ?? user.Phone;
        if (request.AvatarUrl is not null)
        {
            user.AvatarUrl = string.IsNullOrWhiteSpace(request.AvatarUrl) ? null : request.AvatarUrl;
        }
        user.Age = request.Age ?? user.Age;
        if (gender is not null) user.Gender = gender;
        user.City = request.City ?? user.City;
        user.Fiqh = request.Fiqh ?? user.Fiqh;
        if (request.ShowPhoneToCustomers.HasValue) user.ShowPhoneToCustomers = request.ShowPhoneToCustomers.Value;
        if (request.ShowEmailToCustomers.HasValue) user.ShowEmailToCustomers = request.ShowEmailToCustomers.Value;
        if (request.ShowExactLocationToCustomers.HasValue) user.ShowExactLocationToCustomers = request.ShowExactLocationToCustomers.Value;
        if (request.NotifyServiceUpdates.HasValue) user.NotifyServiceUpdates = request.NotifyServiceUpdates.Value;
        if (request.NotifyDelegations.HasValue) user.NotifyDelegations = request.NotifyDelegations.Value;
        if (request.NotifyQuranUpdates.HasValue) user.NotifyQuranUpdates = request.NotifyQuranUpdates.Value;
        if (request.NotifyReviews.HasValue) user.NotifyReviews = request.NotifyReviews.Value;
        if (request.NotifyReminders.HasValue) user.NotifyReminders = request.NotifyReminders.Value;
        user.UpdatedAt = DateTime.UtcNow;

        await db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteAccount(int id, DeleteAccountRequest request)
    {
        var user = await db.Users.Include(x => x.AlimProfile).FirstOrDefaultAsync(x => x.Id == id && x.IsActive);
        if (user is null) return NotFound(new { error = "Account not found." });
        if (string.IsNullOrWhiteSpace(request.Password) || !PasswordHasherService.VerifyPassword(user, user.PasswordHash, request.Password))
            return Unauthorized(new { error = "Password did not match. Account was not changed." });

        user.IsActive = false;
        user.FullName = "Deleted account";
        user.Email = $"deleted-{user.Id}-{Guid.NewGuid():N}@deleted.invalid";
        user.Phone = null; user.AvatarUrl = null; user.Age = null; user.Gender = null; user.City = null; user.Fiqh = null; user.UpdatedAt = DateTime.UtcNow;
        if (user.AlimProfile is { } profile)
        {
            profile.Bio = null; profile.Qualification = null; profile.Area = null; profile.Latitude = null; profile.Longitude = null; profile.UpdatedAt = DateTime.UtcNow;
        }
        await db.SaveChangesAsync();
        return Ok(new { message = "Account deactivated and personal profile details removed." });
    }

    private static bool IsValidPhone(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return true;
        var trimmed = value.Trim();
        var digits = trimmed.Count(char.IsDigit);
        return digits is >= 7 and <= 15 && trimmed.All(character => char.IsDigit(character) || "+ ()-".Contains(character));
    }
}
