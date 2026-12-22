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

    /// <summary>
    /// Ruku-wise progress summary: current juz/ruku (the next lesson),
    /// study/absent days from Quran Teaching attendance, pace and the
    /// estimated completion date. The customer themself or their Quran
    /// Teaching Alim may read it.
    /// </summary>
    [HttpGet("customer/{customerId:int}/ruku-summary")]
    [ProducesResponseType(typeof(QuranRukuSummaryResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<QuranRukuSummaryResponse>> GetRukuSummary(
        int customerId,
        CancellationToken cancellationToken)
    {
        var accessError = await CheckRukuAccess(customerId, cancellationToken);
        if (accessError is not null) return accessError;

        var summary = await _progressService.GetRukuSummaryAsync(
            customerId,
            cancellationToken);
        if (summary is null)
        {
            return NotFound(new { message = "Customer not found." });
        }
        return Ok(summary);
    }

    /// <summary>
    /// Completes the next ruku in sequence and returns the updated
    /// summary. The body is optional; when rukuNumber is supplied it
    /// must be the next expected ruku, otherwise 409 reports
    /// expectedRukuNumber and nothing changes. The customer themself or
    /// their Quran Teaching Alim may complete a ruku.
    /// </summary>
    [HttpPost("customer/{customerId:int}/ruku/complete")]
    [ProducesResponseType(typeof(QuranRukuSummaryResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<QuranRukuSummaryResponse>> CompleteRuku(
        int customerId,
        [FromBody] CompleteRukuRequest? request,
        CancellationToken cancellationToken)
    {
        var accessError = await CheckRukuAccess(customerId, cancellationToken);
        if (accessError is not null) return accessError;

        var result = await _progressService.CompleteRukuAsync(
            customerId,
            request?.RukuNumber,
            cancellationToken);

        if (!result.CustomerExists)
        {
            return NotFound(new { message = "Customer not found." });
        }
        if (result.AlreadyComplete)
        {
            return Conflict(new
            {
                message = "All 556 rukus are already complete.",
                isComplete = true,
                completedRukus = QuranRuku.TotalRukus,
                totalRukus = QuranRuku.TotalRukus,
            });
        }
        if (result.ExpectedRukuNumber.HasValue)
        {
            return Conflict(new
            {
                message = $"Complete ruku {result.ExpectedRukuNumber.Value} next.",
                expectedRukuNumber = result.ExpectedRukuNumber.Value,
            });
        }

        return Ok(result.Summary);
    }

    /// <summary>
    /// Records one repeat (revision) of a ruku lesson and returns the
    /// updated count plus the refreshed summary. Only a completed ruku
    /// or the current lesson may be repeated: an upcoming ruku gets a
    /// 409 naming the current lesson, a missing/invalid rukuNumber a
    /// 400. The customer themself or their Quran Teaching Alim may
    /// record a repeat (same access rule as completing).
    /// </summary>
    [HttpPost("customer/{customerId:int}/ruku/repeat")]
    [ProducesResponseType(typeof(QuranRukuRepeatResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<QuranRukuRepeatResponse>> RepeatRuku(
        int customerId,
        [FromBody] RepeatRukuRequest? request,
        CancellationToken cancellationToken)
    {
        if (request?.RukuNumber is not { } rukuNumber
            || !QuranRuku.IsValidRukuNumber(rukuNumber))
        {
            return BadRequest(new
            {
                message = "A valid rukuNumber between 1 and 556 is required.",
            });
        }

        var access = await _progressService.CheckRukuAccessAsync(
            customerId,
            User.OwnsCustomer(customerId),
            User.IsAlim() ? User.AlimId() : null,
            cancellationToken);
        if (access == QuranRukuAccess.CustomerNotFound)
        {
            return NotFound(new { message = "Customer not found." });
        }
        if (access != QuranRukuAccess.Allowed)
        {
            return StatusCode(
                StatusCodes.Status403Forbidden, new { message = "Forbidden" });
        }

        var result = await _progressService.RepeatRukuAsync(
            customerId, rukuNumber, cancellationToken);
        if (!result.CustomerExists)
        {
            return NotFound(new { message = "Customer not found." });
        }
        if (result.CurrentRukuNumber.HasValue)
        {
            return Conflict(new
            {
                message = $"Ruku {rukuNumber} is still upcoming. "
                    + $"Complete ruku {result.CurrentRukuNumber.Value} first, "
                    + "then it can be repeated.",
                currentRukuNumber = result.CurrentRukuNumber.Value,
            });
        }

        return Ok(result.Repeat);
    }

    /// <summary>
    /// Null when the caller may access this customer's ruku progress
    /// (the customer themself, or an Alim with a non-cancelled Quran
    /// Teaching appointment with them); otherwise the 403/404 to return.
    /// </summary>
    private async Task<ActionResult<QuranRukuSummaryResponse>?> CheckRukuAccess(
        int customerId,
        CancellationToken cancellationToken)
    {
        var access = await _progressService.CheckRukuAccessAsync(
            customerId,
            User.OwnsCustomer(customerId),
            User.IsAlim() ? User.AlimId() : null,
            cancellationToken);
        if (access == QuranRukuAccess.Allowed) return null;
        if (access == QuranRukuAccess.CustomerNotFound)
        {
            return NotFound(new { message = "Customer not found." });
        }
        return StatusCode(
            StatusCodes.Status403Forbidden, new { message = "Forbidden" });
    }
}
