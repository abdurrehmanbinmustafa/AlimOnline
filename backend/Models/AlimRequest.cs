namespace AlimOnlineBackend.Models;

public class AlimRequest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string CustomerId { get; set; } = string.Empty;
    public string AlimId { get; set; } = string.Empty;
    public string Fiqh { get; set; } = string.Empty;
    public string Location { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
    public DateTime RequestedAt { get; set; } = DateTime.UtcNow;
    public RequestStatus Status { get; set; } = RequestStatus.Pending;
}

public enum RequestStatus
{
    Pending,
    Approved,
    Rejected,
    Completed
}
