using System.ComponentModel.DataAnnotations;
using AlimOnlineBackend.Models;
using AlimOnlineBackend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimOnlineBackend.Controllers;

[ApiController]
[Authorize]
[Route("api/ratings")]
public class RatingsController : ControllerBase
{
    private readonly ApplicationDbContext _dbContext;

    public RatingsController(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    [HttpPost]
    public IActionResult Create(CreateAlimRatingRequest request)
    {
        if (!User.OwnsCustomer(request.CustomerId)) return StatusCode(403, new { message = "Forbidden" });

        var appointment = _dbContext.Appointments
            .FirstOrDefault(item => item.AppointmentId == request.AppointmentId);

        if (appointment is null)
        {
            return NotFound(new { message = "Appointment not found." });
        }

        if (appointment.CustomerId != request.CustomerId)
        {
            return StatusCode(403, new { message = "Forbidden" });
        }

        if (!string.Equals(appointment.Status, "completed", StringComparison.OrdinalIgnoreCase))
        {
            return Conflict(new { message = "Only completed appointments can be rated." });
        }

        if (_dbContext.AlimRatings.Any(rating => rating.AppointmentId == appointment.AppointmentId))
        {
            return Conflict(new { message = "This appointment has already been rated." });
        }

        var rating = new AlimRating
        {
            AppointmentId = appointment.AppointmentId,
            CustomerId = appointment.CustomerId,
            AlimId = appointment.AlimId,
            Rating = request.Rating,
            Review = string.IsNullOrWhiteSpace(request.Review) ? null : request.Review.Trim(),
        };

        _dbContext.AlimRatings.Add(rating);
        _dbContext.SaveChanges();

        return Ok(new { rating.AppointmentId, rating.AlimId, rating.Rating, rating.Review });
    }

    [HttpPost("alim")]
    public IActionResult CreateCustomerFeedback(CreateCustomerFeedbackRequest request)
    {
        if (!User.OwnsAlim(request.AlimId)) return StatusCode(403, new { message = "Forbidden" });

        var appointment = _dbContext.Appointments
            .FirstOrDefault(item => item.AppointmentId == request.AppointmentId);

        if (appointment is null)
        {
            return NotFound(new { message = "Appointment not found." });
        }

        if (appointment.AlimId != request.AlimId)
        {
            return StatusCode(403, new { message = "Forbidden" });
        }

        if (!string.Equals(appointment.Status, "completed", StringComparison.OrdinalIgnoreCase))
        {
            return Conflict(new { message = "Only completed appointments can receive feedback." });
        }

        if (appointment.AlimFeedbackRating.HasValue || appointment.AlimFeedbackAt.HasValue)
        {
            return Conflict(new { message = "Feedback has already been submitted for this appointment." });
        }

        appointment.AlimFeedbackRating = request.Rating;
        appointment.AlimFeedback = string.IsNullOrWhiteSpace(request.Review) ? null : request.Review.Trim();
        appointment.AlimFeedbackAt = DateTime.UtcNow;
        _dbContext.SaveChanges();

        return Ok(new
        {
            appointment.AppointmentId,
            appointment.AlimId,
            appointment.CustomerId,
            appointment.AlimFeedbackRating,
            appointment.AlimFeedback,
            appointment.AlimFeedbackAt
        });
    }
}

/// <summary>Customer rating for a completed appointment.</summary>
public sealed record CreateAlimRatingRequest
{
    [Range(1, int.MaxValue)]
    public int AppointmentId { get; init; }

    [Range(1, int.MaxValue)]
    public int CustomerId { get; init; }

    [Range(1, 5)]
    public int Rating { get; init; }

    [StringLength(500)]
    public string? Review { get; init; }
}

/// <summary>Alim feedback for a customer after a completed appointment.</summary>
public sealed record CreateCustomerFeedbackRequest
{
    [Range(1, int.MaxValue)]
    public int AppointmentId { get; init; }

    [Range(1, int.MaxValue)]
    public int AlimId { get; init; }

    [Range(1, 5)]
    public int Rating { get; init; }

    [StringLength(500)]
    public string? Review { get; init; }
}
