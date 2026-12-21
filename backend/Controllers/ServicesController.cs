using AlimOnlineBackend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AlimOnlineBackend.Controllers;

[ApiController]
[Route("api/services")]
public class ServicesController : ControllerBase
{
    private readonly ApplicationDbContext _dbContext;

    public ServicesController(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    // Public catalog: service names only, no personal data.
    [AllowAnonymous]
    [HttpGet]
    public IActionResult GetAll()
    {
        var services = _dbContext.Services
            .AsNoTracking()
            .OrderBy(service => service.ServiceId)
            .Select(service => new ServiceResponse(service.ServiceId, service.ServiceName))
            .ToList();

        return Ok(services);
    }
}

public sealed record ServiceResponse(int Id, string Name);
