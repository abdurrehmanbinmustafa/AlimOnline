using AlimOnlineBackend.Models;
using AlimOnlineBackend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AlimOnlineBackend.Controllers;

[ApiController]
[Authorize]
[Route("api/teaching/quran-progress")]
public sealed class QuranProgressController : ControllerBase
{
    private readonly IQuranProgressService _progressService;

    public QuranProgressController(IQuranProgressService progressService)
    {
        _progressService = progressService;
    }

    /// <summary>Returns daily Quran reading ranges for a customer.</summary>
    [HttpGet("customer/{customerId:int}")]
    [ProducesResponseType(typeof(IReadOnlyList<QuranReadingProgressResponse>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<QuranReadingProgressResponse>>> GetForCustomer(
        int customerId,
        CancellationToken cancellationToken)
    {
        if (!User.OwnsCustomer(customerId)) return StatusCode(StatusCodes.Status403Forbidden, new { message = "Forbidden" });

        var progress = await _progressService.GetForCustomerAsync(
            customerId,
            cancellationToken);
        return Ok(progress);
    }

    /// <summary>Marks the next sequential ayah as read for a surah.</summary>
    [HttpPut("customer/{customerId:int}/surah/{surahNumber:int}")]
    [ProducesResponseType(typeof(QuranReadingProgressResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<QuranReadingProgressResponse>> MarkAyahRead(
        int customerId,
        int surahNumber,
        MarkQuranAyahReadRequest request,
        CancellationToken cancellationToken)
    {
        if (!User.OwnsCustomer(customerId)) return StatusCode(StatusCodes.Status403Forbidden, new { message = "Forbidden" });

        if (surahNumber is < 1 or > 114 || request.AyahNumber > request.TotalAyahs)
        {
            return BadRequest(new { message = "A valid surah and ayah number are required." });
        }

        var result = await _progressService.MarkAyahReadAsync(
            customerId,
            surahNumber,
            request,
            cancellationToken);

        if (!result.CustomerExists)
        {
            return NotFound(new { message = "Customer not found." });
        }
        if (result.ExpectedAyahNumber.HasValue)
        {
            return Conflict(new
            {
                message = $"Mark ayah {result.ExpectedAyahNumber.Value} next.",
                expectedAyahNumber = result.ExpectedAyahNumber.Value,
            });
        }

        return Ok(result.Progress);
    }
}
