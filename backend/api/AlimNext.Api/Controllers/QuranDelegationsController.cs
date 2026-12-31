using AlimNext.Api.Data;
using AlimNext.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimNext.Api.Controllers;

[ApiController]
[Route("api/quran/delegations")]
public class QuranDelegationsController(AlimNextDbContext db) : ControllerBase
{
    public record CreateRequest(int[] EnrollmentIds, int SubstituteAlimId, DateOnly StartsOn, DateOnly? EndsOn, bool IsPermanent, string Reason);
    public record DecisionRequest(string Decision);

    [HttpGet("alim-candidates")]
    public async Task<IActionResult> AlimCandidates([FromQuery] int teacherId, [FromQuery] string? search = null,
        [FromQuery] string? city = null, [FromQuery] string? fiqh = null, [FromQuery] int page = 1)
    {
        page = Math.Max(1, page);
        var query = db.Users.AsNoTracking().Where(x => x.Id != teacherId && x.Role == "alim" && x.IsActive &&
            db.AlimServices.Any(a => a.AlimUserId == x.Id && db.Services.Any(s => s.Id == a.ServiceId && s.IsActive && s.Name == "Quran Tutor")));
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(x => x.FullName.Contains(term) || (x.Phone != null && x.Phone.Contains(term)) ||
                (x.City != null && x.City.Contains(term)) || (x.AlimProfile != null && x.AlimProfile.Area != null && x.AlimProfile.Area.Contains(term)));
        }
        if (!string.IsNullOrWhiteSpace(city)) query = query.Where(x => x.City != null && x.City.Contains(city.Trim()));
        if (!string.IsNullOrWhiteSpace(fiqh) && !fiqh.Equals("Any", StringComparison.OrdinalIgnoreCase)) query = query.Where(x => x.Fiqh == fiqh);
        var total = await query.CountAsync();
        var candidates = await query.OrderBy(x => x.FullName).Skip((page - 1) * 30).Take(30)
            .Select(x => new { id = x.Id, name = x.FullName, phone = x.Phone, email = x.Email, city = x.City,
                area = x.AlimProfile == null ? null : x.AlimProfile.Area, fiqh = x.Fiqh,
                rating = x.AlimProfile == null ? 0m : x.AlimProfile.RatingAvg,
                reviews = x.AlimProfile == null ? 0 : x.AlimProfile.RatingCount,
                experienceYears = x.AlimProfile == null ? 0 : x.AlimProfile.ExperienceYears })
            .ToListAsync();
        return Ok(new { candidates, total, page, pageSize = 30, hasMore = page * 30 < total });
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromQuery] int teacherId, [FromBody] CreateRequest input)
    {
        if (input.EnrollmentIds.Length == 0 || input.SubstituteAlimId == teacherId)
            return BadRequest(new { error = "Select at least one student and a different substitute Alim." });
        if (string.IsNullOrWhiteSpace(input.Reason)) return BadRequest(new { error = "Please add a reason for delegation." });
        if (!input.IsPermanent && input.EndsOn is null) return BadRequest(new { error = "Choose an end date or select permanent delegation." });
        if (input.EndsOn < input.StartsOn) return BadRequest(new { error = "End date must be on or after the start date." });
        if (!await db.Users.AnyAsync(x => x.Id == teacherId && x.Role == "alim" && x.IsActive) ||
            !await db.Users.AnyAsync(x => x.Id == input.SubstituteAlimId && x.Role == "alim" && x.IsActive))
            return BadRequest(new { error = "Choose an active Quran teacher." });
        if (!await db.AlimServices.AnyAsync(x => x.AlimUserId == input.SubstituteAlimId && db.Services.Any(s => s.Id == x.ServiceId && s.Name == "Quran Tutor" && s.IsActive)))
            return BadRequest(new { error = "The selected Alim does not provide Quran tutoring." });

        var ids = input.EnrollmentIds.Distinct().ToArray();
        var enrollments = await db.QuranEnrollments.Where(x => ids.Contains(x.Id) && x.TeacherId == teacherId && x.IsActive && x.Status == "accepted").ToListAsync();
        if (enrollments.Count != ids.Length) return BadRequest(new { error = "One or more selected students are no longer assigned to you." });
        var busy = await db.QuranClassDelegations.AnyAsync(x => ids.Contains(x.EnrollmentId) && (x.Status == "pending_substitute" || x.Status == "pending_customer"));
        if (busy) return Conflict(new { error = "A selected student already has a delegation awaiting approval." });

        var now = DateTime.UtcNow;
        db.QuranClassDelegations.AddRange(enrollments.Select(e => new QuranClassDelegation
        {
            EnrollmentId = e.Id, OriginalAlimId = teacherId, SubstituteAlimId = input.SubstituteAlimId,
            StartsOn = input.StartsOn, EndsOn = input.IsPermanent ? null : input.EndsOn, IsPermanent = input.IsPermanent,
            Reason = input.Reason.Trim(), Status = "pending_substitute", CreatedAt = now, UpdatedAt = now
        }));
        await db.SaveChangesAsync();
        return Ok(new { success = true, count = enrollments.Count });
    }

    [HttpGet("incoming")]
    public async Task<IActionResult> Incoming([FromQuery] int alimId)
    {
        var rows = await db.QuranClassDelegations.AsNoTracking().Where(x => x.SubstituteAlimId == alimId && x.Status == "pending_substitute")
            .Select(x => new { x.Id, x.EnrollmentId, x.StartsOn, x.EndsOn, x.IsPermanent, x.Reason,
                student = new { id = x.Enrollment!.StudentId, fullName = x.Enrollment.Student!.FullName, email = x.Enrollment.Student.Email,
                    phone = x.Enrollment.Student.Phone, city = x.Enrollment.Student.City, age = x.Enrollment.Student.Age,
                    avatarUrl = x.Enrollment.Student.AvatarUrl, fiqh = x.Enrollment.Student.Fiqh,
                    location = x.Enrollment.Location, enrollmentAge = x.Enrollment.StudentAge, notes = x.Enrollment.Notes,
                    ratingAverage = db.Reviews.Where(r => r.RevieweeId == x.Enrollment.StudentId).Select(r => (double?)r.Rating).Average() ?? 0,
                    ratingCount = db.Reviews.Count(r => r.RevieweeId == x.Enrollment.StudentId) },
                originalAlim = new { id = x.OriginalAlimId, fullName = x.Enrollment!.Teacher!.FullName, email = x.Enrollment.Teacher.Email,
                    phone = x.Enrollment.Teacher.Phone, city = x.Enrollment.Teacher.City, fiqh = x.Enrollment.Teacher.Fiqh,
                    bio = x.Enrollment.Teacher.AlimProfile!.Bio, qualification = x.Enrollment.Teacher.AlimProfile.Qualification,
                    experienceYears = x.Enrollment.Teacher.AlimProfile.ExperienceYears, ratingAvg = x.Enrollment.Teacher.AlimProfile.RatingAvg,
                    ratingCount = x.Enrollment.Teacher.AlimProfile.RatingCount } })
            .OrderByDescending(x => x.Id).ToListAsync();
        var enrollmentIds = rows.Select(x => x.EnrollmentId).ToList();
        var schedules = await db.QuranEnrollmentScheduleDays.AsNoTracking().Where(x => enrollmentIds.Contains(x.EnrollmentId))
            .Select(x => new { x.EnrollmentId, x.DayOfWeek, scheduleTime = x.ScheduleTime.HasValue ? x.ScheduleTime.Value.ToString("HH:mm") : null }).ToListAsync();
        var studentIds = rows.Select(x => x.student.id).Distinct().ToList();
        var reviews = await db.Reviews.AsNoTracking().Where(r => studentIds.Contains(r.RevieweeId))
            .OrderByDescending(r => r.CreatedAt).Select(r => new { r.RevieweeId, r.Rating, r.Comment, r.CreatedAt,
                reviewerName = r.Reviewer == null ? "Customer" : r.Reviewer.FullName }).ToListAsync();
        return Ok(rows.Select(x => new { x.Id, x.EnrollmentId, x.StartsOn, x.EndsOn, x.IsPermanent, x.Reason,
            student = new { x.student.id, x.student.fullName, x.student.email, x.student.phone, x.student.city, x.student.age,
                x.student.avatarUrl, x.student.fiqh, x.student.location, x.student.enrollmentAge, x.student.notes,
                x.student.ratingAverage, x.student.ratingCount,
                scheduleDays = schedules.Where(s => s.EnrollmentId == x.EnrollmentId).Select(s => new { dayOfWeek = s.DayOfWeek, s.scheduleTime }),
                reviews = reviews.Where(r => r.RevieweeId == x.student.id).Select(r => new { r.Rating, r.Comment, r.CreatedAt, r.reviewerName }) },
            x.originalAlim }));
    }

    [HttpGet("customer")]
    public async Task<IActionResult> Customer([FromQuery] int studentId)
    {
        var rows = await db.QuranClassDelegations.AsNoTracking().Where(x => x.Enrollment!.StudentId == studentId && x.Status == "pending_customer")
            .Select(x => new { x.Id, x.StartsOn, x.EndsOn, x.IsPermanent, x.Reason,
                originalAlimId = x.OriginalAlimId,
                originalAlim = new { id = x.OriginalAlimId, fullName = x.Enrollment!.Teacher!.FullName, phone = x.Enrollment.Teacher.Phone, email = x.Enrollment.Teacher.Email, city = x.Enrollment.Teacher.City, fiqh = x.Enrollment.Teacher.Fiqh, bio = x.Enrollment.Teacher.AlimProfile!.Bio, qualification = x.Enrollment.Teacher.AlimProfile.Qualification, experienceYears = x.Enrollment.Teacher.AlimProfile.ExperienceYears, ratingAvg = x.Enrollment.Teacher.AlimProfile.RatingAvg, ratingCount = x.Enrollment.Teacher.AlimProfile.RatingCount },
                substituteAlimId = x.SubstituteAlimId,
                substituteAlim = new { id = x.SubstituteAlimId, fullName = db.Users.Where(u => u.Id == x.SubstituteAlimId).Select(u => u.FullName).FirstOrDefault(), phone = db.Users.Where(u => u.Id == x.SubstituteAlimId).Select(u => u.Phone).FirstOrDefault(), email = db.Users.Where(u => u.Id == x.SubstituteAlimId).Select(u => u.Email).FirstOrDefault(), city = db.Users.Where(u => u.Id == x.SubstituteAlimId).Select(u => u.City).FirstOrDefault(), fiqh = db.Users.Where(u => u.Id == x.SubstituteAlimId).Select(u => u.Fiqh).FirstOrDefault(), bio = db.AlimProfiles.Where(p => p.UserId == x.SubstituteAlimId).Select(p => p.Bio).FirstOrDefault(), qualification = db.AlimProfiles.Where(p => p.UserId == x.SubstituteAlimId).Select(p => p.Qualification).FirstOrDefault(), experienceYears = db.AlimProfiles.Where(p => p.UserId == x.SubstituteAlimId).Select(p => p.ExperienceYears).FirstOrDefault(), ratingAvg = db.AlimProfiles.Where(p => p.UserId == x.SubstituteAlimId).Select(p => p.RatingAvg).FirstOrDefault(), ratingCount = db.AlimProfiles.Where(p => p.UserId == x.SubstituteAlimId).Select(p => p.RatingCount).FirstOrDefault() } })
            .ToListAsync();
        var result = rows.Select(x => new { x.Id, x.StartsOn, x.EndsOn, x.IsPermanent, x.Reason, x.originalAlim, x.substituteAlimId,
            substituteAlim = new { x.substituteAlim.id, x.substituteAlim.fullName, x.substituteAlim.phone, x.substituteAlim.email, x.substituteAlim.city, x.substituteAlim.fiqh, x.substituteAlim.bio, x.substituteAlim.qualification, x.substituteAlim.experienceYears, x.substituteAlim.ratingAvg, x.substituteAlim.ratingCount,
                reviews = db.Reviews.Where(r => r.RevieweeId == x.substituteAlimId).Select(r => new { r.Rating, r.Comment, r.CreatedAt, reviewerName = r.Reviewer!.FullName }).ToList() } });
        return Ok(result);
    }

    [HttpPatch("{id:int}/substitute")]
    public async Task<IActionResult> SubstituteDecision(int id, [FromQuery] int alimId, [FromBody] DecisionRequest input)
    {
        var record = await db.QuranClassDelegations.FirstOrDefaultAsync(x => x.Id == id && x.SubstituteAlimId == alimId);
        if (record is null) return NotFound(new { error = "Delegation not found." });
        if (record.Status != "pending_substitute") return Conflict(new { error = "This delegation has already been answered." });
        if (input.Decision is not ("approve" or "reject")) return BadRequest(new { error = "Choose approve or reject." });
        record.Status = input.Decision == "approve" ? "pending_customer" : "rejected";
        record.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { record.Id, record.Status });
    }

    [HttpPatch("{id:int}/customer")]
    public async Task<IActionResult> CustomerDecision(int id, [FromQuery] int studentId, [FromBody] DecisionRequest input)
    {
        var record = await db.QuranClassDelegations.Include(x => x.Enrollment).FirstOrDefaultAsync(x => x.Id == id && x.Enrollment!.StudentId == studentId);
        if (record is null) return NotFound(new { error = "Delegation not found." });
        if (record.Status != "pending_customer") return Conflict(new { error = "This delegation has already been answered." });
        if (input.Decision is not ("approve" or "reject")) return BadRequest(new { error = "Choose approve or keep current teacher." });
        record.Status = input.Decision == "approve" ? "approved" : "rejected";
        record.UpdatedAt = DateTime.UtcNow;
        if (input.Decision == "approve" && record.IsPermanent) record.Enrollment!.TeacherId = record.SubstituteAlimId;
        await db.SaveChangesAsync();
        return Ok(new { record.Id, record.Status });
    }
}
