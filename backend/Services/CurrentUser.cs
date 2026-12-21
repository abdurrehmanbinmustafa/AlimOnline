using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace AlimOnlineBackend.Services;

/// <summary>
/// Helpers for reading the authenticated identity (JWT claims) and for
/// ownership checks. Controllers must never trust ids supplied in the
/// route/body alone; they must match the claims in the caller's token.
/// </summary>
public static class CurrentUser
{
    public const string CustomerIdClaim = "customerId";
    public const string AlimIdClaim = "alimId";

    public static int? UserId(this ClaimsPrincipal user) =>
        ParseClaim(user, JwtRegisteredClaimNames.Sub)
        ?? ParseClaim(user, ClaimTypes.NameIdentifier);

    public static int? CustomerId(this ClaimsPrincipal user) =>
        ParseClaim(user, CustomerIdClaim);

    public static int? AlimId(this ClaimsPrincipal user) =>
        ParseClaim(user, AlimIdClaim);

    public static string? Role(this ClaimsPrincipal user) =>
        user.FindFirstValue(ClaimTypes.Role)?.ToLowerInvariant();

    public static bool IsCustomer(this ClaimsPrincipal user) => user.Role() == "customer";

    public static bool IsAlim(this ClaimsPrincipal user) => user.Role() == "alim";

    /// <summary>True when the token belongs to the given user account.</summary>
    public static bool OwnsUser(this ClaimsPrincipal user, int userId) =>
        user.UserId() == userId;

    /// <summary>True when the token belongs to the given customer record.</summary>
    public static bool OwnsCustomer(this ClaimsPrincipal user, int customerId) =>
        user.IsCustomer() && user.CustomerId() == customerId;

    /// <summary>True when the token belongs to the given Alim record.</summary>
    public static bool OwnsAlim(this ClaimsPrincipal user, int alimId) =>
        user.IsAlim() && user.AlimId() == alimId;

    private static int? ParseClaim(ClaimsPrincipal user, string claimType)
    {
        var value = user.FindFirstValue(claimType);
        return int.TryParse(value, out var parsed) ? parsed : null;
    }
}

/// <summary>
/// Appointment/request dates and times are Pakistan wall-clock values
/// (the app's users are in PKT, UTC+5 year-round, no DST). Comparing them
/// against the server clock directly would be wrong on a UTC host, so all
/// "is this in the future/past" checks go through here.
/// </summary>
public static class PakistanTime
{
    public static readonly TimeSpan Offset = TimeSpan.FromHours(5);

    /// <summary>Current Pakistan wall-clock time (Kind=Unspecified).</summary>
    public static DateTime Now => DateTime.UtcNow.Add(Offset);

    public static DateTime Today => Now.Date;

    /// <summary>True when the given PKT date+time is still in the future.</summary>
    public static bool IsFuture(DateTime date, TimeOnly time) =>
        date.Date.Add(time.ToTimeSpan()) > Now;
}
