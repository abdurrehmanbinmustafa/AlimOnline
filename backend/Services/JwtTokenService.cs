using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using AlimOnlineBackend.Models;
using Microsoft.IdentityModel.Tokens;

namespace AlimOnlineBackend.Services;

/// <summary>
/// JWT configuration, bound from the "Jwt" section of configuration.
/// The signing key must come from an environment variable / user-secrets
/// (Jwt__Key) and must never be committed to source control.
/// </summary>
public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    public string Key { get; set; } = string.Empty;
    public string Issuer { get; set; } = "AlimOnlineBackend";
    public string Audience { get; set; } = "AlimOnlineApp";
    public int ExpiryMinutes { get; set; } = 60 * 24 * 7; // 7 days

    public SymmetricSecurityKey SigningKey =>
        new(Encoding.UTF8.GetBytes(Key));

    public void Validate()
    {
        if (string.IsNullOrWhiteSpace(Key) || Encoding.UTF8.GetByteCount(Key) < 32)
        {
            throw new InvalidOperationException(
                "JWT signing key is not configured. Set the Jwt__Key environment variable " +
                "to a random secret of at least 32 characters before starting the backend, e.g. " +
                "PowerShell: $env:Jwt__Key = \"<random-32+-char-secret>\"; dotnet run");
        }
    }
}

/// <summary>Issues signed JWT access tokens for authenticated users.</summary>
public sealed class JwtTokenService
{
    private readonly JwtOptions _options;

    public JwtTokenService(JwtOptions options)
    {
        _options = options;
    }

    public (string Token, DateTime ExpiresAtUtc) CreateToken(
        User user, int? customerId, int? alimId)
    {
        var expiresAtUtc = DateTime.UtcNow.AddMinutes(_options.ExpiryMinutes);
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.UserId.ToString()),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email),
            new(ClaimTypes.Role, user.Role.ToLowerInvariant()),
        };
        if (customerId.HasValue)
        {
            claims.Add(new Claim(CurrentUser.CustomerIdClaim, customerId.Value.ToString()));
        }
        if (alimId.HasValue)
        {
            claims.Add(new Claim(CurrentUser.AlimIdClaim, alimId.Value.ToString()));
        }

        var token = new JwtSecurityToken(
            issuer: _options.Issuer,
            audience: _options.Audience,
            claims: claims,
            expires: expiresAtUtc,
            signingCredentials: new SigningCredentials(
                _options.SigningKey, SecurityAlgorithms.HmacSha256));

        return (new JwtSecurityTokenHandler().WriteToken(token), expiresAtUtc);
    }
}
