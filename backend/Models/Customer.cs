namespace AlimOnlineBackend.Models;

public class Customer
{
    public int CustomerId { get; set; }
    public int UserId { get; set; }
    public int? FeedbackRating { get; set; }

    // Navigation properties
    public virtual User User { get; set; } = null!;
    public virtual ICollection<ServiceRequest> ServiceRequests { get; set; } = new List<ServiceRequest>();
    public virtual ICollection<Appointment> Appointments { get; set; } = new List<Appointment>();
    public virtual ICollection<FavoriteAlim> FavoriteAlims { get; set; } = new List<FavoriteAlim>();
    public virtual ICollection<AlimRating> Ratings { get; set; } = new List<AlimRating>();
}
