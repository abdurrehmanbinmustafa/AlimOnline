using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace AlimOnlineBackend.Models;

public class Alim
{
    public int AlimId { get; set; }
    public int UserId { get; set; }
    [StringLength(200)]
    public string? Qualification { get; set; }
    [StringLength(20)]
    public string? SelectedFiqh { get; set; }
    [Range(5, 100)]
    public int ServiceRadius { get; set; } = 5; // Service radius in kilometers

    // Daily namaz (prayer) unavailability windows the Alim sets in their
    // profile: services are unavailable during [Start, End). Null pair =
    // that prayer is not blocked. Exposed via the prayerTimes DTO
    // (Services/PrayerTimes.cs), not as flat fields.
    [JsonIgnore] public TimeOnly? FajrStart { get; set; }
    [JsonIgnore] public TimeOnly? FajrEnd { get; set; }
    [JsonIgnore] public TimeOnly? ZuhrStart { get; set; }
    [JsonIgnore] public TimeOnly? ZuhrEnd { get; set; }
    [JsonIgnore] public TimeOnly? AsrStart { get; set; }
    [JsonIgnore] public TimeOnly? AsrEnd { get; set; }
    [JsonIgnore] public TimeOnly? MaghribStart { get; set; }
    [JsonIgnore] public TimeOnly? MaghribEnd { get; set; }
    [JsonIgnore] public TimeOnly? IshaStart { get; set; }
    [JsonIgnore] public TimeOnly? IshaEnd { get; set; }

    // Navigation properties
    public virtual User User { get; set; } = null!;
    public virtual ICollection<Availability> Availabilities { get; set; } = new List<Availability>();
    public virtual ICollection<AlimService> SupportedServices { get; set; } = new List<AlimService>();
    public virtual ICollection<Appointment> Appointments { get; set; } = new List<Appointment>();
    public virtual ICollection<ServiceRequest> ServiceRequests { get; set; } = new List<ServiceRequest>();
    public virtual ICollection<FavoriteAlim> FavoriteAlims { get; set; } = new List<FavoriteAlim>();
    public virtual ICollection<AlimRating> Ratings { get; set; } = new List<AlimRating>();
}
