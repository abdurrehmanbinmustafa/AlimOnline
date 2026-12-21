using System.Text.Json.Serialization;

namespace AlimOnlineBackend.Models;

public class Database
{
    [JsonPropertyName("users")]
    public List<User> Users { get; set; } = new();

    [JsonPropertyName("requests")]
    public List<AlimRequest> Requests { get; set; } = new();

    [JsonPropertyName("appointments")]
    public List<Appointment> Appointments { get; set; } = new();

    [JsonPropertyName("availabilities")]
    public List<Availability> Availabilities { get; set; } = new();
}
