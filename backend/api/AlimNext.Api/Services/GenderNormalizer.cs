namespace AlimNext.Api.Services;

// Profile gender: sirf Male/Female. Khaali = abhi set nahi (purane accounts).
public static class GenderNormalizer
{
    public static bool TryNormalize(string? raw, out string? gender)
    {
        gender = null;
        if (string.IsNullOrWhiteSpace(raw)) return true;
        var value = raw.Trim();
        if (string.Equals(value, "Male", StringComparison.OrdinalIgnoreCase)) { gender = "Male"; return true; }
        if (string.Equals(value, "Female", StringComparison.OrdinalIgnoreCase)) { gender = "Female"; return true; }
        return false;
    }
}
