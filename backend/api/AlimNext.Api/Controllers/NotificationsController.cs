using AlimNext.Api.Data;
using AlimNext.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimNext.Api.Controllers;

[ApiController]
[Route("api/notifications")]
public class NotificationsController(AlimNextDbContext db) : ControllerBase
{
    public sealed record NotificationItem(string Id, string Title, string Message, DateTime CreatedAt, string Href, string? ActionLabel = null);

    [HttpGet]
    public async Task<IActionResult> Get([FromQuery] int userId)
    {
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(x => x.Id == userId && x.IsActive);
        if (user is null) return NotFound(new { error = "User not found." });

        var now = PakistanNow();
        var since = now.AddDays(-90);
        var items = new List<NotificationItem>();
        void Add(string id, string title, string message, DateTime at, string href, string? action = null)
            => items.Add(new NotificationItem(id, title, message, at, href, action));

        if (user.Role == "customer")
        {
            var offeredWaitlist = await db.ServiceWaitlistEntries.AsNoTracking().Include(x => x.Service).Include(x => x.MatchedAlim)
                .Where(x => x.CustomerId == userId && x.Status == "offered").ToListAsync();
            foreach (var entry in offeredWaitlist)
                Add($"waitlist:{entry.Id}:alim-offered", "Alim available for your service", $"{entry.MatchedAlim?.FullName ?? "An Alim"} can provide your {entry.Service?.Name ?? "requested service"}.", entry.ClosedAtUtc ?? entry.CreatedAtUtc, "/customer-dashboard/waitlist", "View Alim");

            var requests = await db.ServiceRequests.AsNoTracking().Include(x => x.Service).Include(x => x.Alim)
                .Where(x => x.CustomerId == userId && (x.Status == "pending" || x.CreatedAt >= since || (x.UpdatedAt ?? x.CreatedAt) >= since)).ToListAsync();
            foreach (var request in requests)
            {
                var service = request.Service?.Name ?? "Service";
                Add($"service-request:{request.Id}:sent", "Request sent", $"Your {service} request has been sent.", request.CreatedAt, "/customer-dashboard/appointments");
                var status = request.Status.ToLowerInvariant();
                if (status is "accepted" or "confirmed") Add($"service-request:{request.Id}:{status}", "Request accepted", $"{request.Alim?.FullName ?? "The Alim"} accepted your {service} request.", request.UpdatedAt ?? request.CreatedAt, "/customer-dashboard/appointments");
                else if (status == "rejected") Add($"service-request:{request.Id}:rejected", "Request declined", $"Your {service} request was declined.", request.UpdatedAt ?? request.CreatedAt, "/customer-dashboard/appointments");
                else if (status == "cancelled")
                {
                    var customerCancelled = request.Notes?.StartsWith("Customer cancelled", StringComparison.OrdinalIgnoreCase) == true;
                    var reason = request.Notes?.Split("Reason:", 2, StringSplitOptions.TrimEntries).LastOrDefault();
                    var backupHref = request.ServiceId.HasValue
                        ? $"/customer-dashboard/service/{request.ServiceId.Value}/nearby-alims?{BuildBackupQuery(request.Fiqh, request.Location, request.RequestDate, request.RequestTime, request.AlimId, request.Latitude, request.Longitude)}"
                        : "/customer-dashboard/services";
                    var message = customerCancelled
                        ? $"You cancelled your {service} request. Reason: {reason ?? "Not provided"}."
                        : $"{request.Alim?.FullName ?? "Your Alim"} cancelled your {service} request. Reason: {reason ?? "Not provided"}. You can choose a backup Alim.";
                    Add($"service-request:{request.Id}:cancelled", customerCancelled ? "Service cancellation confirmed" : "Alim cancelled your service", message, request.UpdatedAt ?? request.CreatedAt, customerCancelled ? "/customer-dashboard/appointments" : backupHref, customerCancelled ? null : "Find backup Alim");
                }
                else if (status == "unavailable") Add($"service-request:{request.Id}:unavailable", $"{service} time slot unavailable", $"The requested time is no longer available because another Alim accepted a booking. Please choose another Alim or time.", request.UpdatedAt ?? request.CreatedAt, "/customer-dashboard/services", "Find another Alim");
                else if (status == "pending" && request.CreatedAt <= now.AddMinutes(-30) && request.ServiceId.HasValue)
                    Add($"service-request:{request.Id}:no-response-backup", "No response from Alim", $"Your {service} request has been waiting for 30 minutes. Available backup Aalims are ready to view.", request.CreatedAt.AddMinutes(30), $"/customer-dashboard/service/{request.ServiceId.Value}/nearby-alims?{BuildBackupQuery(request.Fiqh, request.Location, request.RequestDate, request.RequestTime, request.AlimId, request.Latitude, request.Longitude)}", "Find backup Alim");
            }

            // Appointment cancellation is also surfaced if an older API build updated the appointment
            // but did not synchronize the linked service-request status.
            var cancelledAppointments = await db.Appointments.AsNoTracking()
                .Include(x => x.ServiceRequest).ThenInclude(x => x!.Service)
                .Include(x => x.ServiceRequest).ThenInclude(x => x!.Alim)
                .Where(x => x.Status == "cancelled" && x.ServiceRequest!.CustomerId == userId && x.ServiceRequest.Status != "cancelled")
                .ToListAsync();
            foreach (var appointment in cancelledAppointments)
            {
                var request = appointment.ServiceRequest!;
                var service = request.Service?.Name ?? "service";
                var backupHref = request.ServiceId.HasValue
                    ? $"/customer-dashboard/service/{request.ServiceId.Value}/nearby-alims?{BuildBackupQuery(request.Fiqh, request.Location, request.RequestDate, request.RequestTime, request.AlimId, request.Latitude, request.Longitude)}"
                    : "/customer-dashboard/services";
                Add($"appointment:{appointment.Id}:cancelled", "Alim cancelled your service", $"{request.Alim?.FullName ?? "Your Alim"} can no longer provide your {service}. Choose an available backup Alim.", appointment.UpdatedAt ?? appointment.CreatedAt, backupHref, "Find backup Alim");
            }

            var serviceDelegations = await db.ServiceDelegations.AsNoTracking().Include(x => x.ServiceRequest).ThenInclude(x => x!.Service)
                .Include(x => x.SubstituteAlim).Where(x => x.CustomerId == userId && (x.Status == "pending_customer" || x.UpdatedAt >= since)).ToListAsync();
            foreach (var delegation in serviceDelegations)
            {
                var service = delegation.ServiceRequest?.Service?.Name ?? "service";
                if (delegation.Status == "pending_customer")
                    Add($"service-delegation:{delegation.Id}:approve", "Alim requested a delegation", $"Approve or reject {delegation.SubstituteAlim?.FullName ?? "the substitute Alim"} for your {service} appointment.", delegation.CreatedAt, "/customer-dashboard/appointments", "Approve / Reject delegation");
                else if (delegation.Status == "approved")
                    Add($"service-delegation:{delegation.Id}:approved", "Substitute Alim confirmed", $"{delegation.SubstituteAlim?.FullName ?? "A substitute Alim"} is confirmed. Your appointment schedule has been updated.", delegation.CustomerRespondedAt ?? delegation.UpdatedAt, "/customer-dashboard/appointments");
                else if (delegation.Status == "rejected")
                    Add($"service-delegation:{delegation.Id}:rejected", "Delegation unavailable", delegation.CustomerRespondedAt.HasValue ? "You declined the proposed substitute Alim. Your original appointment remains with your Alim." : $"{delegation.SubstituteAlim?.FullName ?? "The proposed substitute Alim"} declined the {service} delegation. Contact your Alim to arrange another option.", delegation.CustomerRespondedAt ?? delegation.UpdatedAt, "/customer-dashboard/appointments");
            }

            var classDelegations = await db.QuranClassDelegations.AsNoTracking().Include(x => x.Enrollment).ThenInclude(x => x!.Teacher)
                .Where(x => x.Enrollment!.StudentId == userId && (x.Status == "pending_customer" || x.UpdatedAt >= since)).ToListAsync();
            var substituteIds = classDelegations.Select(x => x.SubstituteAlimId).Distinct().ToList();
            var substituteNames = await db.Users.AsNoTracking().Where(x => substituteIds.Contains(x.Id)).ToDictionaryAsync(x => x.Id, x => x.FullName);
            foreach (var delegation in classDelegations)
            {
                if (delegation.Status == "pending_customer")
                    Add($"quran-delegation:{delegation.Id}:approve", "Quran teacher requested a substitute", $"Approve or reject the proposed substitute teacher for your Quran classes.", delegation.CreatedAt, "/customer-dashboard/quran-progress", "Approve / Reject delegation");
                else if (delegation.Status == "approved")
                    Add($"quran-delegation:{delegation.Id}:approved", "Quran teacher confirmed", $"{substituteNames.GetValueOrDefault(delegation.SubstituteAlimId, "A substitute teacher")} is confirmed. Your class schedule has been updated.", delegation.UpdatedAt, "/customer-dashboard/quran-progress");
                else if (delegation.Status == "rejected")
                    Add($"quran-delegation:{delegation.Id}:rejected", "Quran class delegation unavailable", "The proposed substitute teacher declined the Quran class delegation. Your current class teacher remains assigned.", delegation.UpdatedAt, "/customer-dashboard/quran-progress");
            }

            var enrollments = await db.QuranEnrollments.AsNoTracking().Include(x => x.Teacher)
                .Where(x => x.StudentId == userId && (x.CreatedAt >= since || (x.UpdatedAt ?? x.CreatedAt) >= since)).ToListAsync();
            foreach (var enrollment in enrollments)
            {
                if (enrollment.Status == "accepted") Add($"quran-enrollment:{enrollment.Id}:accepted", "Quran enrollment accepted", $"{enrollment.Teacher?.FullName ?? "Your Quran teacher"} accepted your enrollment request.", enrollment.UpdatedAt ?? enrollment.CreatedAt, "/customer-dashboard/quran-progress");
                else if (enrollment.Status == "rejected") Add($"quran-enrollment:{enrollment.Id}:rejected", "Quran enrollment declined", $"{enrollment.Teacher?.FullName ?? "The Quran teacher"} declined your enrollment request.", enrollment.UpdatedAt ?? enrollment.CreatedAt, "/customer-dashboard/quran-classes");
            }

            var scheduleChanges = await db.QuranScheduleChangeRequests.AsNoTracking().Include(x => x.Enrollment).ThenInclude(x => x!.Teacher)
                .Where(x => x.Enrollment!.StudentId == userId && (x.RequestedAt >= since || (x.RespondedAt ?? x.RequestedAt) >= since)).ToListAsync();
            foreach (var change in scheduleChanges)
            {
                if (change.Status == "Approved") Add($"quran-schedule:{change.Id}:approved", "Quran schedule updated", $"{change.Enrollment?.Teacher?.FullName ?? "Your Quran teacher"} approved your schedule change.", change.RespondedAt ?? change.RequestedAt, "/customer-dashboard/quran-progress");
                else if (change.Status == "Rejected") Add($"quran-schedule:{change.Id}:rejected", "Quran schedule change declined", $"{change.Enrollment?.Teacher?.FullName ?? "Your Quran teacher"} declined your schedule change.", change.RespondedAt ?? change.RequestedAt, "/customer-dashboard/quran-progress");
            }

            var today = DateOnly.FromDateTime(now);
            var cancelledClasses = await db.QuranAttendance.AsNoTracking()
                .Include(x => x.Enrollment)!
                .ThenInclude(x => x!.Teacher)
                .Where(x => x.StudentId == userId && x.Status == "Cancelled" && x.AttendanceDate >= today)
                .OrderByDescending(x => x.AttendanceDate)
                .ToListAsync();
            foreach (var cancelled in cancelledClasses)
            {
                var teacherName = cancelled.Enrollment?.Teacher?.FullName ?? "Your Quran Alim";
                var dateText = cancelled.AttendanceDate == today ? "today" : $"on {cancelled.AttendanceDate:dd MMM yyyy}";
                Add($"quran-alim-absence:{cancelled.Id}", "Quran class cancelled", $"{teacherName} is absent {dateText}. Your Quran class is not being held.", cancelled.CreatedAt, "/customer-dashboard/quran-progress", "View learning report");
            }

            var alimFeedback = await db.Reviews.AsNoTracking().Include(x => x.Reviewer)
                .Where(x => x.RevieweeId == userId && x.Reviewer != null && x.Reviewer.Role == "alim" && x.CreatedAt >= since)
                .ToListAsync();
            foreach (var review in alimFeedback)
                Add($"review:{review.Id}:received", "You received Alim feedback", $"{review.Reviewer?.FullName ?? "Your Alim"} left feedback about your appointment.", review.CreatedAt, "/customer-dashboard/appointments", "View feedback");

            var appointments = await db.Appointments.AsNoTracking().Include(x => x.ServiceRequest).ThenInclude(x => x!.Service)
                .Include(x => x.ServiceRequest).ThenInclude(x => x!.Alim)
                .Where(x => x.ServiceRequest!.CustomerId == userId).ToListAsync();
            var appointmentIds = appointments.Select(x => x.Id).ToList();
            var reviewed = await db.Reviews.AsNoTracking().Where(x => appointmentIds.Contains(x.AppointmentId ?? 0) && x.ReviewerId == userId).Select(x => x.AppointmentId!.Value).ToListAsync();
            foreach (var appointment in appointments)
            {
                var request = appointment.ServiceRequest!;
                var service = request.Service?.Name ?? "appointment";
                AddAppointmentReminders(Add, appointment, $"Your {service} with {request.Alim?.FullName ?? "the Alim"}", "/customer-dashboard/appointments", now, user.NotifyReminders, user.Reminder24HoursBefore, user.Reminder1HourBefore);
                if (appointment.Status == "completed")
                    Add($"appointment:{appointment.Id}:completed", $"{service} service completed", $"Your appointment with {request.Alim?.FullName ?? "the Alim"} is complete.", appointment.UpdatedAt ?? appointment.ScheduledAt, "/customer-dashboard/appointments");
                if (appointment.Status == "completed" && !reviewed.Contains(appointment.Id))
                    Add($"appointment:{appointment.Id}:review", "Please rate and review", $"Your {service} appointment is complete. Share your experience.", appointment.UpdatedAt ?? appointment.ScheduledAt, "/customer-dashboard/appointments", "Rate / Review");
            }

            foreach (var recommendation in appointments.Where(x => x.Status == "completed" && x.ScheduledAt <= now.AddMonths(-2))
                         .GroupBy(x => $"{x.ServiceRequest?.ServiceId}:{x.ServiceRequest?.AlimId}").Select(g => g.OrderByDescending(x => x.ScheduledAt).First()))
            {
                var request = recommendation.ServiceRequest!;
                if (!await db.ServiceRequests.AnyAsync(x => x.CustomerId == userId && x.ServiceId == request.ServiceId && x.AlimId == request.AlimId && x.CreatedAt > recommendation.ScheduledAt))
                {
                    var href = request.ServiceId.HasValue && request.AlimId.HasValue
                        ? $"/customer-dashboard/service/{request.ServiceId.Value}?fiqh={Uri.EscapeDataString(request.Fiqh ?? "Hanafi")}&alimId={request.AlimId.Value}"
                        : "/customer-dashboard/services";
                    Add($"appointment:{recommendation.Id}:book-again", "Book again", $"It has been two months since your {request.Service?.Name ?? "service"} with {request.Alim?.FullName ?? "the Alim"}.", recommendation.ScheduledAt.AddMonths(2), href, "Book again");
                }
            }

            var acceptedEnrollmentIds = await db.QuranEnrollments.AsNoTracking()
                .Where(x => x.StudentId == userId && x.Status == "accepted" && x.IsActive)
                .Select(x => x.Id).ToListAsync();
            await AddQuranClassReminders(Add, acceptedEnrollmentIds, "Your Quran class", "/customer-dashboard/quran-progress", now, user.NotifyReminders, user.Reminder24HoursBefore, user.Reminder1HourBefore);
            await AddQuranActivityNotifications(Add, acceptedEnrollmentIds, true, now);
        }

        else if (user.Role == "alim")
        {
            var requests = await db.ServiceRequests.AsNoTracking().Include(x => x.Customer).Include(x => x.Service)
                .Where(x => x.AlimId == userId && (x.Status == "pending" || x.CreatedAt >= since || (x.UpdatedAt ?? x.CreatedAt) >= since)).ToListAsync();
            foreach (var request in requests)
            {
                var service = request.Service?.Name ?? "service";
                if (request.Status == "pending" && request.ParentRequestId is null)
                    Add($"service-request:{request.Id}:new", "New service request", $"{request.Customer?.FullName ?? "A customer"} requested {service}.", request.CreatedAt, "/alim-dashboard/new-requests", "Review request");
                else if (request.Status == "accepted")
                    Add($"service-request:{request.Id}:accepted-by-alim", $"{service} request accepted", $"You accepted {request.Customer?.FullName ?? "the customer's"} {service} request. The appointment is scheduled.", request.UpdatedAt ?? request.CreatedAt, "/alim-dashboard/my-appointments");
                else if (request.Status == "rejected")
                    Add($"service-request:{request.Id}:rejected-by-alim", $"{service} request declined", $"You declined {request.Customer?.FullName ?? "the customer's"} {service} request.", request.UpdatedAt ?? request.CreatedAt, "/alim-dashboard/new-requests");
                else if (request.Status == "cancelled")
                {
                    var reason = request.Notes?.Split("Reason:", 2, StringSplitOptions.TrimEntries).LastOrDefault();
                    Add($"service-request:{request.Id}:cancelled", "Customer cancelled service", $"{request.Customer?.FullName ?? "A customer"} cancelled the {service} appointment. Reason: {reason ?? "Not provided"}.", request.UpdatedAt ?? request.CreatedAt, "/alim-dashboard/my-appointments");
                }
                else if (request.Status == "unavailable")
                    Add($"service-request:{request.Id}:unavailable", $"{service} request no longer available", "Another Alim accepted this time slot, so this request was closed.", request.UpdatedAt ?? request.CreatedAt, "/alim-dashboard/new-requests");
            }

            var delegations = await db.ServiceDelegations.AsNoTracking().Include(x => x.OriginalAlim).Include(x => x.Customer).Include(x => x.ServiceRequest).ThenInclude(x => x!.Service)
                .Where(x => (x.SubstituteAlimId == userId && x.Status == "pending_substitute") || ((x.SubstituteAlimId == userId || x.OriginalAlimId == userId) && x.UpdatedAt >= since)).ToListAsync();
            foreach (var delegation in delegations)
            {
                var service = delegation.ServiceRequest?.Service?.Name ?? "service";
                if (delegation.SubstituteAlimId == userId && delegation.Status == "pending_substitute")
                    Add($"service-delegation:{delegation.Id}:incoming", "Delegation request", $"{delegation.OriginalAlim?.FullName ?? "Another Alim"} wants to delegate a {service} appointment to you.", delegation.CreatedAt, "/alim-dashboard/new-requests", "Accept / Reject");
                else if (delegation.OriginalAlimId == userId && delegation.Status == "pending_substitute")
                    Add($"service-delegation:{delegation.Id}:sent", $"{service} delegation request sent", $"You asked {delegation.SubstituteAlim?.FullName ?? "another Alim"} to take over this appointment. Waiting for their response.", delegation.CreatedAt, "/alim-dashboard/my-appointments");
                else if (delegation.OriginalAlimId == userId && delegation.Status == "pending_customer")
                    Add($"service-delegation:{delegation.Id}:substitute-accepted", $"{service} service delegation accepted by substitute", $"{delegation.SubstituteAlim?.FullName ?? "The substitute Alim"} accepted your {service} delegation. Waiting for the customer to approve the schedule change.", delegation.SubstituteRespondedAt ?? delegation.UpdatedAt, "/alim-dashboard/my-appointments");
                else if (delegation.OriginalAlimId == userId && delegation.Status == "approved")
                    Add($"service-delegation:{delegation.Id}:customer-approved", $"{service} delegation approved", $"{delegation.Customer?.FullName ?? "The customer"} approved {delegation.SubstituteAlim?.FullName ?? "the substitute Alim"}. The appointment is now assigned to the substitute.", delegation.CustomerRespondedAt ?? delegation.UpdatedAt, "/alim-dashboard/my-appointments");
                else if (delegation.OriginalAlimId == userId && delegation.Status == "rejected")
                    Add($"service-delegation:{delegation.Id}:rejected", "Service delegation declined", delegation.CustomerRespondedAt.HasValue ? $"The customer declined the substitute for your {service} appointment." : $"{delegation.SubstituteAlim?.FullName ?? "The substitute Alim"} declined your {service} delegation.", delegation.CustomerRespondedAt ?? delegation.SubstituteRespondedAt ?? delegation.UpdatedAt, "/alim-dashboard/my-appointments");
                else if (delegation.SubstituteAlimId == userId && delegation.Status is "approved" or "rejected")
                    Add($"service-delegation:{delegation.Id}:substitute-{delegation.Status}", delegation.Status == "approved" ? $"{service} delegation confirmed" : $"{service} delegation not approved", delegation.Status == "approved" ? $"The customer approved you for this {service} appointment." : "The delegation did not go ahead; the customer or original Alim declined it.", delegation.CustomerRespondedAt ?? delegation.UpdatedAt, "/alim-dashboard/my-appointments");
            }

            var quranRequests = await db.QuranEnrollments.AsNoTracking().Include(x => x.Student)
                .Where(x => x.TeacherId == userId && (x.Status == "pending" || x.CreatedAt >= since || (x.UpdatedAt ?? x.CreatedAt) >= since)).ToListAsync();
            foreach (var enrollment in quranRequests)
            {
                if (enrollment.Status == "pending") Add($"quran-enrollment:{enrollment.Id}:new", "New Quran class enrollment request", $"{enrollment.Student?.FullName ?? "A student"} requested to join your Quran classes.", enrollment.RequestedAt, "/alim-dashboard/tutoring/new-requests", "Review request");
                else if (enrollment.Status == "accepted") Add($"quran-enrollment:{enrollment.Id}:accepted-by-teacher", "Quran class enrollment accepted", $"You accepted {enrollment.Student?.FullName ?? "the student's"} Quran class enrollment request.", enrollment.UpdatedAt ?? enrollment.CreatedAt, "/alim-dashboard/tutoring");
                else if (enrollment.Status == "rejected") Add($"quran-enrollment:{enrollment.Id}:rejected-by-teacher", "Quran class enrollment declined", $"You declined {enrollment.Student?.FullName ?? "the student's"} Quran class enrollment request.", enrollment.UpdatedAt ?? enrollment.CreatedAt, "/alim-dashboard/tutoring/new-requests");
            }

            var changes = await db.QuranScheduleChangeRequests.AsNoTracking().Include(x => x.Enrollment).ThenInclude(x => x!.Student)
                .Where(x => x.Enrollment!.TeacherId == userId && (x.RequestedAt >= since || (x.RespondedAt ?? x.RequestedAt) >= since)).ToListAsync();
            foreach (var change in changes)
            {
                if (change.Status == "Pending") Add($"quran-schedule:{change.Id}:pending", "Quran class schedule change requested", $"{change.Enrollment?.Student?.FullName ?? "A student"} asked to change their Quran class schedule.", change.RequestedAt, "/alim-dashboard/tutoring/new-requests", "Approve / Reject");
                else if (change.Status == "Approved") Add($"quran-schedule:{change.Id}:approved-by-teacher", "Quran class schedule change approved", $"You approved {change.Enrollment?.Student?.FullName ?? "the student's"} schedule change.", change.RespondedAt ?? change.RequestedAt, "/alim-dashboard/tutoring");
                else if (change.Status == "Rejected") Add($"quran-schedule:{change.Id}:rejected-by-teacher", "Quran class schedule change rejected", $"You rejected {change.Enrollment?.Student?.FullName ?? "the student's"} schedule change.", change.RespondedAt ?? change.RequestedAt, "/alim-dashboard/tutoring");
            }

            var classDelegations = await db.QuranClassDelegations.AsNoTracking().Include(x => x.Enrollment).ThenInclude(x => x!.Teacher)
                .Where(x => (x.SubstituteAlimId == userId || x.OriginalAlimId == userId) && x.UpdatedAt >= since).ToListAsync();
            foreach (var delegation in classDelegations)
            {
                if (delegation.SubstituteAlimId == userId && delegation.Status == "pending_substitute")
                    Add($"quran-delegation:{delegation.Id}:incoming", "Quran class delegation request", $"{delegation.Enrollment?.Teacher?.FullName ?? "Another Alim"} wants to delegate a student to you.", delegation.CreatedAt, "/alim-dashboard/tutoring/delegations", "Accept / Reject");
                else if (delegation.OriginalAlimId == userId && delegation.Status == "pending_substitute")
                    Add($"quran-delegation:{delegation.Id}:sent", "Quran class delegation request sent", "You asked another Alim to cover this Quran class. Waiting for their response.", delegation.CreatedAt, "/alim-dashboard/tutoring/delegations");
                else if (delegation.OriginalAlimId == userId && delegation.Status == "pending_customer")
                    Add($"quran-delegation:{delegation.Id}:substitute-accepted", "Quran class delegation accepted by substitute", "The substitute Alim accepted your delegation. The student must approve the teacher and schedule update.", delegation.UpdatedAt, "/alim-dashboard/tutoring/delegations");
                else if (delegation.OriginalAlimId == userId && delegation.Status == "approved")
                    Add($"quran-delegation:{delegation.Id}:approved", "Quran class delegation approved", "The student approved the substitute teacher. The Quran class schedule has been updated.", delegation.UpdatedAt, "/alim-dashboard/tutoring/delegations");
                else if (delegation.OriginalAlimId == userId && delegation.Status == "rejected")
                    Add($"quran-delegation:{delegation.Id}:rejected", "Quran class delegation declined", "The substitute Alim or student declined the delegation. The existing teacher remains assigned.", delegation.UpdatedAt, "/alim-dashboard/tutoring/delegations");
                else if (delegation.SubstituteAlimId == userId && delegation.Status is "approved" or "rejected")
                    Add($"quran-delegation:{delegation.Id}:substitute-{delegation.Status}", delegation.Status == "approved" ? "Quran class delegation confirmed" : "Quran class delegation not approved", delegation.Status == "approved" ? "The student approved you as the Quran class substitute." : "The delegation did not go ahead; the original teacher or student declined it.", delegation.UpdatedAt, "/alim-dashboard/tutoring/delegations");
            }

            var appointments = await db.Appointments.AsNoTracking().Include(x => x.ServiceRequest).ThenInclude(x => x!.Service)
                .Where(x => x.ServiceRequest!.AlimId == userId).ToListAsync();
            foreach (var appointment in appointments)
            {
                AddAppointmentReminders(Add, appointment, $"Your {appointment.ServiceRequest?.Service?.Name ?? "service"} appointment", "/alim-dashboard/my-appointments", now, user.NotifyReminders, user.Reminder24HoursBefore, user.Reminder1HourBefore);
                if (appointment.Status == "completed")
                    Add($"appointment:{appointment.Id}:completed-by-alim", $"{appointment.ServiceRequest?.Service?.Name ?? "Service"} service completed", "The appointment has been marked complete.", appointment.UpdatedAt ?? appointment.ScheduledAt, "/alim-dashboard/history");
            }

            var reviews = await db.Reviews.AsNoTracking().Include(x => x.Reviewer)
                .Where(x => x.RevieweeId == userId && x.Reviewer != null && x.Reviewer.Role == "customer" && x.CreatedAt >= since).ToListAsync();
            foreach (var review in reviews)
                Add($"review:{review.Id}:received", "New customer review", $"{review.Reviewer?.FullName ?? "A customer"} left you a {review.Rating}-star review.", review.CreatedAt, "/alim-dashboard/reviews");

            var today = DateOnly.FromDateTime(now);
            var studentAbsences = await db.QuranAttendance.AsNoTracking()
                .Include(x => x.Enrollment)!.ThenInclude(x => x!.Student)
                .Where(x => x.TeacherId == userId && x.Status == "Cancelled" && x.AttendanceDate >= today && x.Notes != null && x.Notes.Contains("Student absent")
                    && db.QuranEnrollments.Any(enrollment => enrollment.Id == x.EnrollmentId && enrollment.TeacherId == userId))
                .OrderByDescending(x => x.AttendanceDate)
                .ToListAsync();
            foreach (var absence in studentAbsences)
            {
                var studentName = absence.Enrollment?.Student?.FullName ?? "A student";
                var dateText = absence.AttendanceDate == today ? "today" : $"on {absence.AttendanceDate:dd MMM yyyy}";
                Add($"quran-student-absence:{absence.Id}", "Student marked absent", $"{studentName} marked themselves absent {dateText}. The Quran class is cancelled.", absence.CreatedAt, "/alim-dashboard/tutoring/upcoming-classes", "View upcoming classes");
            }

            var ownEnrollmentIds = await db.QuranEnrollments.AsNoTracking()
                .Where(x => x.TeacherId == userId && x.Status == "accepted" && x.IsActive &&
                    !db.QuranClassDelegations.Any(d => d.EnrollmentId == x.Id && d.Status == "approved" && !d.IsPermanent && d.StartsOn <= today && (d.EndsOn == null || d.EndsOn >= today)))
                .Select(x => x.Id).ToListAsync();
            var substituteEnrollmentIds = await db.QuranClassDelegations.AsNoTracking()
                .Where(d => d.SubstituteAlimId == userId && d.Status == "approved" && !d.IsPermanent && d.StartsOn <= today && (d.EndsOn == null || d.EndsOn >= today))
                .Select(d => d.EnrollmentId).ToListAsync();
            var teacherEnrollmentIds = ownEnrollmentIds.Concat(substituteEnrollmentIds).Distinct().ToList();
            await AddQuranClassReminders(Add, teacherEnrollmentIds, "Upcoming Quran class", "/alim-dashboard/tutoring/upcoming-classes", now, user.NotifyReminders, user.Reminder24HoursBefore, user.Reminder1HourBefore);
            await AddQuranActivityNotifications(Add, teacherEnrollmentIds, false, now);
        }

        var rescheduleRequests = await db.AppointmentRescheduleRequests.AsNoTracking()
            .Include(x => x.Appointment).ThenInclude(x => x!.ServiceRequest).ThenInclude(x => x!.Service)
            .Include(x => x.RequestedByUser)
            .Where(x => (x.Appointment!.ServiceRequest!.CustomerId == userId || x.Appointment.ServiceRequest.AlimId == userId) && x.CreatedAtUtc >= since)
            .ToListAsync();
        foreach (var reschedule in rescheduleRequests)
        {
            var service = reschedule.Appointment?.ServiceRequest?.Service?.Name ?? "service";
            if (reschedule.Status == "pending" && reschedule.RequestedByUserId != userId)
            {
                Add($"reschedule:{reschedule.Id}:pending", "Schedule change request", $"{reschedule.RequestedByUser?.FullName ?? "The other person"} requested a new time for your {service} appointment.", reschedule.CreatedAtUtc, user.Role == "alim" ? "/alim-dashboard/reschedule-requests" : "/customer-dashboard/appointments", "Review request");
            }
            else if (reschedule.RequestedByUserId == userId && reschedule.Status is "accepted" or "rejected")
            {
                var accepted = reschedule.Status == "accepted";
                Add($"reschedule:{reschedule.Id}:{reschedule.Status}", accepted ? "Schedule updated" : "Schedule change declined", accepted ? $"Your {service} appointment time was changed and approved." : $"Your proposed time change for {service} was declined.", reschedule.RespondedAtUtc ?? reschedule.CreatedAtUtc, user.Role == "alim" ? "/alim-dashboard/my-appointments" : "/customer-dashboard/appointments");
            }
        }

        var unreadMessages = await db.ConversationMessages.AsNoTracking().Include(x => x.ServiceRequest).Include(x => x.Sender)
            .Where(x => x.ServiceRequest != null && (x.ServiceRequest.CustomerId == userId || x.ServiceRequest.AlimId == userId)
                && (x.ServiceRequest.Status == "accepted" || x.ServiceRequest.Status == "confirmed")
                && x.SenderId != userId && x.ReadAtUtc == null && x.CreatedAtUtc >= since)
            .GroupBy(x => new { x.ServiceRequestId, x.ServiceRequest!.Service!.Name, x.Sender!.FullName })
            .Select(group => new { group.Key.ServiceRequestId, group.Key.Name, group.Key.FullName, Latest = group.Max(x => x.CreatedAtUtc), Count = group.Count() }).ToListAsync();
        foreach (var message in unreadMessages)
            Add($"conversation:{message.ServiceRequestId}:unread:{message.Latest.Ticks}", $"New message from {message.FullName}", $"{message.FullName} sent you {message.Count} unread message(s) about {message.Name}.", message.Latest, user.Role == "alim" ? $"/alim-dashboard/messages?serviceRequestId={message.ServiceRequestId}" : $"/customer-dashboard/messages?serviceRequestId={message.ServiceRequestId}", "Open messages");

        var visibleItems = items.Where(item =>
        {
            // Direct appointment messages are always shown to the other participant,
            // regardless of the service-request notification preference.
            if (item.Id.StartsWith("conversation:", StringComparison.OrdinalIgnoreCase)) return true;
            if (item.Id.Contains("delegation", StringComparison.OrdinalIgnoreCase)) return user.NotifyDelegations;
            if (item.Id.StartsWith("quran-", StringComparison.OrdinalIgnoreCase)) return user.NotifyQuranUpdates;
            if (item.Id.StartsWith("review:", StringComparison.OrdinalIgnoreCase)) return user.NotifyReviews;
            if (item.Id.Contains(":reminder-", StringComparison.OrdinalIgnoreCase)) return user.NotifyReminders;
            return user.NotifyServiceUpdates;
        });
        return Ok(visibleItems.OrderByDescending(x => x.CreatedAt).Take(100));
    }

    private async Task AddQuranClassReminders(Action<string, string, string, DateTime, string, string?> add, IEnumerable<int> enrollmentIds, string label, string href, DateTime now, bool enabled, bool remind24Hours, bool remind1Hour)
    {
        if (!enabled) return;
        var ids = enrollmentIds.Distinct().ToList();
        if (ids.Count == 0) return;
        var schedule = await db.QuranEnrollmentScheduleDays.AsNoTracking().Where(x => ids.Contains(x.EnrollmentId) && x.ScheduleTime.HasValue)
            .Select(x => new { x.EnrollmentId, x.DayOfWeek, Time = x.ScheduleTime!.Value }).ToListAsync();
        foreach (var slot in schedule)
        {
            var dayDelta = ((int)slot.DayOfWeek - (int)now.DayOfWeek + 7) % 7;
            var start = now.Date.AddDays(dayDelta).Add(slot.Time.ToTimeSpan());
            if (dayDelta == 0)
                add($"quran-class:{slot.EnrollmentId}:today:{now:yyyyMMdd}", "Quran class today", $"Your Quran class is scheduled for today at {slot.Time:hh:mm tt}.", now, href, "View class");
            if (start <= now) start = start.AddDays(7);
            AddReminder(add, $"quran-class:{slot.EnrollmentId}:{slot.DayOfWeek}:{slot.Time:HHmm}:{start:yyyyMMdd}", label, start, href, now, remind24Hours, remind1Hour);
        }
    }

    private static string BuildBackupQuery(string? fiqh, string? location, DateOnly? requestDate, TimeOnly? requestTime, int? excludeAlimId, decimal? latitude, decimal? longitude)
    {
        var values = new Dictionary<string, string>
        {
            ["fiqh"] = fiqh ?? "",
            ["location"] = location ?? "",
            ["requestDate"] = requestDate?.ToString("yyyy-MM-dd") ?? "",
            ["requestTime"] = requestTime?.ToString("HH:mm") ?? "",
            ["excludeAlimId"] = excludeAlimId?.ToString() ?? "",
            ["latitude"] = latitude?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? "",
            ["longitude"] = longitude?.ToString(System.Globalization.CultureInfo.InvariantCulture) ?? ""
        };
        return string.Join("&", values.Select(item => $"{Uri.EscapeDataString(item.Key)}={Uri.EscapeDataString(item.Value)}"));
    }

    private async Task AddQuranActivityNotifications(Action<string, string, string, DateTime, string, string?> add, IEnumerable<int> enrollmentIds, bool forCustomer, DateTime now)
    {
        var ids = enrollmentIds.Distinct().ToList();
        if (ids.Count == 0) return;
        var cutoff = DateOnly.FromDateTime(now.AddDays(-90));
        var attendance = await db.QuranAttendance.AsNoTracking().Include(x => x.Enrollment).ThenInclude(x => x!.Student)
            .Include(x => x.Enrollment).ThenInclude(x => x!.Teacher)
            .Where(x => ids.Contains(x.EnrollmentId) && x.AttendanceDate >= cutoff)
            .ToListAsync();
        foreach (var record in attendance)
        {
            var date = record.AttendanceDate.ToString("ddd, dd MMM yyyy");
            var status = record.Status;
            var person = forCustomer ? record.Enrollment?.Teacher?.FullName ?? "your Quran teacher" : record.Enrollment?.Student?.FullName ?? "the student";
            if (status.Equals("Cancelled", StringComparison.OrdinalIgnoreCase))
            {
                var alimCancelled = record.Notes?.Contains("Alim absent", StringComparison.OrdinalIgnoreCase) == true;
                var title = forCustomer
                    ? alimCancelled ? "Quran class cancelled by Alim" : "Quran class cancelled"
                    : alimCancelled ? "Your Quran class cancellation is recorded" : "Student cancelled Quran class";
                var reason = string.IsNullOrWhiteSpace(record.Notes) ? "The class will not take place." : record.Notes.Trim();
                var cancellationMessage = forCustomer
                    ? $"Your Quran class with {person} on {date} was cancelled. {reason}"
                    : alimCancelled
                        ? $"Cancellation recorded for {person}'s Quran class on {date}. {reason}"
                        : $"{person} cancelled the Quran class on {date}. {reason}";
                add($"quran-class-cancelled:{record.Id}", title, cancellationMessage, record.CreatedAt, forCustomer ? "/customer-dashboard/quran-progress/attendance" : "/alim-dashboard/tutoring/attendance", "View class history");
                continue;
            }
            var message = forCustomer
                ? $"Your Quran class with {person} on {date} was marked {status}."
                : $"{person}'s Quran class on {date} was marked {status}.";
            add($"quran-attendance:{record.Id}:{status.ToLowerInvariant()}", $"Quran class attendance: {status}", message, record.CreatedAt, forCustomer ? "/customer-dashboard/quran-progress/attendance" : "/alim-dashboard/tutoring/attendance", "View attendance");
        }

        var sessions = await (from session in db.QuranLessonSessions.AsNoTracking()
                              join enrollment in db.QuranEnrollments.AsNoTracking() on session.EnrollmentId equals enrollment.Id
                              join studentRecord in db.Users.AsNoTracking() on enrollment.StudentId equals studentRecord.Id
                              where ids.Contains(session.EnrollmentId) && session.LessonDate >= cutoff
                              select new
                              {
                                  session.Id, session.EnrollmentId, session.LessonDate, session.SurahNumber,
                                  session.StartAyah, session.EndAyah, session.Status, session.CreatedAt,
                                  StudentName = studentRecord.FullName
                              }).ToListAsync();
        var surahNumbers = sessions.Select(x => (int)x.SurahNumber).Distinct().ToList();
        var rukus = await db.QuranRukus.AsNoTracking().Where(x => surahNumbers.Contains(x.SurahNumber))
            .Select(x => new { x.SurahNumber, x.Number, x.StartAyah, x.EndAyah }).ToListAsync();
        foreach (var session in sessions)
        {
            var surahName = session.SurahNumber == 1 ? "Fatiha" : session.SurahNumber == 2 ? "Baqarah" : $"Surah {session.SurahNumber}";
            var surahRukus = rukus.Where(x => x.SurahNumber == session.SurahNumber).ToList();
            var firstRuku = surahRukus.FirstOrDefault(x => x.StartAyah == session.StartAyah)?.Number;
            var lastRuku = surahRukus.LastOrDefault(x => x.EndAyah == session.EndAyah)?.Number;
            var lesson = $"Surah {surahName}" + (firstRuku.HasValue ? $" · Ruku {firstRuku}{(lastRuku.HasValue && lastRuku != firstRuku ? $"-{lastRuku}" : "")}" : " lesson");
            var date = session.LessonDate.ToString("ddd, dd MMM yyyy");
            var student = session.StudentName;
            var status = session.Status;
            var title = status.Equals("Completed", StringComparison.OrdinalIgnoreCase) ? "Quran lesson completed" : "Quran lesson marked in progress";
            var message = forCustomer
                ? $"Your Quran teacher marked {lesson} as {status} on {date}."
                : $"You marked {lesson} for {student} as {status} on {date}.";
            add($"quran-lesson-session:{session.Id}:marked", title, message, session.CreatedAt, forCustomer ? "/customer-dashboard/quran-progress/attendance" : "/alim-dashboard/tutoring/student-history", "View lesson");
        }
    }

    private static void AddAppointmentReminders(Action<string, string, string, DateTime, string, string?> add, Appointment appointment, string label, string href, DateTime now, bool enabled, bool remind24Hours, bool remind1Hour)
    {
        if (!enabled || appointment.Status is "cancelled" or "completed" || appointment.ServiceRequest?.Status is "cancelled" or "rejected" or "completed" or "unavailable") return;
        AddReminder(add, $"appointment:{appointment.Id}", label, appointment.ScheduledAt, href, now, remind24Hours, remind1Hour);
    }

    private static void AddReminder(Action<string, string, string, DateTime, string, string?> add, string id, string label, DateTime startsAt, string href, DateTime now, bool remind24Hours, bool remind1Hour)
    {
        var until = startsAt - now;
        if (until <= TimeSpan.Zero) return;
        if (remind1Hour && until <= TimeSpan.FromHours(1))
            add($"{id}:reminder-1h", $"{label} starts in 1 hour", $"Scheduled for {startsAt:ddd, dd MMM} at {startsAt:hh:mm tt}.", startsAt.AddHours(-1), href, "View schedule");
        else if (remind24Hours && until <= TimeSpan.FromHours(24) && until > TimeSpan.FromHours(1))
            add($"{id}:reminder-24h", $"{label} starts in 24 hours", $"Scheduled for {startsAt:ddd, dd MMM} at {startsAt:hh:mm tt}.", startsAt.AddHours(-24), href, "View schedule");
    }

    private static DateTime PakistanNow()
    {
        TimeZoneInfo zone;
        try { zone = TimeZoneInfo.FindSystemTimeZoneById("Pakistan Standard Time"); }
        catch (TimeZoneNotFoundException) { zone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Karachi"); }
        return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, zone);
    }
}
