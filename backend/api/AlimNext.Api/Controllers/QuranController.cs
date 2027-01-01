// Ye controller Quran teachers, enrollment, lessons, attendance aur progress handle karta hai.
using AlimNext.Api.Data;
using AlimNext.Api.Dtos;
using AlimNext.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimNext.Api.Controllers;

[ApiController]
[Route("api/quran")]
public class QuranController(AlimNextDbContext db) : ControllerBase
{
    // Course types jo parent checkbox se select karta hai.
    private static readonly string[] AllowedCourseTypes = ["Qirat", "Memorization", "Recitation"];

    // Request ke course types validate + canonical order mein CSV.
    // Ghalat value ho to error; khaali ho to null (purani enrollment
    // bina types ke bhi chalti hai, frontend kam az kam ek lazmi rakhta hai).
    private static (string? Csv, string? Error) NormalizeCourseTypes(List<string>? requested)
    {
        if (requested is null || requested.Count == 0) return (null, null);
        var picked = new HashSet<string>();
        foreach (var item in requested)
        {
            var match = AllowedCourseTypes.FirstOrDefault(
                x => string.Equals(x, item?.Trim(), StringComparison.OrdinalIgnoreCase)
                     || (x == "Memorization" && string.Equals("Hifz", item?.Trim(), StringComparison.OrdinalIgnoreCase)));
            if (match is null)
                return (null, "Course type must be Qirat, Memorization (Hifz) or Recitation.");
            picked.Add(match);
        }
        return (string.Join(",", AllowedCourseTypes.Where(picked.Contains)), null);
    }

    // Custom course text: parent type karta hai (maslan Qaida).
    // Trim, control characters saaf, max 100; khaali ho to null.
    private static (string? Custom, string? Error) NormalizeCustomCourse(string? requested)
    {
        if (string.IsNullOrWhiteSpace(requested)) return (null, null);
        var cleaned = new string(requested.Where(c => !char.IsControl(c)).ToArray()).Trim();
        if (cleaned.Length == 0) return (null, null);
        if (cleaned.Length > 100)
            return (null, "Custom course must be 100 characters or fewer.");
        return (cleaned, null);
    }

    // Per-lesson description note: what was taught in this lesson
    // (Dua, Qirat, extra...). Trim, strip control characters except
    // line breaks, max 500; empty becomes null.
    private static (string? Note, string? Error) NormalizeLessonNote(string? requested)
    {
        if (string.IsNullOrWhiteSpace(requested)) return (null, null);
        var cleaned = new string(requested
            .Where(c => !char.IsControl(c) || c == '\n')
            .ToArray()).Trim();
        if (cleaned.Length == 0) return (null, null);
        if (cleaned.Length > 500)
            return (null, "Lesson description must be 500 characters or fewer.");
        return (cleaned, null);
    }

    private static List<string> CourseTypeList(string? csv) =>
        string.IsNullOrWhiteSpace(csv)
            ? []
            : csv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();

    // Sirf verified local dataset ke Surah names aur ayah counts return karta hai.
    [HttpGet("catalog")]
    public async Task<IActionResult> GetVerifiedCatalog()
    {
        var surahs = await db.QuranSurahs.AsNoTracking()
            .Where(x => x.Source!.IsVerified)
            .OrderBy(x => x.Number)
            .Select(x => new { sourceId = x.SourceId, number = x.Number, arabicName = x.ArabicName, transliteration = x.Transliteration, englishName = x.EnglishName, ayahCount = x.AyahCount })
            .ToListAsync();
        var rukus = await db.QuranRukus.AsNoTracking()
            .Where(x => x.Source!.IsVerified)
            .OrderBy(x => x.Number)
            .Select(x => new { x.SourceId, x.Number, x.SurahNumber, x.StartAyah, x.EndAyah })
            .ToListAsync();
        var juzs = await db.QuranJuzs.AsNoTracking()
            .Where(x => x.Source!.IsVerified)
            .OrderBy(x => x.Number)
            .Select(x => new { x.SourceId, x.Number, x.SurahNumber, x.StartAyah })
            .ToListAsync();
        return Ok(surahs.Select(surah => new
        {
            surah.number,
            surah.arabicName,
            surah.transliteration,
            surah.englishName,
            surah.ayahCount,
            rukus = rukus.Where(ruku => ruku.SourceId == surah.sourceId && ruku.SurahNumber == surah.number)
                .Select(ruku => new { number = ruku.Number, startAyah = ruku.StartAyah, endAyah = ruku.EndAyah }),
            juzs = juzs.Where(juz => juz.SourceId == surah.sourceId && juz.SurahNumber == surah.number)
                .Select(juz => new { number = juz.Number, startAyah = juz.StartAyah })
        }));
    }

    // Selected range ka exact Arabic aur Urdu text local SQL Server se read karta hai.
    [HttpGet("content")]
    public async Task<IActionResult> GetVerifiedContent([FromQuery] byte surahNumber, [FromQuery] short ayahStart, [FromQuery] short ayahEnd)
    {
        if (surahNumber is < 1 or > 114 || ayahStart < 1 || ayahEnd < ayahStart) return BadRequest(new { error = "Invalid Surah or ayah range." });
        var surah = await db.QuranSurahs.AsNoTracking().Where(x => x.Number == surahNumber && x.Source!.IsVerified).Select(x => new { x.Number, x.ArabicName, x.Transliteration, x.EnglishName, x.AyahCount, source = new { x.Source!.SourceName, x.Source.Version, x.Source.LicenseName, x.Source.LicenseUrl, x.Source.CopyrightNotice } }).FirstOrDefaultAsync();
        if (surah is null) return NotFound(new { error = "Verified Quran dataset is not imported yet." });
        if (ayahEnd > surah.AyahCount) return BadRequest(new { error = "Ayah range exceeds this Surah." });
        var ayahs = await db.QuranAyahs.AsNoTracking().Where(x => x.SurahNumber == surahNumber && x.AyahNumber >= ayahStart && x.AyahNumber <= ayahEnd).OrderBy(x => x.AyahNumber).Select(x => new { number = x.AyahNumber, arabicText = x.ArabicText, urduTranslation = x.UrduTranslation }).ToListAsync();
        if (ayahs.Count != ayahEnd - ayahStart + 1) return NotFound(new { error = "Verified ayah content is incomplete for this range." });
        return Ok(new { surah, ayahs });
    }

    // Coordinates ke basis par Quran teachers ko distance ke saath search karta hai.
    [HttpGet("teachers")]
    public async Task<IActionResult> GetTeachers([FromQuery] double? latitude, [FromQuery] double? longitude, [FromQuery] List<byte>? days, [FromQuery] string? time, [FromQuery] bool otherTimes = false, [FromQuery] string? fiqh = null, [FromQuery] int? customerId = null)
    {
        var teachers = await db.Users.AsNoTracking()
            .Where(x => x.Role == "alim" && x.IsActive && (x.AlimProfile == null || x.AlimProfile.IsAvailable) && (string.IsNullOrWhiteSpace(fiqh) || fiqh == "Any" || x.Fiqh == fiqh || (fiqh == "Hanafi" && string.IsNullOrWhiteSpace(x.Fiqh))) && db.AlimServices.Any(a => a.AlimUserId == x.Id && db.Services.Any(s => s.Id == a.ServiceId && s.IsActive && s.Name == "Quran Tutor")))
            .Select(x => new
            {
                id = x.Id,
                fullName = x.FullName,
                email = x.Email,
                phone = x.Phone,
                // Existing Alim accounts may predate the Fiqh field; use the same default as Alim cards.
                fiqh = NormalizeFiqh(x.Fiqh),
                avatarUrl = x.AvatarUrl,
                city = x.City,
                area = x.AlimProfile!.Area,
                bio = x.AlimProfile.Bio,
                education = x.AlimProfile.Qualification,
                experienceYears = x.AlimProfile.ExperienceYears,
                latitude = x.AlimProfile.Latitude,
                longitude = x.AlimProfile.Longitude,
                // Purane profile records mein range null ho sakti hai; default radius 25 km hai.
                searchRadiusKm = (decimal?)x.AlimProfile.SearchRadiusKm ?? 25m
                ,travelFeePerKm = x.AlimProfile.TravelFeePerKm
                ,isAvailable = x.AlimProfile == null || x.AlimProfile.IsAvailable
                ,weekendOff = x.AlimProfile != null && x.AlimProfile.WeekendOff
                ,availability = db.AlimAvailability.Where(a => a.AlimUserId == x.Id && !a.IsBooked).Select(a => new { a.Weekday, a.StartTime, a.EndTime }).ToList()
            })
            .ToListAsync();
        var teacherIds = teachers.Select(teacher => teacher.id).ToList();
        if (customerId.HasValue)
        {
            var blockedIds = await db.UserBlocks.AsNoTracking().Where(x => x.BlockerUserId == customerId.Value).Select(x => x.BlockedUserId).ToListAsync();
            teachers = teachers.Where(x => !blockedIds.Contains(x.id)).ToList();
            teacherIds = teachers.Select(teacher => teacher.id).ToList();
        }
        var teacherProfiles = await db.AlimProfiles.AsNoTracking()
            .Where(profile => teacherIds.Contains(profile.UserId))
            .ToListAsync();
        var prayerTimesByTeacher = teacherProfiles.ToDictionary(profile => profile.UserId, GetQuranPrayerTimes);
        var classSchedules = await db.QuranEnrollmentScheduleDays.AsNoTracking()
            .Where(x => x.Enrollment!.IsActive && x.Enrollment.Status == "accepted")
            .Select(x => new { teacherId = x.Enrollment!.TeacherId, x.DayOfWeek, x.ScheduleTime })
            .ToListAsync();
        var now = PakistanNow();
        var bookingRows = await db.Appointments.AsNoTracking()
            .Where(x => (x.Status == "scheduled" || x.Status == "in_progress") && x.ServiceRequest!.AlimId != null && x.ScheduledAt < now.AddDays(30))
            .Select(x => new { alimId = x.ServiceRequest!.AlimId!.Value, x.ScheduledAt, duration = x.DurationMinutes ?? x.ServiceRequest.Service!.DurationMinutes ?? 60 })
            .ToListAsync();
        var busyIntervals = bookingRows.Select(x => (x.alimId, x.ScheduledAt, x.ScheduledAt.AddMinutes(x.duration))).Where(x => x.Item3 > now).ToList();
        var oneTimeBlockRows = await db.AlimAvailability.AsNoTracking()
            .Where(x => teachers.Select(teacher => teacher.id).Contains(x.AlimUserId) && !x.IsRecurring && x.IsBooked && x.StartDateTime.HasValue && x.EndDateTime.HasValue && x.EndDateTime > now && x.StartDateTime < now.AddDays(31))
            .Select(x => new { alimId = x.AlimUserId, start = x.StartDateTime!.Value, end = x.EndDateTime!.Value })
            .ToListAsync();
        var oneTimeBlocks = oneTimeBlockRows.Select(x => (AlimId: x.alimId, Start: x.start, End: x.end)).ToList();
        var pendingRows = await db.ServiceRequests.AsNoTracking()
            .Where(x => x.Status == "pending" && x.AlimId.HasValue && x.RequestDate.HasValue && x.RequestTime.HasValue && !db.Appointments.Any(a => a.ServiceRequestId == x.Id))
            .Select(x => new { alimId = x.AlimId!.Value, requestDate = x.RequestDate!.Value, requestTime = x.RequestTime!.Value, duration = x.Service!.DurationMinutes ?? 60 })
            .ToListAsync();
        busyIntervals.AddRange(pendingRows.Select(x =>
        {
            var start = x.requestDate.ToDateTime(x.requestTime);
            return (x.alimId, start, start.AddMinutes(x.duration));
        }).Where(x => x.Item2 < now.AddDays(30) && x.Item3 > now));
        TimeOnly? requestedTime = TimeOnly.TryParse(time, out var parsedTime) ? parsedTime : null;
        var result = teachers.Select(teacher => new
        {
            teacher.id, teacher.fullName, teacher.email, teacher.phone, teacher.fiqh, teacher.avatarUrl, teacher.city, teacher.area, teacher.bio, teacher.education, teacher.experienceYears,
            teacher.latitude, teacher.longitude, teacher.searchRadiusKm, teacher.travelFeePerKm,
            teacher.isAvailable, teacher.weekendOff,
            prayerTimes = prayerTimesByTeacher.GetValueOrDefault(teacher.id) ?? [],
            availability = teacher.availability.Where(slot =>
                !(teacher.weekendOff && slot.Weekday is 0 or 6) &&
                !classSchedules.Any(classSlot => classSlot.teacherId == teacher.id && classSlot.DayOfWeek == slot.Weekday && classSlot.ScheduleTime.HasValue && slot.StartTime.HasValue && slot.EndTime.HasValue && slot.StartTime.Value < classSlot.ScheduleTime.Value.AddHours(1) && slot.EndTime.Value > classSlot.ScheduleTime.Value) &&
                !busyIntervals.Any(block => block.alimId == teacher.id && (int)block.ScheduledAt.DayOfWeek == slot.Weekday && slot.StartTime.HasValue && slot.EndTime.HasValue && slot.StartTime.Value < TimeOnly.FromDateTime(block.Item3) && slot.EndTime.Value > TimeOnly.FromDateTime(block.ScheduledAt)) &&
                !(slot.Weekday.HasValue && slot.StartTime.HasValue && slot.EndTime.HasValue && HasUpcomingOneTimeBlock(teacher.id, slot.Weekday.Value, slot.StartTime.Value, slot.EndTime.Value, now, oneTimeBlocks))).ToList(),
            distanceKm = latitude.HasValue && longitude.HasValue && teacher.latitude.HasValue && teacher.longitude.HasValue
                ? CalculateDistanceKm(latitude.Value, longitude.Value, (double)teacher.latitude.Value, (double)teacher.longitude.Value)
                : (double?)null
        }).Where(x => otherTimes
            ? x.availability.Any(a => a.Weekday.HasValue && (
                (days is not null && days.Count > 0 && !days.Contains(a.Weekday.Value)) ||
                !requestedTime.HasValue || !a.StartTime.HasValue || !a.EndTime.HasValue ||
                a.StartTime.Value > requestedTime.Value || a.EndTime.Value < requestedTime.Value))
            : days is null || days.Count == 0 || x.availability.Any(a => a.Weekday.HasValue && days.Contains(a.Weekday.Value) && (!requestedTime.HasValue || (a.StartTime.HasValue && a.EndTime.HasValue && a.StartTime.Value <= requestedTime.Value && a.EndTime.Value >= requestedTime.Value))))
        .OrderBy(x => x.distanceKm ?? double.MaxValue).ToList();
        return Ok(result);
    }

    // Selected Quran teacher ka public profile return karta hai.
    [HttpGet("teachers/{id:int}")]
    public async Task<IActionResult> GetTeacher(int id)
    {
        var teacher = await db.Users.AsNoTracking()
            .Where(x => x.Id == id && x.Role == "alim" && x.IsActive && db.AlimServices.Any(a => a.AlimUserId == x.Id && db.Services.Any(s => s.Id == a.ServiceId && s.IsActive && s.Name == "Quran Tutor")))
            .Select(x => new { id = x.Id, fullName = x.FullName, email = x.Email, phone = x.Phone, avatarUrl = x.AvatarUrl, city = x.City, area = x.AlimProfile!.Area, bio = x.AlimProfile.Bio, education = x.AlimProfile.Qualification, experienceYears = x.AlimProfile.ExperienceYears, latitude = x.AlimProfile.Latitude, longitude = x.AlimProfile.Longitude })
            .FirstOrDefaultAsync();
        return teacher is null ? NotFound(new { error = "Quran teacher not found." }) : Ok(teacher);
    }

    // Parent ke saare bache (ek parent, kai bache).
    [HttpGet("children")]
    public async Task<IActionResult> GetChildren([FromQuery] int parentId)
    {
        if (!await db.Users.AnyAsync(x => x.Id == parentId && x.Role == "customer" && x.IsActive))
            return StatusCode(403, new { error = "Only parents can view their children." });
        var children = await db.QuranChildren.AsNoTracking()
            .Where(x => x.ParentId == parentId)
            .OrderBy(x => x.CreatedAt).ThenBy(x => x.Id)
            .Select(x => new { id = x.Id, parentId = x.ParentId, name = x.Name, age = x.Age, gender = x.Gender, isActive = x.IsActive, createdAt = x.CreatedAt })
            .ToListAsync();
        var childIds = children.Select(x => x.id).ToList();
        var enrollments = await db.QuranEnrollments.AsNoTracking()
            .Where(x => x.ChildId.HasValue && childIds.Contains(x.ChildId.Value) && (x.IsActive || x.Status == "pending" || x.Status == "accepted"))
            .Select(x => new { x.Id, childId = x.ChildId!.Value, x.TeacherId, teacherName = x.Teacher!.FullName, x.Status, courseTypes = x.CourseTypes, customCourse = x.CustomCourse })
            .ToListAsync();
        return Ok(children.Select(child => new
        {
            child.id, child.parentId, child.name, child.age, child.gender, child.isActive, child.createdAt,
            enrollments = enrollments.Where(e => e.childId == child.id)
                .Select(e => new { enrollmentId = e.Id, e.TeacherId, e.teacherName, e.Status, courseTypes = CourseTypeList(e.courseTypes), e.customCourse })
        }));
    }

    // Parent naya bacha add karta hai (naam, umar, gender).
    [HttpPost("children")]
    public async Task<IActionResult> AddChild(QuranChildRequest request)
    {
        if (!await db.Users.AnyAsync(x => x.Id == request.ParentId && x.Role == "customer" && x.IsActive))
            return StatusCode(403, new { error = "Only parents can add children." });
        var error = ValidateChild(request.Name, request.Age, request.Gender, out var name, out var gender);
        if (error is not null) return BadRequest(new { error });
        var child = new QuranChild
        {
            ParentId = request.ParentId, Name = name, Age = request.Age,
            Gender = gender, CreatedAt = DateTime.UtcNow
        };
        db.QuranChildren.Add(child);
        await db.SaveChangesAsync();
        return Ok(new { id = child.Id, parentId = child.ParentId, name = child.Name, age = child.Age, gender = child.Gender, isActive = child.IsActive, createdAt = child.CreatedAt });
    }

    // Parent bache ki details update karta hai.
    [HttpPut("children/{id:int}")]
    public async Task<IActionResult> UpdateChild(int id, [FromQuery] int parentId, QuranChildRequest request)
    {
        var child = await db.QuranChildren.FirstOrDefaultAsync(x => x.Id == id && x.ParentId == parentId);
        if (child is null) return NotFound(new { error = "Child not found." });
        var error = ValidateChild(request.Name, request.Age, request.Gender, out var name, out var gender);
        if (error is not null) return BadRequest(new { error });
        child.Name = name; child.Age = request.Age; child.Gender = gender;
        child.UpdatedAt = DateTime.UtcNow;
        // Enrollment snapshot bhi saath update, taake Alim ko naya naam dikhe.
        var enrollments = await db.QuranEnrollments.Where(x => x.ChildId == id).ToListAsync();
        foreach (var enrollment in enrollments)
        {
            enrollment.StudentName = name;
            enrollment.StudentAge = request.Age;
            enrollment.StudentGender = gender;
            enrollment.UpdatedAt = DateTime.UtcNow;
        }
        await db.SaveChangesAsync();
        return Ok(new { id = child.Id, parentId = child.ParentId, name = child.Name, age = child.Age, gender = child.Gender, isActive = child.IsActive });
    }

    // Child soft-delete: inactive ho jata hai, history rehti hai.
    [HttpDelete("children/{id:int}")]
    public async Task<IActionResult> DeleteChild(int id, [FromQuery] int parentId)
    {
        var child = await db.QuranChildren.FirstOrDefaultAsync(x => x.Id == id && x.ParentId == parentId);
        if (child is null) return NotFound(new { error = "Child not found." });
        child.IsActive = false;
        child.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { id = child.Id, parentId = child.ParentId, name = child.Name, age = child.Age, gender = child.Gender, isActive = child.IsActive });
    }

    [HttpPost("children/{id:int}/reactivate")]
    public async Task<IActionResult> ReactivateChild(int id, [FromQuery] int parentId)
    {
        var child = await db.QuranChildren.FirstOrDefaultAsync(x => x.Id == id && x.ParentId == parentId);
        if (child is null) return NotFound(new { error = "Child not found." });
        child.IsActive = true;
        child.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { id = child.Id, parentId = child.ParentId, name = child.Name, age = child.Age, gender = child.Gender, isActive = child.IsActive });
    }

    // Bache ki profile: details, enrollments, attendance aur ruku progress.
    [HttpGet("children/{id:int}")]
    public async Task<IActionResult> GetChildProfile(int id, [FromQuery] int parentId)
    {
        var child = await db.QuranChildren.AsNoTracking()
            .Where(x => x.Id == id && x.ParentId == parentId)
            .Select(x => new { id = x.Id, parentId = x.ParentId, name = x.Name, age = x.Age, gender = x.Gender, isActive = x.IsActive, createdAt = x.CreatedAt })
            .FirstOrDefaultAsync();
        if (child is null) return NotFound(new { error = "Child not found." });
        var enrollments = await ChildEnrollmentsAsync([id], null);
        return Ok(new { child, enrollments });
    }

    // Alim parent ki ID khole to us parent ke saare bache, har bache
    // ki is Alim ke saath enrollment, attendance aur ruku details.
    [HttpGet("parents/{parentId:int}/children")]
    public async Task<IActionResult> GetParentChildrenForTeacher(int parentId, [FromQuery] int teacherId)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Only Quran teachers can view parent records." });
        var parent = await db.Users.AsNoTracking()
            .Where(x => x.Id == parentId && x.Role == "customer")
            .Select(x => new { id = x.Id, fullName = x.FullName, email = x.Email, phone = x.Phone, city = x.City })
            .FirstOrDefaultAsync();
        if (parent is null) return NotFound(new { error = "Parent not found." });
        // Sirf woh Alim parent ke bache dekhe jis ke paas is parent ki
        // koi enrollment/request ho.
        if (!await db.QuranEnrollments.AnyAsync(x => x.StudentId == parentId && x.TeacherId == teacherId))
            return StatusCode(403, new { error = "This parent has no Quran class with you." });
        var children = await db.QuranChildren.AsNoTracking()
            .Where(x => x.ParentId == parentId)
            .OrderBy(x => x.CreatedAt).ThenBy(x => x.Id)
            .Select(x => new { id = x.Id, parentId = x.ParentId, name = x.Name, age = x.Age, gender = x.Gender, isActive = x.IsActive })
            .ToListAsync();
        var enrollments = await ChildEnrollmentsAsync(children.Select(x => x.id).ToList(), teacherId);
        return Ok(new
        {
            parent,
            children = children.Select(child => new
            {
                child.id, child.parentId, child.name, child.age, child.gender, child.isActive,
                enrollments = enrollments.Where(e => e.ChildId == child.id)
            })
        });
    }

    private static string? ValidateChild(string? rawName, int age, string? rawGender, out string name, out string gender)
    {
        name = (rawName ?? string.Empty).Trim();
        gender = string.Equals(rawGender?.Trim(), "Girl", StringComparison.OrdinalIgnoreCase) ? "Girl"
            : string.Equals(rawGender?.Trim(), "Boy", StringComparison.OrdinalIgnoreCase) ? "Boy" : string.Empty;
        if (name.Length == 0) return "Child name is required.";
        if (name.Length > 200) return "Child name must be 200 characters or fewer.";
        if (age is < 3 or > 100) return "Enter a child age between 3 and 100.";
        if (gender.Length == 0) return "Select Boy or Girl for the child.";
        return null;
    }

    // Diye gaye bachon ki enrollments attendance/ruku summary ke saath.
    // teacherId diya ho to sirf us Alim ki enrollments.
    private async Task<List<ChildEnrollmentView>> ChildEnrollmentsAsync(List<int> childIds, int? teacherId)
    {
        var today = DateOnly.FromDateTime(PakistanNow());
        var enrollments = await db.QuranEnrollments.AsNoTracking()
            .Where(x => x.ChildId.HasValue && childIds.Contains(x.ChildId.Value)
                && (teacherId == null || x.TeacherId == teacherId.Value)
                && (x.IsActive || x.Status == "pending" || x.Status == "accepted"))
            .OrderByDescending(x => x.CreatedAt)
            .Select(x => new
            {
                x.Id, childId = x.ChildId!.Value, parentId = x.StudentId,
                x.TeacherId, teacherName = x.Teacher!.FullName, x.Status, x.CreatedAt,
                x.StudentName, x.StudentAge, x.StudentGender, x.CourseTypes, x.CustomCourse
            })
            .ToListAsync();
        var ids = enrollments.Select(x => x.Id).ToList();
        var schedules = await db.QuranEnrollmentScheduleDays.AsNoTracking()
            .Where(x => ids.Contains(x.EnrollmentId))
            .Select(x => new { x.EnrollmentId, dayOfWeek = x.DayOfWeek, scheduleTime = x.ScheduleTime })
            .ToListAsync();
        var attendance = await db.QuranAttendance.AsNoTracking()
            .Where(x => ids.Contains(x.EnrollmentId))
            .OrderByDescending(x => x.AttendanceDate)
            .Select(x => new { x.EnrollmentId, attendanceDate = x.AttendanceDate, x.Status, x.Notes })
            .ToListAsync();
        var sessions = await db.QuranLessonSessions.AsNoTracking()
            .Where(x => ids.Contains(x.EnrollmentId))
            .OrderByDescending(x => x.LessonDate).ThenByDescending(x => x.CreatedAt)
            .Select(x => new { x.Id, x.EnrollmentId, lessonDate = x.LessonDate, x.SurahNumber, x.StartAyah, x.EndAyah, x.Status, x.LessonNote })
            .ToListAsync();
        return enrollments.Select(e =>
        {
            var ownAttendance = attendance.Where(a => a.EnrollmentId == e.Id).ToList();
            var ownSessions = sessions.Where(s => s.EnrollmentId == e.Id).ToList();
            return new ChildEnrollmentView(
                e.Id, e.childId, e.parentId, e.TeacherId, e.teacherName, e.Status, e.CreatedAt,
                e.StudentName, e.StudentAge, e.StudentGender, CourseTypeList(e.CourseTypes), e.CustomCourse,
                schedules.Where(s => s.EnrollmentId == e.Id).Select(s => new { s.dayOfWeek, s.scheduleTime }).ToList<object>(),
                ownAttendance.FirstOrDefault(a => a.attendanceDate == today)?.Status,
                ownAttendance.Count(a => a.Status == "Present"),
                ownAttendance.Count(a => a.Status == "Absent"),
                ownSessions.Count(s => s.Status == "Completed"),
                ownAttendance.Select(a => new { date = a.attendanceDate.ToString("yyyy-MM-dd"), a.Status, a.Notes }).ToList<object>(),
                ownSessions.Take(20).Select(s => new { id = s.Id, date = s.lessonDate.ToString("yyyy-MM-dd"), s.SurahNumber, s.StartAyah, s.EndAyah, s.Status, s.LessonNote }).ToList<object>());
        }).ToList();
    }

    private sealed record ChildEnrollmentView(
        int EnrollmentId, int ChildId, int ParentId, int TeacherId, string? TeacherName,
        string Status, DateTime CreatedAt, string? StudentName, int? StudentAge, string? StudentGender,
        List<string> CourseTypes, string? CustomCourse,
        List<object> ScheduleDays, string? TodayAttendance, int PresentCount, int AbsentCount,
        int CompletedRukuSessions, List<object> Attendance, List<object> RecentSessions);

    // Student ke Quran enrollments read karta hai.
    [HttpGet("enrollments")]
    public async Task<IActionResult> GetEnrollments([FromQuery] int studentId)
    {
        if (!await db.Users.AnyAsync(x => x.Id == studentId && x.Role == "customer" && x.IsActive))
            return StatusCode(403, new { error = "Only students can view their enrollments." });
        var today = DateOnly.FromDateTime(PakistanNow());
        var enrollments = await db.QuranEnrollments.AsNoTracking()
            .Where(x => x.StudentId == studentId && (x.IsActive || x.Status == "pending" || x.Status == "accepted"))
            .Select(x => new { x.Id, childId = x.ChildId, studentName = x.StudentName ?? x.Student!.FullName, studentAge = x.StudentAge, studentGender = x.StudentGender, courseTypes = x.CourseTypes, customCourse = x.CustomCourse, teacherId = db.QuranClassDelegations.Where(d => d.EnrollmentId == x.Id && d.Status == "approved" && !d.IsPermanent && d.StartsOn <= today && (d.EndsOn == null || d.EndsOn >= today)).Select(d => (int?)d.SubstituteAlimId).FirstOrDefault() ?? x.TeacherId, x.Status, x.CreatedAt })
            .ToListAsync();
        var ids = enrollments.Select(x => x.Id).ToList();
        var schedules = await db.QuranEnrollmentScheduleDays.AsNoTracking().Where(x => ids.Contains(x.EnrollmentId)).Select(x => new { x.EnrollmentId, dayOfWeek = x.DayOfWeek, scheduleTime = x.ScheduleTime }).ToListAsync();
        var pendingChanges = await db.QuranScheduleChangeRequests.AsNoTracking().Where(x => ids.Contains(x.EnrollmentId) && x.Status == "Pending").Select(x => x.EnrollmentId).ToListAsync();
        return Ok(enrollments.Select(item => new
        {
            item.Id, item.childId, item.studentName, item.studentAge, item.studentGender, courseTypes = CourseTypeList(item.courseTypes), item.customCourse, teacherId = item.teacherId, teacherName = db.Users.Where(u => u.Id == item.teacherId).Select(u => u.FullName).FirstOrDefault(), item.Status, item.CreatedAt,
            scheduleDays = schedules.Where(x => x.EnrollmentId == item.Id).Select(x => new { x.dayOfWeek, x.scheduleTime }),
            hasPendingScheduleChange = pendingChanges.Contains(item.Id)
        }));
    }

    // Quran teacher apna profile/location update karta hai.
    [HttpPut("teachers/{id:int}")]
    public async Task<IActionResult> UpdateTeacher(int id, QuranTeacherProfileRequest request)
    {
        var teacher = await db.Users.FirstOrDefaultAsync(x => x.Id == id && x.Role == "alim" && x.IsActive);
        if (teacher is null) return NotFound(new { error = "Quran teacher not found." });
        teacher.FullName = request.FullName?.Trim() ?? teacher.FullName;
        teacher.City = request.City ?? teacher.City;
        teacher.UpdatedAt = DateTime.UtcNow;
        var profile = await db.AlimProfiles.FindAsync(id);
        if (profile is null)
        {
            profile = new AlimProfile { UserId = id, CreatedAt = DateTime.UtcNow };
            db.AlimProfiles.Add(profile);
        }
        profile.Bio = request.Bio;
        profile.ExperienceYears = request.ExperienceYears;
        profile.Area = request.Area;
        profile.Latitude = request.Latitude;
        profile.Longitude = request.Longitude;
        profile.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    // Accepted enrollments mein teacher ke assigned students return karta hai.
    [HttpGet("students")]
    public async Task<IActionResult> GetStudents([FromQuery] int teacherId)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Only Quran teachers can access teacher records." });
        var students = await db.QuranEnrollments.AsNoTracking()
            .Where(x => ((x.TeacherId == teacherId && !db.QuranClassDelegations.Any(d => d.EnrollmentId == x.Id && d.Status == "approved" && !d.IsPermanent && d.StartsOn <= DateOnly.FromDateTime(PakistanNow()) && (d.EndsOn == null || d.EndsOn >= DateOnly.FromDateTime(PakistanNow())))) || db.QuranClassDelegations.Any(d => d.EnrollmentId == x.Id && d.SubstituteAlimId == teacherId && d.Status == "approved" && !d.IsPermanent && d.StartsOn <= DateOnly.FromDateTime(PakistanNow()) && (d.EndsOn == null || d.EndsOn >= DateOnly.FromDateTime(PakistanNow())))) && x.IsActive && x.Status == "accepted")
            .Select(x => new { enrollmentId = x.Id, studentId = x.StudentId, parentId = x.StudentId, parentName = x.Student!.FullName, childId = x.ChildId, studentName = x.StudentName ?? x.Student.FullName, studentAge = x.StudentAge, studentGender = x.StudentGender, courseTypes = x.CourseTypes, customCourse = x.CustomCourse, email = x.Student.Email, phone = x.Student.Phone, scheduleDay = x.ScheduleDay, scheduleTime = x.ScheduleTime })
            .ToListAsync();
        var enrollmentIds = students.Select(x => x.enrollmentId).ToList();
        var savedSchedule = await db.QuranEnrollmentScheduleDays.AsNoTracking().Where(x => enrollmentIds.Contains(x.EnrollmentId))
            .Select(x => new { x.EnrollmentId, dayOfWeek = x.DayOfWeek, scheduleTime = x.ScheduleTime }).ToListAsync();
        var today = DateOnly.FromDateTime(PakistanNow());
        var todayAttendance = await db.QuranAttendance.AsNoTracking()
            .Where(x => enrollmentIds.Contains(x.EnrollmentId) && x.AttendanceDate == today)
            .Select(x => new { x.EnrollmentId, x.Status }).ToListAsync();
        var attendanceCounts = await db.QuranAttendance.AsNoTracking()
            .Where(x => enrollmentIds.Contains(x.EnrollmentId))
            .GroupBy(x => x.EnrollmentId)
            .Select(g => new { enrollmentId = g.Key, present = g.Count(x => x.Status == "Present"), absent = g.Count(x => x.Status == "Absent") })
            .ToListAsync();
        var result = students.Select(student => new
        {
            student.enrollmentId, student.studentId, student.parentId, student.parentName,
            student.childId, student.studentName, student.studentAge, student.studentGender,
            courseTypes = CourseTypeList(student.courseTypes), student.customCourse,
            student.email, student.phone,
            todayAttendance = todayAttendance.FirstOrDefault(x => x.EnrollmentId == student.enrollmentId)?.Status,
            presentCount = attendanceCounts.FirstOrDefault(x => x.enrollmentId == student.enrollmentId)?.present ?? 0,
            absentCount = attendanceCounts.FirstOrDefault(x => x.enrollmentId == student.enrollmentId)?.absent ?? 0,
            attendancePercent = attendanceCounts.FirstOrDefault(x => x.enrollmentId == student.enrollmentId) is { } counts && counts.present + counts.absent > 0
                ? (int?)Math.Round(counts.present * 100.0 / (counts.present + counts.absent)) : null,
            scheduleDays = savedSchedule.Where(x => x.EnrollmentId == student.enrollmentId).Select(x => new { x.dayOfWeek, x.scheduleTime })
        }).ToList();
        return Ok(result);
    }

    // Student ke accepted enrollment ke liye har Ayah ka saved progress deta hai.
    [HttpGet("ayah-progress")]
    public async Task<IActionResult> GetAyahProgress([FromQuery] int studentId, [FromQuery] int teacherId, [FromQuery] int? enrollmentId)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Only Quran teachers can view lesson progress." });
        var enrollment = await FindEnrollment(studentId, teacherId, enrollmentId);
        if (enrollment is null) return NotFound(new { error = "Quran enrollment not found." });
        var progress = await db.QuranAyahProgress.AsNoTracking()
            .Where(x => x.EnrollmentId == enrollment.Id)
            .OrderBy(x => x.SurahNumber).ThenBy(x => x.AyahNumber)
            .Select(x => new { surahNumber = x.SurahNumber, ayahNumber = x.AyahNumber, status = x.Status, updatedAt = x.UpdatedAt })
            .ToListAsync();
        var now = PakistanNow();
        var today = DateOnly.FromDateTime(now);
        var windows = await GetRecentLessonWindowsAsync(enrollment, now);
        var courseWindow = windows.FirstOrDefault(x => x.LessonDate == today);
        var courseWindowStatus = courseWindow is null ? "none"
            : now < courseWindow.StartsAt ? "upcoming"
            : now < courseWindow.Deadline ? "open"
            : "expired";
        var window = windows.FirstOrDefault(x => now >= x.StartsAt && now < x.Deadline)
            ?? windows.FirstOrDefault(x => x.LessonDate == today && now < x.StartsAt)
            ?? windows.OrderByDescending(x => x.StartsAt).FirstOrDefault();
        var lessonDate = window?.LessonDate;
        var submittedToday = lessonDate.HasValue && await db.QuranLessonSessions.AsNoTracking().AnyAsync(x => x.EnrollmentId == enrollment.Id && x.LessonDate == lessonDate.Value);
        var attendance = lessonDate.HasValue
            ? await db.QuranAttendance.AsNoTracking().Where(x => x.EnrollmentId == enrollment.Id && x.AttendanceDate == lessonDate.Value).Select(x => x.Status).FirstOrDefaultAsync()
            : null;
        var windowStatus = window is null ? "none"
            : submittedToday ? "submitted"
            : now >= window.Deadline ? "expired"
            : now < window.StartsAt ? "upcoming"
            : "open";
        return Ok(new
        {
            records = progress,
            submittedToday,
            attendanceStatus = attendance,
            lessonDate = lessonDate?.ToString("yyyy-MM-dd"),
            submissionStartsAt = window is null ? null : window.StartsAt.ToString("yyyy-MM-dd'T'HH:mm:ss") + "+05:00",
            submissionDeadline = window is null ? null : window.Deadline.ToString("yyyy-MM-dd'T'HH:mm:ss") + "+05:00",
            windowStatus,
            courseWindowStatus,
            courseWindowStartsAt = courseWindow is null ? null : courseWindow.StartsAt.ToString("yyyy-MM-dd'T'HH:mm:ss") + "+05:00"
        });
    }

    // Student/parent ke liye date-wise Quran lesson submissions return karta hai.
    [HttpGet("lesson-sessions")]
    public async Task<IActionResult> GetLessonSessions([FromQuery] int studentId, [FromQuery] int? teacherId, [FromQuery] int? enrollmentId)
    {
        var enrollment = await FindEnrollment(studentId, teacherId, enrollmentId);
        if (enrollment is null) return NotFound(new { error = "Quran enrollment not found." });
        var sessions = await db.QuranLessonSessions.AsNoTracking()
            .Where(x => x.EnrollmentId == enrollment.Id)
            .OrderByDescending(x => x.LessonDate).ThenByDescending(x => x.CreatedAt)
            .Select(x => new
            {
                x.Id,
                lessonDate = x.LessonDate,
                x.SurahNumber,
                x.StartAyah,
                x.EndAyah,
                x.ProgressType,
                x.Status,
                x.LessonNote,
                x.CreatedAt
            })
            .ToListAsync();
        return Ok(sessions);
    }

    // Teacher adds or edits the description note on a marked lesson.
    [HttpPut("lesson-sessions/{id:int}/note")]
    public async Task<IActionResult> UpdateLessonNote(int id, QuranLessonNoteRequest request, [FromQuery] int teacherId)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Only Quran teachers can update lesson descriptions." });
        var (lessonNote, lessonNoteError) = NormalizeLessonNote(request.LessonNote);
        if (lessonNoteError is not null) return BadRequest(new { error = lessonNoteError });
        var session = await db.QuranLessonSessions
            .FirstOrDefaultAsync(x => x.Id == id
                && db.QuranEnrollments.Any(e => e.Id == x.EnrollmentId && e.TeacherId == teacherId));
        if (session is null) return NotFound(new { error = "Lesson not found." });
        session.LessonNote = lessonNote;
        await db.SaveChangesAsync();
        return Ok(new { id = session.Id, lessonNote = session.LessonNote });
    }

    // Ruku progress ko enrollment ke saath save karta hai.
    [HttpPost("ayah-progress")]
    public async Task<IActionResult> SaveAyahProgress(QuranAyahProgressRequest request, [FromQuery] int teacherId)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Only Quran teachers can save lesson progress." });
        var enrollment = await FindEnrollment(request.StudentId, teacherId, request.EnrollmentId);
        if (enrollment is null) return BadRequest(new { error = "Student is not assigned to this teacher." });
        // Mark Ruku (Complete/Repeat) is allowed anytime for an enrolled
        // student: no scheduled-class window, class-start, deadline, or
        // lesson-date-match guard. Teacher + enrollment checks above stay.
        var lessonDate = DateOnly.TryParse(request.LessonDate, out var requestedDate)
            ? requestedDate
            : DateOnly.FromDateTime(PakistanNow());
        var progressType = "Ruku";
        var lessonMark = request.Status.Trim();
        var status = lessonMark.Equals("Complete", StringComparison.OrdinalIgnoreCase) ? "Completed"
            : lessonMark.Equals("Repeat", StringComparison.OrdinalIgnoreCase) ? "In Progress"
            : null;
        if (status is null)
            return BadRequest(new { error = "Choose Repeat or Complete for the lesson mark." });
        var (lessonNote, lessonNoteError) = NormalizeLessonNote(request.LessonNote);
        if (lessonNoteError is not null) return BadRequest(new { error = lessonNoteError });
        // Validate against the canonical ruku structure embedded in
        // QuranRukuData, NOT the optional verified-dataset tables
        // (quran_surahs/quran_rukus are created empty until an import
        // script runs, which made every Mark Ruku fail with "Ruku
        // range is invalid for this Surah."). The request must start
        // exactly at a ruku start; its end must be that ruku's end
        // (endSurahNumber for a cross-surah ruku), or the legacy
        // truncated end (endAyah == startAyah) older app builds sent
        // for cross-surah rukus.
        var ruku = QuranRukuData.RukuRangeStartingAt(request.SurahNumber, request.StartAyah);
        if (ruku is null)
            return BadRequest(new { error = "Ruku range is invalid for this Surah." });
        var endSurah = request.EndSurahNumber ?? request.SurahNumber;
        var endMatches = endSurah == ruku.Value.EndSurah && request.EndAyah == ruku.Value.EndAyah;
        var legacyTruncated = endSurah == request.SurahNumber && request.EndAyah == request.StartAyah;
        if (!endMatches && !legacyTruncated)
            return BadRequest(new { error = "Choose a valid range from the Surah's Rukus." });

        await using var transaction = await db.Database.BeginTransactionAsync();
        // Save ayah progress for every ayah of the ruku, splitting
        // across surahs if the ruku ever crosses one.
        for (var surahNumber = ruku.Value.StartSurah; surahNumber <= ruku.Value.EndSurah; surahNumber++)
        {
            var fromAyah = surahNumber == ruku.Value.StartSurah ? ruku.Value.StartAyah : 1;
            var toAyah = surahNumber == ruku.Value.EndSurah ? ruku.Value.EndAyah : QuranRukuData.AyahCount(surahNumber);
            var records = await db.QuranAyahProgress
                .Where(x => x.EnrollmentId == enrollment.Id && x.SurahNumber == surahNumber && x.AyahNumber >= fromAyah && x.AyahNumber <= toAyah)
                .ToDictionaryAsync(x => x.AyahNumber);
            for (var ayahNumber = fromAyah; ayahNumber <= toAyah; ayahNumber++)
            {
                if (!records.TryGetValue(ayahNumber, out var record))
                {
                    record = new QuranAyahProgress { EnrollmentId = enrollment.Id, SurahNumber = (byte)surahNumber, AyahNumber = (short)ayahNumber };
                    db.QuranAyahProgress.Add(record);
                }
                record.Status = status;
                record.UpdatedAt = DateTime.UtcNow;
            }
        }
        var sessionEndAyah = ruku.Value.EndSurah == ruku.Value.StartSurah
            ? ruku.Value.EndAyah
            : QuranRukuData.AyahCount(ruku.Value.StartSurah);
        db.QuranLessonSessions.Add(new QuranLessonSession { EnrollmentId = enrollment.Id, LessonDate = lessonDate, SurahNumber = request.SurahNumber, StartAyah = request.StartAyah, EndAyah = (short)sessionEndAyah, ProgressType = progressType, Status = status, LessonNote = lessonNote, CreatedAt = DateTime.UtcNow });
        var attendance = await db.QuranAttendance.FirstOrDefaultAsync(x => x.EnrollmentId == enrollment.Id && x.AttendanceDate == lessonDate);
        if (attendance is null)
            db.QuranAttendance.Add(new QuranAttendance { EnrollmentId = enrollment.Id, StudentId = enrollment.StudentId, TeacherId = enrollment.TeacherId, AttendanceDate = lessonDate, Status = "Present", Notes = "Automatically marked Present after lesson submission.", CreatedAt = DateTime.UtcNow });
        else
        {
            attendance.Status = "Present";
            attendance.Notes = "Automatically marked Present after lesson submission.";
        }
        try
        {
            await db.SaveChangesAsync();
            await transaction.CommitAsync();
        }
        catch (DbUpdateException)
        {
            await transaction.RollbackAsync();
            // Ayah-level rows are detail; the lesson session is the mark
            // itself. If ayah progress cannot save (e.g. a legacy FK to
            // the empty quran_ayahs dataset table), still record the
            // session + attendance so Mark Ruku simply works. There is
            // no sequence guard: any ruku may be marked in any order.
            db.ChangeTracker.Clear();
            db.QuranLessonSessions.Add(new QuranLessonSession { EnrollmentId = enrollment.Id, LessonDate = lessonDate, SurahNumber = request.SurahNumber, StartAyah = request.StartAyah, EndAyah = (short)sessionEndAyah, ProgressType = progressType, Status = status, LessonNote = lessonNote, CreatedAt = DateTime.UtcNow });
            var existingAttendance = await db.QuranAttendance.FirstOrDefaultAsync(x => x.EnrollmentId == enrollment.Id && x.AttendanceDate == lessonDate);
            if (existingAttendance is null)
                db.QuranAttendance.Add(new QuranAttendance { EnrollmentId = enrollment.Id, StudentId = enrollment.StudentId, TeacherId = enrollment.TeacherId, AttendanceDate = lessonDate, Status = "Present", Notes = "Automatically marked Present after lesson submission.", CreatedAt = DateTime.UtcNow });
            else
            {
                existingAttendance.Status = "Present";
                existingAttendance.Notes = "Automatically marked Present after lesson submission.";
            }
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateException)
            {
                return Conflict(new { error = "This lesson mark could not be saved. Please try again." });
            }
        }
        return Ok(new { status = lessonMark, progressStatus = status, progressType, surahNumber = request.SurahNumber, startAyah = request.StartAyah, endAyah = request.EndAyah, lessonNote });
    }

    private static DateTime PakistanNow()
    {
        TimeZoneInfo zone;
        try { zone = TimeZoneInfo.FindSystemTimeZoneById("Pakistan Standard Time"); }
        catch (TimeZoneNotFoundException) { zone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Karachi"); }
        return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, zone);
    }

    // Alim dashboard tutoring cards ke liye live database counts return karta hai.
    [HttpGet("dashboard")]
    public async Task<IActionResult> GetDashboard([FromQuery] int teacherId)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Quran Tutor service is not enabled for this Alim." });
        var today = DateOnly.FromDateTime(PakistanNow());
        var accepted = db.QuranEnrollments.Where(x => ((x.TeacherId == teacherId && !db.QuranClassDelegations.Any(d => d.EnrollmentId == x.Id && d.Status == "approved" && !d.IsPermanent && d.StartsOn <= today && (d.EndsOn == null || d.EndsOn >= today))) || db.QuranClassDelegations.Any(d => d.EnrollmentId == x.Id && d.SubstituteAlimId == teacherId && d.Status == "approved" && !d.IsPermanent && d.StartsOn <= today && (d.EndsOn == null || d.EndsOn >= today))) && x.IsActive && x.Status == "accepted");
        var lessons = db.QuranLessons.Where(x => x.TeacherId == teacherId);
        var attendance = db.QuranAttendance.Where(x => x.TeacherId == teacherId);
        var classesToday = await db.QuranEnrollmentScheduleDays.CountAsync(x =>
            ((x.Enrollment!.TeacherId == teacherId && !db.QuranClassDelegations.Any(d => d.EnrollmentId == x.EnrollmentId && d.Status == "approved" && !d.IsPermanent && d.StartsOn <= today && (d.EndsOn == null || d.EndsOn >= today))) || db.QuranClassDelegations.Any(d => d.EnrollmentId == x.EnrollmentId && d.SubstituteAlimId == teacherId && d.Status == "approved" && !d.IsPermanent && d.StartsOn <= today && (d.EndsOn == null || d.EndsOn >= today))) && x.Enrollment.IsActive && x.Enrollment.Status == "accepted" &&
            x.DayOfWeek == (byte)today.DayOfWeek &&
            !db.QuranAttendance.Any(record => record.EnrollmentId == x.EnrollmentId && record.AttendanceDate == today));
        return Ok(new
        {
            totalStudents = await accepted.CountAsync(),
            classesToday,
            presentToday = await attendance.CountAsync(x => x.AttendanceDate == today && x.Status == "Present"),
            lessonsCompleted = await lessons.CountAsync(x => x.Status == "Completed"),
            scheduleChangesPending = await db.QuranScheduleChangeRequests.CountAsync(x => x.Enrollment!.TeacherId == teacherId && x.Status == "Pending")
        });
    }

    // Parent bachche ko dusre teacher ko transfer karta hai; enrollment
    // aur lesson/attendance history bachche ke saath rehti hai.
    [HttpPatch("enrollments/{id:int}/teacher")]
    public async Task<IActionResult> TransferTeacher(int id, QuranTeacherTransferRequest request)
    {
        var enrollment = await db.QuranEnrollments.FirstOrDefaultAsync(
            x => x.Id == id && x.StudentId == request.ParentId && x.IsActive && x.Status == "accepted");
        if (enrollment is null) return NotFound(new { error = "Accepted Quran enrollment not found." });
        if (request.NewTeacherId == enrollment.TeacherId)
            return BadRequest(new { error = "This child is already with the selected teacher." });
        if (!await IsTeacher(request.NewTeacherId))
            return BadRequest(new { error = "Selected Quran teacher was not found." });
        var newProfile = await db.AlimProfiles.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == request.NewTeacherId);
        if (newProfile is not null && !newProfile.IsAvailable)
            return Conflict(new { error = "This teacher is currently not available. Please choose another teacher." });
        var days = await db.QuranEnrollmentScheduleDays.AsNoTracking()
            .Where(x => x.EnrollmentId == enrollment.Id)
            .Select(x => new QuranScheduleDayDto { DayOfWeek = x.DayOfWeek, ScheduleTime = x.ScheduleTime.HasValue ? x.ScheduleTime.Value.ToString("HH:mm") : null })
            .ToListAsync();
        if (newProfile?.WeekendOff == true && days.Any(day => day.DayOfWeek is 0 or 6))
            return BadRequest(new { error = "This teacher is off on weekends. Change the class schedule first." });
        if (await db.QuranEnrollments.AnyAsync(x => x.Id != enrollment.Id && x.StudentId == request.ParentId
                && x.TeacherId == request.NewTeacherId && x.ChildId == enrollment.ChildId
                && (x.Status == "pending" || x.Status == "accepted")))
            return Conflict(new { error = "This child already has a class or request with the selected teacher." });
        if (await HasScheduleConflict(request.NewTeacherId, enrollment.Id, days))
            return Conflict(new { error = "This class time overlaps another class of the selected teacher. Change the schedule first." });
        enrollment.TeacherId = request.NewTeacherId;
        enrollment.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        var teacherName = await db.Users.Where(x => x.Id == request.NewTeacherId).Select(x => x.FullName).FirstOrDefaultAsync();
        return Ok(new { enrollmentId = enrollment.Id, teacherId = enrollment.TeacherId, teacherName });
    }

    // Parent class schedule (din + time) edit karta hai.
    [HttpPatch("enrollments/{id:int}/schedule")]
    public async Task<IActionResult> UpdateSchedule(int id, QuranScheduleUpdateRequest request)
    {
        var enrollment = await db.QuranEnrollments.FirstOrDefaultAsync(
            x => x.Id == id && x.StudentId == request.ParentId && x.IsActive && x.Status == "accepted");
        if (enrollment is null) return NotFound(new { error = "Accepted Quran enrollment not found." });
        var days = (request.ScheduleDays ?? [])
            .Where(x => x.DayOfWeek <= 6)
            .GroupBy(x => x.DayOfWeek).Select(x => x.Last())
            .OrderBy(x => x.DayOfWeek).ToList();
        if (days.Count == 0 || days.Count != (request.ScheduleDays?.Count ?? 0))
            return BadRequest(new { error = "Choose one or more valid class days." });
        foreach (var day in days)
        {
            if (!string.IsNullOrWhiteSpace(day.ScheduleTime) && !TimeOnly.TryParse(day.ScheduleTime, out _))
                return BadRequest(new { error = "A class time is invalid." });
        }
        var teacherProfile = await db.AlimProfiles.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == enrollment.TeacherId);
        if (teacherProfile?.WeekendOff == true && days.Any(day => day.DayOfWeek is 0 or 6))
            return BadRequest(new { error = "This teacher is off on weekends. Choose a weekday class." });
        if (await HasScheduleConflict(enrollment.TeacherId, enrollment.Id, days))
            return Conflict(new { error = "This schedule overlaps another Quran class or a booked service." });
        var existingDays = await db.QuranEnrollmentScheduleDays.Where(x => x.EnrollmentId == enrollment.Id).ToListAsync();
        db.QuranEnrollmentScheduleDays.RemoveRange(existingDays);
        db.QuranEnrollmentScheduleDays.AddRange(days.Select(x => new QuranEnrollmentScheduleDay
        {
            EnrollmentId = enrollment.Id, DayOfWeek = x.DayOfWeek,
            ScheduleTime = TimeOnly.TryParse(x.ScheduleTime, out var time) ? time : null
        }));
        var firstDay = days[0];
        enrollment.ScheduleDay = firstDay.DayOfWeek;
        enrollment.ScheduleTime = TimeOnly.TryParse(firstDay.ScheduleTime, out var firstTime) ? firstTime : null;
        enrollment.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { enrollmentId = enrollment.Id, scheduleDays = days });
    }

    [HttpPost("schedule-change-requests")]
    public async Task<IActionResult> RequestScheduleChange([FromQuery] int studentId, QuranScheduleChangeRequestDto request)
    {
        if (!await db.Users.AnyAsync(x => x.Id == studentId && x.Role == "customer" && x.IsActive))
            return StatusCode(403, new { error = "Only students can request a class schedule change." });
        var enrollment = await db.QuranEnrollments.FirstOrDefaultAsync(x => x.StudentId == studentId && x.TeacherId == request.TeacherId && x.IsActive && x.Status == "accepted");
        if (enrollment is null) return NotFound(new { error = "Accepted Quran enrollment not found." });
        var days = request.ScheduleDays
            .Where(x => x.DayOfWeek <= 6)
            .GroupBy(x => x.DayOfWeek)
            .Select(x => x.Last())
            .OrderBy(x => x.DayOfWeek)
            .ToList();
        if (days.Count == 0 || days.Count != request.ScheduleDays.Count)
            return BadRequest(new { error = "Choose one or more valid weekdays." });
        foreach (var day in days)
        {
            if (!string.IsNullOrWhiteSpace(day.ScheduleTime) && !TimeOnly.TryParse(day.ScheduleTime, out _))
                return BadRequest(new { error = "A proposed class time is invalid." });
        }
        if (await db.QuranScheduleChangeRequests.AnyAsync(x => x.EnrollmentId == enrollment.Id && x.Status == "Pending"))
            return Conflict(new { error = "A schedule change request is already awaiting Alim approval." });
        var scheduleRequest = new QuranScheduleChangeRequest
        {
            EnrollmentId = enrollment.Id,
            ProposedScheduleJson = System.Text.Json.JsonSerializer.Serialize(days),
            Status = "Pending",
            RequestedAt = DateTime.UtcNow
        };
        db.QuranScheduleChangeRequests.Add(scheduleRequest);
        await db.SaveChangesAsync();
        return Ok(new { id = scheduleRequest.Id, status = scheduleRequest.Status, requestedAt = scheduleRequest.RequestedAt });
    }

    [HttpGet("schedule-change-requests")]
    public async Task<IActionResult> GetScheduleChangeRequests([FromQuery] int teacherId)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Only Quran teachers can view schedule requests." });
        var requests = await db.QuranScheduleChangeRequests.AsNoTracking()
            .Where(x => x.Enrollment!.TeacherId == teacherId && x.Status == "Pending")
            .OrderBy(x => x.RequestedAt)
            .Select(x => new { x.Id, x.EnrollmentId, studentName = x.Enrollment!.Student!.FullName, email = x.Enrollment.Student.Email, x.ProposedScheduleJson, x.RequestedAt })
            .ToListAsync();
        return Ok(requests.Select(x => new
        {
            id = x.Id, enrollmentId = x.EnrollmentId, studentName = x.studentName, email = x.email, requestedAt = x.RequestedAt,
            scheduleDays = System.Text.Json.JsonSerializer.Deserialize<List<QuranScheduleDayDto>>(x.ProposedScheduleJson) ?? []
        }));
    }

    [HttpPatch("schedule-change-requests/{id:int}")]
    public async Task<IActionResult> RespondToScheduleChange(int id, [FromQuery] int teacherId, QuranScheduleChangeDecision decision)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Only Quran teachers can respond to schedule requests." });
        var status = decision.Status.Trim();
        if (!status.Equals("Approved", StringComparison.OrdinalIgnoreCase) && !status.Equals("Rejected", StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { error = "Choose approve or reject for this schedule change." });
        var scheduleRequest = await db.QuranScheduleChangeRequests.Include(x => x.Enrollment)
            .FirstOrDefaultAsync(x => x.Id == id && x.Enrollment!.TeacherId == teacherId && x.Status == "Pending");
        if (scheduleRequest is null) return NotFound(new { error = "Pending schedule change request not found." });
        status = status.Equals("Approved", StringComparison.OrdinalIgnoreCase) ? "Approved" : "Rejected";
        await using var transaction = await db.Database.BeginTransactionAsync();
        if (status == "Approved")
        {
            var days = System.Text.Json.JsonSerializer.Deserialize<List<QuranScheduleDayDto>>(scheduleRequest.ProposedScheduleJson) ?? [];
            var enrollment = scheduleRequest.Enrollment!;
            if (await HasScheduleConflict(teacherId, enrollment.Id, days))
                return Conflict(new { error = "This schedule overlaps another Quran class or a booked service. The request remains pending." });
            var existingDays = await db.QuranEnrollmentScheduleDays.Where(x => x.EnrollmentId == enrollment.Id).ToListAsync();
            db.QuranEnrollmentScheduleDays.RemoveRange(existingDays);
            db.QuranEnrollmentScheduleDays.AddRange(days.Select(x => new QuranEnrollmentScheduleDay { EnrollmentId = enrollment.Id, DayOfWeek = x.DayOfWeek, ScheduleTime = TimeOnly.TryParse(x.ScheduleTime, out var time) ? time : null }));
            var firstDay = days.OrderBy(x => x.DayOfWeek).First();
            enrollment.ScheduleDay = firstDay.DayOfWeek;
            enrollment.ScheduleTime = TimeOnly.TryParse(firstDay.ScheduleTime, out var firstTime) ? firstTime : null;
            enrollment.UpdatedAt = DateTime.UtcNow;
        }
        scheduleRequest.Status = status;
        scheduleRequest.RespondedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        await transaction.CommitAsync();
        return Ok(new { id = scheduleRequest.Id, enrollmentId = scheduleRequest.EnrollmentId, status });
    }

    // Customer ka Quran class enrollment request create karta hai.
    [HttpPost("enrollments")]
    public async Task<IActionResult> Enroll(QuranEnrollmentRequest request)
    {
        if (!await IsTeacher(request.TeacherId)) return StatusCode(403, new { error = "Selected Quran teacher was not found." });
        var parent = await db.Users.AsNoTracking()
            .Where(x => x.Id == request.StudentId && x.Role == "customer" && x.IsActive)
            .Select(x => new { x.FullName, x.Phone, x.Email })
            .FirstOrDefaultAsync();
        if (parent is null) return BadRequest(new { error = "Student not found." });
        var (courseTypesCsv, courseTypesError) = NormalizeCourseTypes(request.CourseTypes);
        if (courseTypesError is not null) return BadRequest(new { error = courseTypesError });
        var (customCourse, customCourseError) = NormalizeCustomCourse(request.CustomCourse);
        if (customCourseError is not null) return BadRequest(new { error = customCourseError });

        // Bacha select kiya ho to usi ki details enrollment par aati
        // hain; naam/umar/gender diye hon to bacha dhoond/bana kar link.
        QuranChild? child = null;
        if (request.ChildId.HasValue)
        {
            child = await db.QuranChildren.FirstOrDefaultAsync(x => x.Id == request.ChildId.Value && x.ParentId == request.StudentId);
            if (child is not null && !child.IsActive)
                return BadRequest(new { error = "This child is inactive. Reactivate the child before booking a teacher." });
            if (child is null) return BadRequest(new { error = "Selected child was not found for this parent." });
            request.StudentName = child.Name;
            request.StudentAge = child.Age;
            request.StudentGender = child.Gender;
        }
        else if (!string.IsNullOrWhiteSpace(request.StudentName)
            && request.StudentAge is >= 3 and <= 100
            && (string.Equals(request.StudentGender?.Trim(), "Boy", StringComparison.OrdinalIgnoreCase)
                || string.Equals(request.StudentGender?.Trim(), "Girl", StringComparison.OrdinalIgnoreCase)))
        {
            var wantedName = request.StudentName.Trim();
            var wantedGender = string.Equals(request.StudentGender!.Trim(), "Girl", StringComparison.OrdinalIgnoreCase) ? "Girl" : "Boy";
            child = await db.QuranChildren.FirstOrDefaultAsync(x => x.ParentId == request.StudentId && x.Name == wantedName);
            if (child is null)
            {
                child = new QuranChild { ParentId = request.StudentId, Name = wantedName, Age = request.StudentAge.Value, Gender = wantedGender, CreatedAt = DateTime.UtcNow };
                db.QuranChildren.Add(child);
                await db.SaveChangesAsync();
            }
            request.StudentGender = wantedGender;
        }

        // Parent khud guardian hai: naam/phone na diye hon to account
        // wale istemal hote hain, request rukti nahi.
        request.GuardianName = string.IsNullOrWhiteSpace(request.GuardianName) ? parent.FullName : request.GuardianName.Trim();
        request.GuardianPhone = string.IsNullOrWhiteSpace(request.GuardianPhone) ? parent.Phone : request.GuardianPhone.Trim();
        request.GuardianEmail = string.IsNullOrWhiteSpace(request.GuardianEmail) ? parent.Email : request.GuardianEmail.Trim();
        if ((request.StudentAge ?? 0) < 18 && string.IsNullOrWhiteSpace(request.GuardianPhone))
            return BadRequest(new { error = "A parent or guardian phone is required for a student under 18." });
        if (request.GuardianPhone is not null && request.GuardianPhone.Count(char.IsDigit) is < 7 or > 15)
            return BadRequest(new { error = "Enter a valid guardian phone number." });
        if (request.GuardianEmail is not null && request.GuardianEmail.Length > 255)
            return BadRequest(new { error = "Guardian email must be 255 characters or fewer." });

        var childName = string.IsNullOrWhiteSpace(request.StudentName) ? null : request.StudentName.Trim();
        if (childName is { Length: > 200 }) return BadRequest(new { error = "Student name must be 200 characters or fewer." });
        var childId = child?.Id;
        var enrollment = await db.QuranEnrollments.FirstOrDefaultAsync(x => x.StudentId == request.StudentId && x.TeacherId == request.TeacherId
            && (childId.HasValue ? x.ChildId == childId : x.ChildId == null && x.StudentName == childName));
        if (enrollment is not null &&
            (string.Equals(enrollment.Status, "pending", StringComparison.OrdinalIgnoreCase) ||
             string.Equals(enrollment.Status, "accepted", StringComparison.OrdinalIgnoreCase)))
        {
            var message = string.Equals(enrollment.Status, "accepted", StringComparison.OrdinalIgnoreCase)
                ? "This child is already enrolled with this Quran teacher."
                : "A request to this Quran teacher is already pending.";
            return Conflict(new { error = message });
        }

        var scheduleDays = request.ScheduleDays?.Distinct().Order().ToList() ?? (request.ScheduleDay.HasValue ? [request.ScheduleDay.Value] : []);
        if (scheduleDays.Count == 0 || scheduleDays.Any(day => day > 6)) return BadRequest(new { error = "Select at least one valid class day." });
        var teacherProfile = await db.AlimProfiles.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == request.TeacherId);
        if (teacherProfile is not null && !teacherProfile.IsAvailable)
            return Conflict(new { error = "This teacher is currently not available. Please choose another teacher." });
        if (teacherProfile?.WeekendOff == true && scheduleDays.Any(day => day is 0 or 6))
            return BadRequest(new { error = "This teacher is off on weekends. Choose a weekday class." });
        TimeOnly? scheduleTime = TimeOnly.TryParse(request.ScheduleTime, out var parsedScheduleTime) ? parsedScheduleTime : null;
        if (request.ScheduleTime is not null && scheduleTime is null) return BadRequest(new { error = "Schedule time is invalid." });
        if (enrollment is null)
        {
            enrollment = new QuranEnrollment { StudentId = request.StudentId, ChildId = childId, TeacherId = request.TeacherId, IsActive = false, Status = "pending", StudentAge = request.StudentAge, StudentName = childName, StudentGender = request.StudentGender, CourseTypes = courseTypesCsv, CustomCourse = customCourse, Location = request.Location, Latitude = request.Latitude, Longitude = request.Longitude, ScheduleDay = scheduleDays[0], ScheduleTime = scheduleTime, Notes = request.Notes, GuardianName = request.GuardianName?.Trim(), GuardianPhone = request.GuardianPhone?.Trim(), GuardianEmail = request.GuardianEmail?.Trim(), RequestedAt = DateTime.UtcNow, CreatedAt = DateTime.UtcNow };
            db.QuranEnrollments.Add(enrollment);
        }
        else
        {
            enrollment.IsActive = false;
            enrollment.Status = "pending";
            enrollment.ChildId = childId;
            enrollment.StudentAge = request.StudentAge;
            enrollment.StudentName = childName;
            enrollment.StudentGender = request.StudentGender;
            enrollment.CourseTypes = courseTypesCsv ?? enrollment.CourseTypes;
            enrollment.CustomCourse = customCourse ?? enrollment.CustomCourse;
            enrollment.Location = request.Location;
            enrollment.Latitude = request.Latitude;
            enrollment.Longitude = request.Longitude;
            enrollment.ScheduleDay = scheduleDays[0];
            enrollment.ScheduleTime = scheduleTime;
            enrollment.Notes = request.Notes;
            enrollment.GuardianName = request.GuardianName?.Trim();
            enrollment.GuardianPhone = request.GuardianPhone?.Trim();
            enrollment.GuardianEmail = request.GuardianEmail?.Trim();
            enrollment.RequestedAt = DateTime.UtcNow;
            enrollment.UpdatedAt = DateTime.UtcNow;
        }
        await db.SaveChangesAsync();
        var previousDays = await db.QuranEnrollmentScheduleDays.Where(x => x.EnrollmentId == enrollment.Id).ToListAsync();
        db.QuranEnrollmentScheduleDays.RemoveRange(previousDays);
        db.QuranEnrollmentScheduleDays.AddRange(scheduleDays.Select(day => new QuranEnrollmentScheduleDay { EnrollmentId = enrollment.Id, DayOfWeek = day, ScheduleTime = scheduleTime }));
        await db.SaveChangesAsync();
        return Ok(new { enrollmentId = enrollment.Id, studentId = enrollment.StudentId, childId = enrollment.ChildId, studentName = enrollment.StudentName, studentGender = enrollment.StudentGender, courseTypes = CourseTypeList(enrollment.CourseTypes), customCourse = enrollment.CustomCourse, teacherId = enrollment.TeacherId, scheduleDays, status = enrollment.Status, enrollment.GuardianName, enrollment.GuardianPhone, enrollment.GuardianEmail });
    }

    // Teacher ke pending enrollment requests return karta hai.
    [HttpGet("requests")]
    public async Task<IActionResult> GetRequests([FromQuery] int teacherId)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Only Quran teachers can view requests." });
        var requests = await db.QuranEnrollments.AsNoTracking().Where(x => x.TeacherId == teacherId && x.Status == "pending").OrderByDescending(x => x.RequestedAt).Select(x => new { enrollmentId = x.Id, studentId = x.StudentId, parentId = x.StudentId, parentName = x.Student!.FullName, childId = x.ChildId, studentGender = x.StudentGender, courseTypes = x.CourseTypes, customCourse = x.CustomCourse, studentName = x.StudentName ?? x.Student.FullName, email = x.Student.Email, phone = x.Student.Phone, fiqh = x.Student.Fiqh, service = "Quran Tutor", rating = db.Reviews.Where(r => r.RevieweeId == x.StudentId && r.ReviewerId.HasValue).Select(r => (double?)r.Rating).Average(), reviewCount = db.Reviews.Count(r => r.RevieweeId == x.StudentId && r.ReviewerId.HasValue), age = x.StudentAge ?? x.Student.Age, location = x.Location, latitude = x.Latitude, longitude = x.Longitude, scheduleDay = x.ScheduleDay, scheduleTime = x.ScheduleTime, notes = x.Notes, guardianName = x.GuardianName, guardianPhone = x.GuardianPhone, guardianEmail = x.GuardianEmail, requestedAt = x.RequestedAt }).ToListAsync();
        var requestIds = requests.Select(x => x.enrollmentId).ToList();
        var requestDays = await db.QuranEnrollmentScheduleDays.AsNoTracking().Where(x => requestIds.Contains(x.EnrollmentId)).Select(x => new { x.EnrollmentId, dayOfWeek = x.DayOfWeek, scheduleTime = x.ScheduleTime }).ToListAsync();
        var result = requests.Select(request => new { request.enrollmentId, request.studentId, request.parentId, request.parentName, request.childId, request.studentGender, courseTypes = CourseTypeList(request.courseTypes), request.customCourse, request.studentName, request.email, request.phone, request.fiqh, request.service, request.rating, request.reviewCount, request.age, request.location, request.latitude, request.longitude, request.scheduleDay, request.scheduleTime, request.notes, request.guardianName, request.guardianPhone, request.guardianEmail, request.requestedAt, scheduleDays = requestDays.Where(x => x.EnrollmentId == request.enrollmentId).Select(x => new { x.dayOfWeek, x.scheduleTime }) });
        return Ok(result);
    }

    // Teacher enrollment request accept ya reject karta hai.
    [HttpPatch("requests/{id:int}")]
    public async Task<IActionResult> RespondToRequest(int id, [FromQuery] int teacherId, [FromBody] QuranRequestDecision request)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Only Quran teachers can respond to requests." });
        if (request.Status is not ("accepted" or "rejected")) return BadRequest(new { error = "Request status must be accepted or rejected." });
        var enrollment = await db.QuranEnrollments.FirstOrDefaultAsync(x => x.Id == id && x.TeacherId == teacherId && x.Status == "pending");
        if (enrollment is null) return NotFound(new { error = "Request not found." });
        if (request.Status == "accepted")
        {
            var proposedDays = await db.QuranEnrollmentScheduleDays.AsNoTracking().Where(x => x.EnrollmentId == enrollment.Id)
                .Select(x => new QuranScheduleDayDto { DayOfWeek = x.DayOfWeek, ScheduleTime = x.ScheduleTime.HasValue ? x.ScheduleTime.Value.ToString("HH:mm") : null }).ToListAsync();
            if (proposedDays.Count == 0 && enrollment.ScheduleDay.HasValue)
                proposedDays.Add(new QuranScheduleDayDto { DayOfWeek = enrollment.ScheduleDay.Value, ScheduleTime = enrollment.ScheduleTime?.ToString("HH:mm") });
            if (await HasScheduleConflict(teacherId, enrollment.Id, proposedDays))
                return Conflict(new { error = "This class time overlaps another Quran class or a booked service. Update the requested schedule before accepting." });
        }
        enrollment.Status = request.Status;
        enrollment.IsActive = request.Status == "accepted";
        enrollment.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { enrollmentId = enrollment.Id, status = enrollment.Status });
    }

    // Student aur teacher ki date-wise lesson/attendance history return karta hai.
    [HttpGet("history")]
    public async Task<IActionResult> GetHistory([FromQuery] int studentId, [FromQuery] int teacherId)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Only Quran teachers can view this history." });
        var enrollment = await FindEnrollment(studentId, teacherId);
        if (enrollment is null) return NotFound(new { error = "Quran enrollment not found." });
        var lessons = await db.QuranLessons.AsNoTracking().Where(x => x.EnrollmentId == enrollment.Id).ToListAsync();
        var attendance = await db.QuranAttendance.AsNoTracking().Where(x => x.EnrollmentId == enrollment.Id).ToListAsync();
        var dates = lessons.Select(x => x.LessonDate).Concat(attendance.Select(x => x.AttendanceDate)).Distinct().OrderByDescending(x => x);
        return Ok(new
        {
            enrollmentId = enrollment.Id, enrolledAt = enrollment.CreatedAt,
            student = await db.Users.Where(x => x.Id == studentId).Select(x => new { x.Id, x.FullName, x.Email }).FirstAsync(),
            history = dates.Select(date => new
            {
                date,
                attendance = attendance.Where(x => x.AttendanceDate == date).Select(x => new { x.Status, x.Notes }).FirstOrDefault(),
                lessons = lessons.Where(x => x.LessonDate == date).Select(x => new { x.LessonTitle, x.LessonType, x.Status, x.Notes }).ToList()
            })
        });
    }

    // Student ke lessons read karta hai.
    [HttpGet("lessons")]
    public async Task<IActionResult> GetLessons([FromQuery] int studentId, [FromQuery] int? teacherId, [FromQuery] int? enrollmentId)
    {
        var enrollment = await FindEnrollment(studentId, teacherId, enrollmentId);
        if (enrollment is null) return NotFound(new { error = "Quran enrollment not found." });
        var lessons = await db.QuranLessons.AsNoTracking().Where(x => x.EnrollmentId == enrollment.Id).OrderByDescending(x => x.LessonDate).ThenByDescending(x => x.Id).ToListAsync();
        return Ok(lessons);
    }

    // Authorized teacher student ka lesson add karta hai.
    [HttpPost("lessons")]
    public async Task<IActionResult> AddLesson(QuranLessonRequest request, [FromQuery] int teacherId)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Only Quran teachers can add lessons." });
        var enrollment = await FindEnrollment(request.StudentId, teacherId, request.EnrollmentId);
        if (enrollment is null) return BadRequest(new { error = "Student is not assigned to this teacher." });
        if (string.IsNullOrWhiteSpace(request.LessonTitle)) return BadRequest(new { error = "Lesson title is required." });
        var today = DateOnly.FromDateTime(PakistanNow());
        if (!DateOnly.TryParse(request.LessonDate, out var lessonDate)) lessonDate = today;
        var lessonType = request.LessonType.Trim();
        var isCourseLesson = lessonType.Equals("Dua", StringComparison.OrdinalIgnoreCase)
            || lessonType.Equals("Namaz", StringComparison.OrdinalIgnoreCase);
        var status = request.Status.Trim();
        if (isCourseLesson)
        {
            // Course lesson marks are allowed anytime for an enrolled
            // student (no scheduled-class window guard), same as Mark Ruku.
            var lessonReference = request.LessonReference?.Trim();
            if (string.IsNullOrWhiteSpace(lessonReference)) return BadRequest(new { error = "A course lesson reference is required." });
            if (await db.QuranLessons.AnyAsync(x => x.EnrollmentId == enrollment.Id && x.LessonDate == lessonDate
                && x.LessonType == lessonType && x.LessonReference == lessonReference))
                return Conflict(new { error = "This Dua or Namaz lesson has already been marked for this date." });
            if (!status.Equals("Completed", StringComparison.OrdinalIgnoreCase) && !status.Equals("Repeat", StringComparison.OrdinalIgnoreCase))
                return BadRequest(new { error = "Choose Complete or Repeat for the lesson mark." });
            status = status.Equals("Completed", StringComparison.OrdinalIgnoreCase) ? "Completed" : "Repeat";
        }

        var lesson = new QuranLesson
        {
            EnrollmentId = enrollment.Id, StudentId = request.StudentId, TeacherId = teacherId,
            LessonTitle = request.LessonTitle.Trim(), LessonType = lessonType, LessonReference = request.LessonReference?.Trim(),
            LessonDate = lessonDate, Status = status, Notes = request.Notes, CreatedAt = DateTime.UtcNow
        };
        db.QuranLessons.Add(lesson);
        var attendance = await db.QuranAttendance.FirstOrDefaultAsync(x => x.EnrollmentId == enrollment.Id && x.AttendanceDate == lessonDate);
        if (attendance is null)
        {
            attendance = new QuranAttendance { EnrollmentId = enrollment.Id, StudentId = request.StudentId, TeacherId = teacherId, AttendanceDate = lessonDate, Status = "Present", Notes = "Automatically marked Present after lesson marking.", CreatedAt = DateTime.UtcNow };
            db.QuranAttendance.Add(attendance);
        }
        else
        {
            attendance.Status = "Present";
            attendance.Notes = "Automatically marked Present after lesson marking.";
        }
        await db.SaveChangesAsync();
        return Ok(lesson);
    }

    // Authorized teacher existing lesson update karta hai.
    [HttpPut("lessons/{id:int}")]
    public async Task<IActionResult> UpdateLesson(int id, QuranLessonRequest request, [FromQuery] int teacherId)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Only Quran teachers can update lessons." });
        var lesson = await db.QuranLessons.FirstOrDefaultAsync(x => x.Id == id && x.TeacherId == teacherId);
        if (lesson is null) return NotFound();
        if (lesson.LessonType.Equals("Dua", StringComparison.OrdinalIgnoreCase) || lesson.LessonType.Equals("Namaz", StringComparison.OrdinalIgnoreCase))
            return Conflict(new { error = "Dua and Namaz marks cannot be changed after they are saved." });
        if (!string.IsNullOrWhiteSpace(request.LessonTitle)) lesson.LessonTitle = request.LessonTitle.Trim();
        lesson.LessonType = request.LessonType.Trim(); lesson.LessonReference = request.LessonReference; lesson.Status = request.Status.Trim(); lesson.Notes = request.Notes; lesson.UpdatedAt = DateTime.UtcNow;
        if (DateOnly.TryParse(request.LessonDate, out var date)) lesson.LessonDate = date;
        await db.SaveChangesAsync();
        return Ok(lesson);
    }

    // Student ki attendance history read karta hai.
    [HttpGet("attendance")]
    public async Task<IActionResult> GetAttendance([FromQuery] int studentId, [FromQuery] int? teacherId, [FromQuery] int? enrollmentId)
    {
        var enrollment = await FindEnrollment(studentId, teacherId, enrollmentId);
        if (enrollment is null) return NotFound(new { error = "Quran enrollment not found." });
        var attendance = await db.QuranAttendance.AsNoTracking().Include(x => x.Lesson).Where(x => x.EnrollmentId == enrollment.Id).OrderByDescending(x => x.AttendanceDate).ToListAsync();
        return Ok(attendance);
    }

    // Authorized teacher attendance mark karta hai.
    [HttpPost("attendance")]
    public async Task<IActionResult> MarkAttendance(QuranAttendanceRequest request, [FromQuery] int teacherId)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Only Quran teachers can mark attendance." });
        var enrollment = await FindEnrollment(request.StudentId, teacherId, request.EnrollmentId);
        if (enrollment is null) return BadRequest(new { error = "Student is not assigned to this teacher." });
        var date = DateOnly.TryParse(request.AttendanceDate, out var parsedDate) ? parsedDate : DateOnly.FromDateTime(PakistanNow());
        var validStatuses = new[] { "Present", "Absent", "Cancelled" };
        if (!validStatuses.Contains(request.Status, StringComparer.OrdinalIgnoreCase)) return BadRequest(new { error = "Attendance status must be Present, Absent, or Cancelled." });
        if (request.Status.Equals("Absent", StringComparison.OrdinalIgnoreCase)
            && await db.QuranLessons.AnyAsync(x => x.EnrollmentId == enrollment.Id && x.LessonDate == date))
            return Conflict(new { error = "Attendance is already Present because a lesson was marked for this date." });
        var attendance = await db.QuranAttendance.FirstOrDefaultAsync(x => x.EnrollmentId == enrollment.Id && x.AttendanceDate == date);
        if (attendance is null)
        {
            attendance = new QuranAttendance { EnrollmentId = enrollment.Id, StudentId = request.StudentId, TeacherId = teacherId, AttendanceDate = date, CreatedAt = DateTime.UtcNow };
            db.QuranAttendance.Add(attendance);
        }
        attendance.LessonId = request.LessonId; attendance.Status = validStatuses.First(x => x.Equals(request.Status, StringComparison.OrdinalIgnoreCase)); attendance.Notes = request.Notes;
        await db.SaveChangesAsync();
        return Ok(attendance);
    }

    // Alim aaj ki apni classes ek ya mutadid students ke liye cancel kar sakta hai.
    [HttpPost("attendance/alim-absence")]
    public async Task<IActionResult> MarkAlimAbsence(QuranAlimAbsenceRequest request, [FromQuery] int teacherId)
    {
        if (!await IsTeacher(teacherId)) return StatusCode(403, new { error = "Only Quran teachers can mark their absence." });
        if (request.StudentIds.Count == 0 && request.EnrollmentIds.Count == 0) return BadRequest(new { error = "Select at least one student." });

        var date = DateOnly.TryParse(request.AttendanceDate, out var parsedDate) ? parsedDate : DateOnly.FromDateTime(PakistanNow());
        var updated = new List<QuranAttendance>();

        var selectedEnrollments = request.EnrollmentIds.Count > 0
            ? await db.QuranEnrollments.Where(x => request.EnrollmentIds.Contains(x.Id) && x.TeacherId == teacherId && x.IsActive && x.Status == "accepted").Select(x => new { x.Id, x.StudentId }).ToListAsync()
            : (await Task.WhenAll(request.StudentIds.Distinct().Select(async studentId =>
            {
                var item = await FindEnrollment(studentId, teacherId);
                return item is null ? null : new { item.Id, item.StudentId };
            }))).Where(x => x is not null).Select(x => x!).ToList();

        foreach (var selected in selectedEnrollments)
        {
            var enrollment = await db.QuranEnrollments.FirstOrDefaultAsync(x => x.Id == selected.Id);
            if (enrollment is null) continue;
            var studentId = selected.StudentId;
            if (await db.QuranLessons.AnyAsync(x => x.EnrollmentId == enrollment.Id && x.LessonDate == date)) continue;

            var attendance = await db.QuranAttendance.FirstOrDefaultAsync(x => x.EnrollmentId == enrollment.Id && x.AttendanceDate == date);
            if (attendance is null)
            {
                attendance = new QuranAttendance
                {
                    EnrollmentId = enrollment.Id,
                    StudentId = studentId,
                    TeacherId = teacherId,
                    AttendanceDate = date,
                    CreatedAt = DateTime.UtcNow
                };
                db.QuranAttendance.Add(attendance);
            }

            attendance.Status = "Cancelled";
            attendance.Notes = string.IsNullOrWhiteSpace(request.Notes)
                ? "Alim absent today. Quran class cancelled."
                : request.Notes.Trim();
            updated.Add(attendance);
        }

        await db.SaveChangesAsync();
        return Ok(new { date = date.ToString("yyyy-MM-dd"), cancelledCount = updated.Count });
    }

    // Student apni aaj ki class pehle se cancel/absent mark kar sakta hai.
    [HttpPost("attendance/student-absence")]
    public async Task<IActionResult> MarkStudentAbsence(QuranStudentAbsenceRequest request, [FromQuery] int studentId)
    {
        if (request.StudentId != studentId) return BadRequest(new { error = "Invalid student." });
        var enrollment = await FindEnrollment(studentId, null);
        if (enrollment is null) return BadRequest(new { error = "No accepted Quran class found." });

        var date = DateOnly.TryParse(request.AttendanceDate, out var parsedDate) ? parsedDate : DateOnly.FromDateTime(PakistanNow());
        if (await db.QuranLessons.AnyAsync(x => x.EnrollmentId == enrollment.Id && x.LessonDate == date))
            return Conflict(new { error = "This class is already marked Present because a lesson was recorded." });
        var attendance = await db.QuranAttendance.FirstOrDefaultAsync(x => x.EnrollmentId == enrollment.Id && x.AttendanceDate == date);
        if (attendance is null)
        {
            attendance = new QuranAttendance
            {
                EnrollmentId = enrollment.Id,
                StudentId = studentId,
                TeacherId = enrollment.TeacherId,
                AttendanceDate = date,
                CreatedAt = DateTime.UtcNow
            };
            db.QuranAttendance.Add(attendance);
        }

        attendance.Status = "Cancelled";
        attendance.Notes = string.IsNullOrWhiteSpace(request.Notes)
            ? "Student absent today. Quran class cancelled."
            : request.Notes.Trim();
        await db.SaveChangesAsync();

        return Ok(new { date = date.ToString("yyyy-MM-dd"), attendanceId = attendance.Id });
    }

    // Student ka summary progress calculate karta hai.
    [HttpGet("progress/{studentId:int}")]
    public async Task<IActionResult> GetProgress(int studentId, [FromQuery] int? teacherId, [FromQuery] int? enrollmentId)
    {
        var enrollment = await FindEnrollment(studentId, teacherId, enrollmentId);
        if (enrollment is null) return NotFound(new { error = "Quran enrollment not found." });
        var lessons = await db.QuranLessons.AsNoTracking().Where(x => x.EnrollmentId == enrollment.Id).OrderByDescending(x => x.LessonDate).ToListAsync();
        var attendance = await db.QuranAttendance.AsNoTracking().Where(x => x.EnrollmentId == enrollment.Id).ToListAsync();
        return Ok(new
        {
            studentId, teacherId = enrollment.TeacherId, totalLessons = lessons.Count,
            completedLessons = lessons.Count(x => x.Status.Equals("Completed", StringComparison.OrdinalIgnoreCase)),
            currentLesson = lessons.FirstOrDefault(x => !x.Status.Equals("Completed", StringComparison.OrdinalIgnoreCase)),
            previousLessons = lessons.Where(x => x.Status.Equals("Completed", StringComparison.OrdinalIgnoreCase)).ToList(),
            attendancePresent = attendance.Count(x => x.Status.Equals("Present", StringComparison.OrdinalIgnoreCase) || x.Status.Equals("Late", StringComparison.OrdinalIgnoreCase)),
            attendanceTotal = attendance.Count,
            attendancePresentOnly = attendance.Count(x => x.Status.Equals("Present", StringComparison.OrdinalIgnoreCase)),
            attendanceAbsent = attendance.Count(x => x.Status.Equals("Absent", StringComparison.OrdinalIgnoreCase)),
            attendanceLate = attendance.Count(x => x.Status.Equals("Late", StringComparison.OrdinalIgnoreCase)),
            scheduleDay = enrollment.ScheduleDay, scheduleTime = enrollment.ScheduleTime?.ToString("HH:mm"), teacherName = await db.Users.Where(x => x.Id == enrollment.TeacherId).Select(x => x.FullName).FirstOrDefaultAsync(), recentLessons = lessons.Take(10)
        });
    }

    // Student aur teacher ka valid active enrollment find karta hai.
    private async Task<QuranEnrollment?> FindEnrollment(int studentId, int? teacherId, int? enrollmentId = null)
    {
        var today = DateOnly.FromDateTime(PakistanNow());
        var query = db.QuranEnrollments.Where(x => x.StudentId == studentId && x.IsActive && x.Status == "accepted");
        if (enrollmentId.HasValue) query = query.Where(x => x.Id == enrollmentId.Value);
        if (teacherId.HasValue) query = query.Where(x => (x.TeacherId == teacherId.Value && !db.QuranClassDelegations.Any(d => d.EnrollmentId == x.Id && d.Status == "approved" && !d.IsPermanent && d.StartsOn <= today && (d.EndsOn == null || d.EndsOn >= today))) || db.QuranClassDelegations.Any(d => d.EnrollmentId == x.Id && d.SubstituteAlimId == teacherId.Value && d.Status == "approved" && !d.IsPermanent && d.StartsOn <= today && (d.EndsOn == null || d.EndsOn >= today)));
        return await query.FirstOrDefaultAsync();
    }

    private async Task<bool> HasScheduleConflict(int teacherId, int excludedEnrollmentId, List<QuranScheduleDayDto> proposedDays)
    {
        var existingClasses = await db.QuranEnrollmentScheduleDays.AsNoTracking()
            .Where(x => x.EnrollmentId != excludedEnrollmentId && x.Enrollment!.TeacherId == teacherId && x.Enrollment.IsActive && x.Enrollment.Status == "accepted" && x.ScheduleTime.HasValue)
            .Select(x => new { x.DayOfWeek, scheduleTime = x.ScheduleTime!.Value })
            .ToListAsync();

        var now = PakistanNow();
        var appointments = await db.Appointments.AsNoTracking()
            .Where(x => x.ServiceRequest!.AlimId == teacherId && (x.Status == "scheduled" || x.Status == "in_progress"))
            .Select(x => new { x.ScheduledAt, duration = x.DurationMinutes ?? x.ServiceRequest!.Service!.DurationMinutes ?? 60 })
            .ToListAsync();
        var pendingServices = await db.ServiceRequests.AsNoTracking()
            .Where(x => x.AlimId == teacherId && x.Status == "pending" && x.RequestDate.HasValue && x.RequestTime.HasValue && !db.Appointments.Any(a => a.ServiceRequestId == x.Id))
            .Select(x => new { x.RequestDate, x.RequestTime, duration = x.Service!.DurationMinutes ?? 60 })
            .ToListAsync();

        foreach (var day in proposedDays)
        {
            if (!TimeOnly.TryParse(day.ScheduleTime, out var classTime)) continue;
            var classStart = classTime.ToTimeSpan();
            var classEnd = classStart.Add(TimeSpan.FromHours(1));
            foreach (var other in existingClasses.Where(x => x.DayOfWeek == day.DayOfWeek))
            {
                var otherStart = other.scheduleTime.ToTimeSpan();
                if (classStart < otherStart.Add(TimeSpan.FromHours(1)) && classEnd > otherStart) return true;
            }
            if (appointments.Any(x => x.ScheduledAt > now && (byte)x.ScheduledAt.DayOfWeek == day.DayOfWeek && classStart < x.ScheduledAt.TimeOfDay.Add(TimeSpan.FromMinutes(x.duration)) && classEnd > x.ScheduledAt.TimeOfDay)) return true;
            if (pendingServices.Any(x =>
            {
                var serviceStart = x.RequestDate!.Value.ToDateTime(x.RequestTime!.Value);
                return serviceStart > now && (byte)serviceStart.DayOfWeek == day.DayOfWeek && classStart < serviceStart.TimeOfDay.Add(TimeSpan.FromMinutes(x.duration)) && classEnd > serviceStart.TimeOfDay;
            })) return true;
        }
        return false;
    }

    private async Task<List<LessonSubmissionWindow>> GetRecentLessonWindowsAsync(QuranEnrollment enrollment, DateTime now)
    {
        var today = DateOnly.FromDateTime(now);
        var dates = new[] { today.AddDays(-1), today };
        var weekdays = dates.Select(date => (byte)date.DayOfWeek).ToArray();
        var savedDays = await db.QuranEnrollmentScheduleDays.AsNoTracking()
            .Where(x => x.EnrollmentId == enrollment.Id && weekdays.Contains(x.DayOfWeek))
            .ToListAsync();

        var windows = new List<LessonSubmissionWindow>();
        foreach (var date in dates)
        {
            var weekday = (byte)date.DayOfWeek;
            var saved = savedDays.FirstOrDefault(x => x.DayOfWeek == weekday);
            if (saved is null && enrollment.ScheduleDay != weekday) continue;
            var scheduledTime = saved?.ScheduleTime ?? enrollment.ScheduleTime ?? TimeOnly.MinValue;
            var startsAt = date.ToDateTime(scheduledTime);
            var deadline = date.AddDays(1).ToDateTime(TimeOnly.MinValue);
            windows.Add(new LessonSubmissionWindow(date, startsAt, deadline));
        }
        return windows;
    }

    private sealed record LessonSubmissionWindow(DateOnly LessonDate, DateTime StartsAt, DateTime Deadline);

    // Confirm karta hai ke user active Quran teacher hai.
    private Task<bool> IsTeacher(int id) => db.Users.AnyAsync(x => x.Id == id && x.Role == "alim" && x.IsActive && db.AlimServices.Any(a => a.AlimUserId == id && db.Services.Any(s => s.Id == a.ServiceId && s.IsActive && s.Name == "Quran Tutor")));

    private sealed record QuranPrayerTime(string Name, string Time, string EndTime);

    private static List<QuranPrayerTime> GetQuranPrayerTimes(AlimProfile profile)
    {
        var times = new (string Name, TimeOnly? Start, TimeOnly? End)[]
        {
            ("Fajr", profile.FajrTime, profile.FajrEndTime), ("Dhuhr", profile.DhuhrTime, profile.DhuhrEndTime),
            ("Jummah", profile.JummahTime, profile.JummahEndTime), ("Asr", profile.AsrTime, profile.AsrEndTime), ("Maghrib", profile.MaghribTime, profile.MaghribEndTime),
            ("Isha", profile.IshaTime, profile.IshaEndTime)
        };
        return times.Where(item => item.Start.HasValue)
            .Select(item => new QuranPrayerTime(item.Name, item.Start!.Value.ToString("HH:mm"), (item.End ?? item.Start.Value.AddHours(1)).ToString("HH:mm")))
            .ToList();
    }

    private static bool HasUpcomingOneTimeBlock(int alimId, byte weekday, TimeOnly slotStart, TimeOnly slotEnd, DateTime now, IReadOnlyCollection<(int AlimId, DateTime Start, DateTime End)> blocks)
    {
        var lastDay = now.Date.AddDays(31);
        for (var date = now.Date; date <= lastDay; date = date.AddDays(1))
        {
            if ((byte)date.DayOfWeek != weekday) continue;
            var startsAt = date.Add(slotStart.ToTimeSpan());
            if (startsAt < now) continue;
            var endsAt = date.Add(slotEnd.ToTimeSpan());
            if (endsAt <= startsAt) endsAt = endsAt.AddDays(1);
            if (blocks.Any(block => block.AlimId == alimId && block.Start < endsAt && block.End > startsAt)) return true;
        }
        return false;
    }

    // Haversine formula se do coordinates ke darmiyan kilometers calculate karta hai.
    private static string NormalizeFiqh(string? fiqh)
    {
        return string.IsNullOrWhiteSpace(fiqh) ? "Hanafi" : fiqh.Trim();
    }

    private static double CalculateDistanceKm(double latitude1, double longitude1, double latitude2, double longitude2)
    {
        const double earthRadiusKm = 6371;
        var latitudeDelta = (latitude2 - latitude1) * Math.PI / 180;
        var longitudeDelta = (longitude2 - longitude1) * Math.PI / 180;
        var a = Math.Sin(latitudeDelta / 2) * Math.Sin(latitudeDelta / 2) + Math.Cos(latitude1 * Math.PI / 180) * Math.Cos(latitude2 * Math.PI / 180) * Math.Sin(longitudeDelta / 2) * Math.Sin(longitudeDelta / 2);
        return earthRadiusKm * 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
    }
}
