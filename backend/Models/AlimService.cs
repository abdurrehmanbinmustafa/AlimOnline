namespace AlimOnlineBackend.Models;

public class AlimService
{
    public int AlimId { get; set; }
    public int ServiceId { get; set; }

    public virtual Alim Alim { get; set; } = null!;
    public virtual Service Service { get; set; } = null!;
}
