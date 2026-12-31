using AlimNext.Api.Data;
using AlimNext.Api.Dtos;
using AlimNext.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimNext.Api.Controllers;

[ApiController]
[Route("api")]
public class CommunityFeaturesController(AlimNextDbContext db) : ControllerBase
{
    [HttpPost("waitlist")]
    public async Task<IActionResult> JoinWaitlist(WaitlistCreateRequest request)
    {
        var customer = await db.Users.FirstOrDefaultAsync(x => x.Id == request.CustomerId && x.Role == "customer" && x.IsActive);
        var service = await db.Services.FirstOrDefaultAsync(x => x.Id == request.ServiceId && x.IsActive);
        if (customer is null) return BadRequest(new { error = "Sign in as a customer before joining the waitlist." });
        if (service is null) return BadRequest(new { error = "Selected service was not found." });
        if (request.Location?.Length > 500) return BadRequest(new { error = "Location must be 500 characters or fewer." });
        DateOnly? parsedDate = null;
        TimeOnly? parsedTime = null;
        if (!string.IsNullOrWhiteSpace(request.RequestDate))
        {
            if (!DateOnly.TryParse(request.RequestDate, out var dateValue)) return BadRequest(new { error = "Choose a valid requested date." });
            parsedDate = dateValue;
        }
        if (!string.IsNullOrWhiteSpace(request.RequestTime))
        {
            if (!TimeOnly.TryParse(request.RequestTime, out var timeValue)) return BadRequest(new { error = "Choose a valid requested time." });
            parsedTime = timeValue;
        }

        var existing = await db.ServiceWaitlistEntries.FirstOrDefaultAsync(x => x.CustomerId == customer.Id && x.ServiceId == service.Id && x.Status == "open"
            && x.RequestDate == parsedDate && x.RequestTime == parsedTime);
        if (existing is not null) return Ok(new { id = existing.Id, message = "You are already on this service waitlist." });

        var entry = new ServiceWaitlistEntry
        {
            CustomerId = customer.Id,
            ServiceId = service.Id,
            Fiqh = string.IsNullOrWhiteSpace(request.Fiqh) ? null : request.Fiqh.Trim()[..Math.Min(request.Fiqh.Trim().Length, 50)],
            Location = request.Location?.Trim(),
            RequestDate = parsedDate,
            RequestTime = parsedTime,
            CreatedAtUtc = DateTime.UtcNow
        };
        db.ServiceWaitlistEntries.Add(entry);
        await db.SaveChangesAsync();
        return Ok(new { id = entry.Id, message = "You joined the waitlist. We will show your request to matching Aalims." });
    }

    [HttpGet("waitlist")]
    public async Task<IActionResult> GetCustomerWaitlist([FromQuery] int customerId)
    {
        if (!await db.Users.AnyAsync(x => x.Id == customerId && x.Role == "customer" && x.IsActive)) return NotFound();
        var entries = await db.ServiceWaitlistEntries.AsNoTracking().Where(x => x.CustomerId == customerId)
            .OrderByDescending(x => x.CreatedAtUtc).Select(x => new { x.Id, x.ServiceId, service = x.Service!.Name, x.Fiqh, x.Location, x.RequestDate, x.RequestTime, x.Status, x.MatchedAlimId, matchedAlimName = x.MatchedAlim == null ? null : x.MatchedAlim.FullName, x.CreatedAtUtc }).ToListAsync();
        return Ok(entries);
    }

    [HttpDelete("waitlist/{id:int}")]
    public async Task<IActionResult> LeaveWaitlist(int id, [FromQuery] int customerId)
    {
        var entry = await db.ServiceWaitlistEntries.FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == customerId && x.Status == "open");
        if (entry is null) return NotFound();
        entry.Status = "closed";
        entry.ClosedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpGet("waitlist/alim")]
    public async Task<IActionResult> GetAlimWaitlist([FromQuery] int alimId)
    {
        var alim = await db.Users.FirstOrDefaultAsync(x => x.Id == alimId && x.Role == "alim" && x.IsActive);
        if (alim is null) return NotFound();
        var serviceIds = await db.AlimServices.Where(x => x.AlimUserId == alimId).Select(x => x.ServiceId).ToListAsync();
        var entries = await db.ServiceWaitlistEntries.AsNoTracking().Include(x => x.Customer).Include(x => x.Service)
            .Where(x => (x.Status == "open" || (x.Status == "offered" && x.MatchedAlimId == alimId)) && serviceIds.Contains(x.ServiceId) && (x.Fiqh == null || x.Fiqh == alim.Fiqh))
            .OrderByDescending(x => x.CreatedAtUtc)
            .Select(x => new { x.Id, customerName = x.Customer!.FullName, service = x.Service!.Name, x.Fiqh, x.Location, x.RequestDate, x.RequestTime, x.Status, x.CreatedAtUtc })
            .ToListAsync();
        return Ok(entries);
    }

    [HttpPost("waitlist/{id:int}/offer")]
    public async Task<IActionResult> OfferWaitlistMatch(int id, [FromQuery] int alimId)
    {
        var alim = await db.Users.FirstOrDefaultAsync(x => x.Id == alimId && x.Role == "alim" && x.IsActive);
        if (alim is null) return Forbid();
        var entry = await db.ServiceWaitlistEntries.FirstOrDefaultAsync(x => x.Id == id && x.Status == "open"
            && (x.Fiqh == null || x.Fiqh == alim.Fiqh)
            && db.AlimServices.Any(service => service.AlimUserId == alimId && service.ServiceId == x.ServiceId));
        if (entry is null) return NotFound(new { error = "This waitlist request is no longer open or does not match your services." });
        entry.Status = "offered";
        entry.MatchedAlimId = alimId;
        await db.SaveChangesAsync();
        return Ok(new { success = true, message = "Your profile has been offered to the customer." });
    }

    [HttpGet("referrals/{userId:int}")]
    public async Task<IActionResult> GetReferralSummary(int userId)
    {
        var user = await db.Users.FirstOrDefaultAsync(x => x.Id == userId && x.IsActive);
        if (user is null) return NotFound();
        if (string.IsNullOrWhiteSpace(user.ReferralCode))
        {
            user.ReferralCode = "ALIM" + Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(5));
            await db.SaveChangesAsync();
        }
        var referrals = await db.Users.AsNoTracking().Where(x => x.ReferredByUserId == userId)
            .OrderByDescending(x => x.CreatedAt).Select(x => new { x.Id, x.FullName, x.Role, x.CreatedAt,
                completedServices = db.ServiceRequests.Count(r => r.CustomerId == x.Id && r.Status == "completed") })
            .ToListAsync();
        return Ok(new { referralCode = user.ReferralCode, totalInvited = referrals.Count,
            activeCustomers = referrals.Count(x => x.Role == "customer" && x.completedServices > 0), referrals });
    }

    [HttpGet("messages")]
    public async Task<IActionResult> GetMessages([FromQuery] int serviceRequestId, [FromQuery] int userId)
    {
        var request = await db.ServiceRequests.FirstOrDefaultAsync(x => x.Id == serviceRequestId && (x.CustomerId == userId || x.AlimId == userId));
        if (request is null) return NotFound(new { error = "Conversation not found." });
        if (request.Status is not ("accepted" or "confirmed")) return Conflict(new { error = "Messaging is available only while the appointment is accepted and not yet completed." });
        var now = DateTime.UtcNow;
        await db.ConversationMessages.Where(x => x.ServiceRequestId == serviceRequestId && x.SenderId != userId && x.ReadAtUtc == null)
            .ExecuteUpdateAsync(update => update.SetProperty(x => x.ReadAtUtc, now));
        var messages = await db.ConversationMessages.AsNoTracking().Include(x => x.Sender)
            .Where(x => x.ServiceRequestId == serviceRequestId).OrderBy(x => x.CreatedAtUtc).Take(300)
            .Select(x => new { x.Id, x.ServiceRequestId, x.SenderId, senderName = x.Sender!.FullName, x.Body, x.CreatedAtUtc, x.ReadAtUtc })
            .ToListAsync();
        return Ok(messages);
    }

    [HttpGet("messages/unread-count")]
    public async Task<IActionResult> GetUnreadMessageCount([FromQuery] int serviceRequestId, [FromQuery] int userId)
    {
        var request = await db.ServiceRequests.AsNoTracking().FirstOrDefaultAsync(x => x.Id == serviceRequestId && (x.CustomerId == userId || x.AlimId == userId));
        if (request is null) return NotFound(new { error = "Conversation not found." });
        if (request.Status is not ("accepted" or "confirmed")) return Ok(new { count = 0 });
        var count = await db.ConversationMessages.CountAsync(x => x.ServiceRequestId == serviceRequestId && x.SenderId != userId && x.ReadAtUtc == null);
        return Ok(new { count });
    }

    [HttpPost("messages")]
    public async Task<IActionResult> SendMessage(MessageCreateRequest request)
    {
        var body = request.Body.Trim();
        if (body.Length is < 1 or > 4000) return BadRequest(new { error = "Message must be between 1 and 4,000 characters." });
        var participant = await db.ServiceRequests.AnyAsync(x => x.Id == request.ServiceRequestId && (x.CustomerId == request.UserId || x.AlimId == request.UserId)
            && (x.Status == "accepted" || x.Status == "confirmed"));
        if (!participant) return Forbid();
        var sender = await db.Users.AnyAsync(x => x.Id == request.UserId && x.IsActive);
        if (!sender) return Forbid();
        var message = new ConversationMessage { ServiceRequestId = request.ServiceRequestId, SenderId = request.UserId, Body = body, CreatedAtUtc = DateTime.UtcNow };
        db.ConversationMessages.Add(message);
        await db.SaveChangesAsync();
        return Ok(new { message.Id, message.ServiceRequestId, message.SenderId, message.Body, message.CreatedAtUtc });
    }

    [HttpGet("support-tickets")]
    public async Task<IActionResult> GetSupportTickets([FromQuery] int userId)
    {
        if (!await db.Users.AnyAsync(x => x.Id == userId && x.IsActive)) return NotFound();
        var tickets = await db.SupportTickets.AsNoTracking().Where(x => x.CreatedByUserId == userId).OrderByDescending(x => x.CreatedAtUtc)
            .Select(x => new { x.Id, x.ServiceRequestId, x.Category, x.Subject, x.Description, x.Status, x.CreatedAtUtc, x.UpdatedAtUtc }).ToListAsync();
        var ids = tickets.Select(x => x.Id).ToList();
        var messages = await db.SupportTicketMessages.AsNoTracking().Where(x => ids.Contains(x.TicketId))
            .OrderBy(x => x.CreatedAtUtc).Select(x => new { x.Id, x.TicketId, x.SenderId, x.Body, x.CreatedAtUtc }).ToListAsync();
        return Ok(tickets.Select(x => new { x.Id, x.ServiceRequestId, x.Category, x.Subject, x.Description, x.Status, x.CreatedAtUtc, x.UpdatedAtUtc, messages = messages.Where(m => m.TicketId == x.Id) }));
    }

    [HttpPost("support-tickets/{id:int}/messages")]
    public async Task<IActionResult> ReplySupportTicket(int id, MessageCreateRequest request)
    {
        var ticket = await db.SupportTickets.FirstOrDefaultAsync(x => x.Id == id && x.CreatedByUserId == request.UserId);
        if (ticket is null) return NotFound();
        if (ticket.Status is "Closed" or "Resolved") return Conflict(new { error = "Reopen this support request before adding a message." });
        var body = request.Body.Trim();
        if (body.Length is < 1 or > 4000) return BadRequest(new { error = "Message must be between 1 and 4,000 characters." });
        var message = new SupportTicketMessage { TicketId = id, SenderId = request.UserId, Body = body, CreatedAtUtc = DateTime.UtcNow };
        ticket.UpdatedAtUtc = message.CreatedAtUtc;
        db.SupportTicketMessages.Add(message);
        await db.SaveChangesAsync();
        return Ok(new { message.Id, message.TicketId, message.SenderId, message.Body, message.CreatedAtUtc });
    }

    [HttpPatch("support-tickets/{id:int}/status")]
    public async Task<IActionResult> UpdateSupportTicketStatus(int id, [FromQuery] int userId, [FromQuery] string status)
    {
        var ticket = await db.SupportTickets.FirstOrDefaultAsync(x => x.Id == id && x.CreatedByUserId == userId);
        if (ticket is null) return NotFound();
        var next = status.Trim().Equals("closed", StringComparison.OrdinalIgnoreCase) ? "Closed"
            : status.Trim().Equals("open", StringComparison.OrdinalIgnoreCase) ? "Open" : "";
        if (next.Length == 0) return BadRequest(new { error = "Status must be Open or Closed." });
        ticket.Status = next;
        ticket.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { ticket.Id, ticket.Status, ticket.UpdatedAtUtc });
    }

    [HttpGet("blocks")]
    public async Task<IActionResult> GetBlocks([FromQuery] int userId)
    {
        var blocked = await db.UserBlocks.AsNoTracking().Where(x => x.BlockerUserId == userId)
            .Select(x => new { x.BlockedUserId, name = x.Blocked!.FullName, role = x.Blocked.Role, x.CreatedAtUtc }).ToListAsync();
        return Ok(blocked);
    }

    [HttpPost("blocks/{blockedUserId:int}")]
    public async Task<IActionResult> BlockUser(int blockedUserId, [FromQuery] int userId)
    {
        if (userId == blockedUserId || !await db.Users.AnyAsync(x => x.Id == userId && x.IsActive) || !await db.Users.AnyAsync(x => x.Id == blockedUserId && x.IsActive))
            return BadRequest(new { error = "Choose an active user to block." });
        if (!await db.UserBlocks.AnyAsync(x => x.BlockerUserId == userId && x.BlockedUserId == blockedUserId))
            db.UserBlocks.Add(new UserBlock { BlockerUserId = userId, BlockedUserId = blockedUserId, CreatedAtUtc = DateTime.UtcNow });
        await db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpDelete("blocks/{blockedUserId:int}")]
    public async Task<IActionResult> UnblockUser(int blockedUserId, [FromQuery] int userId)
    {
        var block = await db.UserBlocks.FirstOrDefaultAsync(x => x.BlockerUserId == userId && x.BlockedUserId == blockedUserId);
        if (block is null) return NotFound();
        db.UserBlocks.Remove(block);
        await db.SaveChangesAsync();
        return Ok(new { success = true });
    }

    [HttpPost("support-tickets")]
    public async Task<IActionResult> CreateSupportTicket(SupportTicketCreateRequest request)
    {
        var subject = request.Subject.Trim();
        var description = request.Description.Trim();
        if (subject.Length is < 4 or > 200) return BadRequest(new { error = "Subject must be between 4 and 200 characters." });
        if (description.Length is < 10 or > 4000) return BadRequest(new { error = "Please describe the issue in 10 to 4,000 characters." });
        var userExists = await db.Users.AnyAsync(x => x.Id == request.UserId && x.IsActive);
        if (!userExists) return Forbid();
        if (request.ServiceRequestId.HasValue && !await db.ServiceRequests.AnyAsync(x => x.Id == request.ServiceRequestId && (x.CustomerId == request.UserId || x.AlimId == request.UserId)))
            return BadRequest(new { error = "That service request is not linked to your account." });
        var allowedCategories = new[] { "Service", "Payment", "Safety", "Account", "Quran class", "Other" };
        var category = allowedCategories.FirstOrDefault(x => string.Equals(x, request.Category.Trim(), StringComparison.OrdinalIgnoreCase)) ?? "Other";
        var ticket = new SupportTicket { CreatedByUserId = request.UserId, ServiceRequestId = request.ServiceRequestId, Category = category, Subject = subject, Description = description, CreatedAtUtc = DateTime.UtcNow, UpdatedAtUtc = DateTime.UtcNow };
        db.SupportTickets.Add(ticket);
        await db.SaveChangesAsync();
        return Ok(new { ticket.Id, ticket.Status, ticket.Category, ticket.Subject, ticket.CreatedAtUtc });
    }

    [HttpGet("alims/{alimId:int}/verification-documents")]
    public async Task<IActionResult> GetVerificationDocuments(int alimId)
    {
        if (!await db.Users.AnyAsync(x => x.Id == alimId && x.Role == "alim" && x.IsActive)) return NotFound();
        var items = await db.AlimVerificationDocuments.AsNoTracking().Where(x => x.AlimId == alimId).OrderByDescending(x => x.UploadedAtUtc)
            .Select(x => new { x.Id, x.DocumentType, x.FileName, x.ContentType, x.Status, x.UploadedAtUtc }).ToListAsync();
        return Ok(items);
    }

    [HttpPost("alims/{alimId:int}/verification-documents")]
    public async Task<IActionResult> UploadVerificationDocument(int alimId, VerificationDocumentRequest request)
    {
        if (request.AlimId != alimId || !await db.Users.AnyAsync(x => x.Id == alimId && x.Role == "alim" && x.IsActive)) return Forbid();
        var allowedTypes = new[] { "application/pdf", "image/jpeg", "image/png" };
        if (!allowedTypes.Contains(request.ContentType, StringComparer.OrdinalIgnoreCase)) return BadRequest(new { error = "Upload a PDF, JPG or PNG file." });
        if (string.IsNullOrWhiteSpace(request.DocumentType) || request.DocumentType.Length > 80) return BadRequest(new { error = "Choose a valid document type." });
        if (string.IsNullOrWhiteSpace(request.FileName) || request.FileName.Length > 255 || request.FileName.Contains('/') || request.FileName.Contains('\\')) return BadRequest(new { error = "Choose a valid file name." });
        byte[] content;
        try { content = Convert.FromBase64String(request.Base64Content); }
        catch (FormatException) { return BadRequest(new { error = "The uploaded document could not be read." }); }
        if (content.Length is < 1 or > 5 * 1024 * 1024) return BadRequest(new { error = "Verification document must be 5 MB or smaller." });
        var doc = new AlimVerificationDocument { AlimId = alimId, DocumentType = request.DocumentType.Trim(), FileName = request.FileName.Trim(), ContentType = request.ContentType, Content = content, UploadedAtUtc = DateTime.UtcNow };
        db.AlimVerificationDocuments.Add(doc);
        await db.SaveChangesAsync();
        return Ok(new { doc.Id, doc.DocumentType, doc.FileName, doc.ContentType, doc.Status, doc.UploadedAtUtc });
    }

    [HttpDelete("alims/{alimId:int}/verification-documents/{id:int}")]
    public async Task<IActionResult> DeleteVerificationDocument(int alimId, int id)
    {
        var doc = await db.AlimVerificationDocuments.FirstOrDefaultAsync(x => x.Id == id && x.AlimId == alimId && x.Status == "Pending review");
        if (doc is null) return NotFound();
        db.AlimVerificationDocuments.Remove(doc);
        await db.SaveChangesAsync();
        return Ok(new { success = true });
    }
}
