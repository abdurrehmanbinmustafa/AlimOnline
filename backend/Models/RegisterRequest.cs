namespace AlimOnlineBackend.Models;

public class RegisterRequest
{
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string PhoneNumber { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public string Fiqh { get; set; } = string.Empty;
}