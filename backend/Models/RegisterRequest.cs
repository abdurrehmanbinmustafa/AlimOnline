using System.ComponentModel.DataAnnotations;

namespace AlimOnlineBackend.Models;

public class RegisterRequest
{
    [Required, StringLength(100, MinimumLength = 2)]
    public string FullName { get; set; } = string.Empty;

    [Required, EmailAddress, StringLength(100)]
    public string Email { get; set; } = string.Empty;

    [Required, StringLength(100, MinimumLength = 6)]
    public string Password { get; set; } = string.Empty;

    [Required, StringLength(20, MinimumLength = 7)]
    public string PhoneNumber { get; set; } = string.Empty;

    [StringLength(50)]
    public string City { get; set; } = string.Empty;

    [Required, RegularExpression("(?i)^(customer|alim)$", ErrorMessage = "Role must be customer or alim.")]
    public string Role { get; set; } = string.Empty;

    [StringLength(20)]
    public string Fiqh { get; set; } = string.Empty;
}
