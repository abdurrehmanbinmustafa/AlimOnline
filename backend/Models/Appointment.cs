using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AlimOnlineBackend.Models;

public class Appointment
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int AppointmentId { get; set; }

    public int AlimId { get; set; }
    public int CustomerId { get; set; }
    public int ServiceId { get; set; }

    [StringLength(20)]
    public string Status { get; set; } = "scheduled"; // scheduled, completed, cancelled

    [StringLength(20)]
    public string? AttendanceStatus { get; set; }

    [Column(TypeName = "DATE")]
    public DateTime AppointmentDate { get; set; }

    public TimeOnly AppointmentTime { get; set; }

    [Range(1, 5)]
    public int? AlimFeedbackRating { get; set; }

    [StringLength(500)]
    public string? AlimFeedback { get; set; }

    public DateTime? AlimFeedbackAt { get; set; }

    // Navigation properties
    public virtual Alim Alim { get; set; } = null!;
    public virtual Customer Customer { get; set; } = null!;
    public virtual Service Service { get; set; } = null!;
    public virtual AlimRating? Rating { get; set; }
}
