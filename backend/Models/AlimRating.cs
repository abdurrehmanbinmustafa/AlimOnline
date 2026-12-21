using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AlimOnlineBackend.Models;

public class AlimRating
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int AlimRatingId { get; set; }

    public int AppointmentId { get; set; }
    public int CustomerId { get; set; }
    public int AlimId { get; set; }

    [Range(1, 5)]
    public int Rating { get; set; }

    [StringLength(500)]
    public string? Review { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public virtual Appointment Appointment { get; set; } = null!;
    public virtual Customer Customer { get; set; } = null!;
    public virtual Alim Alim { get; set; } = null!;
}
