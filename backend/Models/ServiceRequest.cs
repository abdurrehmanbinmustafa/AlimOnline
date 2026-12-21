using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AlimOnlineBackend.Models;

public class ServiceRequest
{
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
    public int RequestId { get; set; }
    
    public int CustomerId { get; set; }
    public int ServiceId { get; set; }
    public int AlimId { get; set; }
    
    [StringLength(20)]
    public string Status { get; set; } = "pending"; // pending, accepted, completed, cancelled
    
    [Column(TypeName = "DATE")]
    public DateTime RequestedDate { get; set; }
    
    public TimeOnly RequestedTime { get; set; }

    public int? StudentAge { get; set; }

    [StringLength(20)]
    public string? StudentPhone { get; set; }

    [StringLength(200)]
    public string? PreferredDays { get; set; }

    [StringLength(1000)]
    public string? Notes { get; set; }

    [StringLength(20)]
    public string? SearchArea { get; set; }

    public bool IncludeOtherTimes { get; set; }

    // Navigation properties
    public virtual Customer Customer { get; set; } = null!;
    public virtual Service Service { get; set; } = null!;
    public virtual Alim Alim { get; set; } = null!;
}
