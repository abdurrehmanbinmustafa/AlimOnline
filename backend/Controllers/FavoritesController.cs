using AlimOnlineBackend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimOnlineBackend.Controllers;

[ApiController]
[Authorize]
[Route("api/favorites")]
public class FavoritesController : ControllerBase
{
    private readonly ApplicationDbContext _dbContext;

    public FavoritesController(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    [HttpGet("customer/{customerId:int}")]
    public IActionResult GetForCustomer(int customerId)
    {
        if (!User.OwnsCustomer(customerId)) return StatusCode(403, new { message = "Forbidden" });

        if (!_dbContext.Customers.Any(customer => customer.CustomerId == customerId))
        {
            return NotFound(new { message = "Customer not found." });
        }

        var favoriteRows = _dbContext.FavoriteAlims
            .Where(favorite => favorite.CustomerId == customerId)
            .Include(favorite => favorite.Alim)
            .ThenInclude(alim => alim.User)
            .ToList();

        var ratingsByAlim = _dbContext.AlimRatings
            .Where(rating => favoriteRows.Select(favorite => favorite.AlimId).Contains(rating.AlimId))
            .GroupBy(rating => rating.AlimId)
            .Select(group => new
            {
                AlimId = group.Key,
                AverageRating = group.Average(rating => (double)rating.Rating),
                RatingCount = group.Count(),
            })
            .ToDictionary(summary => summary.AlimId);

        // PrayerTimes lets the app mark favorites unavailable during
        // namaz time (favorites bypass the nearby-search exclusion).
        var favorites = favoriteRows
            .Select(favorite => new FavoriteAlimResponse(
                favorite.AlimId,
                favorite.Alim.UserId,
                favorite.Alim.User.FullName,
                favorite.Alim.User.City,
                favorite.Alim.SelectedFiqh,
                favorite.Alim.Qualification,
                favorite.Alim.ServiceRadius,
                favorite.Alim.User.Latitude,
                favorite.Alim.User.Longitude,
                ratingsByAlim.TryGetValue(favorite.AlimId, out var rating) ? rating.AverageRating : 0,
                ratingsByAlim.TryGetValue(favorite.AlimId, out rating) ? rating.RatingCount : 0,
                PrayerTimes.ToDto(favorite.Alim)))
            .ToList();

        return Ok(favorites);
    }

    [HttpPut("customer/{customerId:int}/alim/{alimId:int}")]
    public IActionResult Add(int customerId, int alimId)
    {
        if (!User.OwnsCustomer(customerId)) return StatusCode(403, new { message = "Forbidden" });

        if (!_dbContext.Customers.Any(customer => customer.CustomerId == customerId))
        {
            return NotFound(new { message = "Customer not found." });
        }

        if (!_dbContext.Alims.Any(alim => alim.AlimId == alimId))
        {
            return NotFound(new { message = "Alim not found." });
        }

        if (!_dbContext.FavoriteAlims.Any(favorite => favorite.CustomerId == customerId && favorite.AlimId == alimId))
        {
            _dbContext.FavoriteAlims.Add(new Models.FavoriteAlim
            {
                CustomerId = customerId,
                AlimId = alimId,
            });
            _dbContext.SaveChanges();
        }

        return Ok(new { customerId, alimId, isFavorite = true });
    }

    [HttpDelete("customer/{customerId:int}/alim/{alimId:int}")]
    public IActionResult Remove(int customerId, int alimId)
    {
        if (!User.OwnsCustomer(customerId)) return StatusCode(403, new { message = "Forbidden" });

        var favorite = _dbContext.FavoriteAlims
            .FirstOrDefault(item => item.CustomerId == customerId && item.AlimId == alimId);

        if (favorite is not null)
        {
            _dbContext.FavoriteAlims.Remove(favorite);
            _dbContext.SaveChanges();
        }

        return NoContent();
    }
}

public sealed record FavoriteAlimResponse(
    int AlimId,
    int UserId,
    string FullName,
    string? City,
    string? Fiqh,
    string? Qualification,
    int ServiceRadius,
    double? Latitude,
    double? Longitude,
    double AverageRating,
    int RatingCount,
    PrayerTimesDto PrayerTimes);
