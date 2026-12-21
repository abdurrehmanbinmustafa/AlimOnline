using System.ComponentModel.DataAnnotations;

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

    // Navigation properties
    public virtual User User { get; set; } = null!;
    public virtual ICollection<Availability> Availabilities { get; set; } = new List<Availability>();
    public virtual ICollection<AlimService> SupportedServices { get; set; } = new List<AlimService>();
    public virtual ICollection<Appointment> Appointments { get; set; } = new List<Appointment>();
    public virtual ICollection<ServiceRequest> ServiceRequests { get; set; } = new List<ServiceRequest>();
    public virtual ICollection<FavoriteAlim> FavoriteAlims { get; set; } = new List<FavoriteAlim>();
    public virtual ICollection<AlimRating> Ratings { get; set; } = new List<AlimRating>();
}
