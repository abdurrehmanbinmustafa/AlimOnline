using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AlimOnlineBackend.Models;

public class Availability
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int AvailabilityId { get; set; }

    public int AlimId { get; set; }

    [StringLength(20)]
    public string AvailableDay { get; set; } = string.Empty; // Monday, Tuesday, etc.

    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }

    // Navigation properties
    public virtual Alim Alim { get; set; } = null!;
}
