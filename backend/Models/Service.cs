namespace AlimOnlineBackend.Models;

public class Service
{
    public int ServiceId { get; set; }
    public string ServiceName { get; set; } = string.Empty;

    // Navigation properties
    public virtual ICollection<AlimService> SupportedByAlims { get; set; } = new List<AlimService>();
    public virtual ICollection<ServiceRequest> ServiceRequests { get; set; } = new List<ServiceRequest>();
    public virtual ICollection<Appointment> Appointments { get; set; } = new List<Appointment>();
}
