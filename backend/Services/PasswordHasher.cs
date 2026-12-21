using System.Security.Cryptography;
using System.Text;

namespace AlimOnlineBackend.Services;

/// <summary>
/// Password hashing with PBKDF2-HMAC-SHA256 (salted, iterated).
///
/// Stored format:  pbkdf2-sha256$&lt;iterations&gt;$&lt;base64 salt&gt;$&lt;base64 hash&gt;
///
/// Legacy hashes (unsalted SHA-256, plain base64) are still verifiable so
/// existing users can log in; <see cref="NeedsRehash"/> flags them and the
/// login endpoint transparently upgrades them to PBKDF2 on success.
/// </summary>
public static class PasswordHasher
{
    private const string AlgorithmMarker = "pbkdf2-sha256";
    private const int Iterations = 600_000; // OWASP recommendation for PBKDF2-HMAC-SHA256
    private const int SaltSizeBytes = 16;
    private const int HashSizeBytes = 32;

    public static string Hash(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(SaltSizeBytes);
        var hash = Rfc2898DeriveBytes.Pbkdf2(
            password, salt, Iterations, HashAlgorithmName.SHA256, HashSizeBytes);
        return string.Join('$',
            AlgorithmMarker,
            Iterations.ToString(),
            Convert.ToBase64String(salt),
            Convert.ToBase64String(hash));
    }

    public static bool Verify(string password, string storedHash)
    {
        if (string.IsNullOrEmpty(storedHash))
        {
            return false;
        }

        if (TryParsePbkdf2(storedHash, out var iterations, out var salt, out var expected))
        {
            var actual = Rfc2898DeriveBytes.Pbkdf2(
                password, salt, iterations, HashAlgorithmName.SHA256, expected.Length);
            return CryptographicOperations.FixedTimeEquals(actual, expected);
        }

        // Legacy format: unsalted SHA-256, base64-encoded.
        var legacyActual = SHA256.HashData(Encoding.UTF8.GetBytes(password));
        byte[] legacyExpected;
        try
        {
            legacyExpected = Convert.FromBase64String(storedHash);
        }
        catch (FormatException)
        {
            return false;
        }

        return legacyExpected.Length == legacyActual.Length
            && CryptographicOperations.FixedTimeEquals(legacyActual, legacyExpected);
    }

    /// <summary>True when the stored hash uses the legacy scheme or weaker parameters.</summary>
    public static bool NeedsRehash(string storedHash)
    {
        return !TryParsePbkdf2(storedHash, out var iterations, out _, out _)
            || iterations < Iterations;
    }

    private static bool TryParsePbkdf2(
        string storedHash, out int iterations, out byte[] salt, out byte[] hash)
    {
        iterations = 0;
        salt = Array.Empty<byte>();
        hash = Array.Empty<byte>();

        var parts = storedHash.Split('$');
        if (parts.Length != 4 || parts[0] != AlgorithmMarker
            || !int.TryParse(parts[1], out iterations) || iterations <= 0)
        {
            return false;
        }

        try
        {
            salt = Convert.FromBase64String(parts[2]);
            hash = Convert.FromBase64String(parts[3]);
        }
        catch (FormatException)
        {
            return false;
        }

        return salt.Length > 0 && hash.Length > 0;
    }
}
