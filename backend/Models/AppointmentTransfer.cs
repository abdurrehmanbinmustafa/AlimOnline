using System.ComponentModel.DataAnnotations;

namespace AlimOnlineBackend.Models;

/// <summary>
/// History row for an accepted appointment shuffled ("transferred") from
/// one Alim to another same-fiqh Alim. The appointment itself keeps its
/// id/status; only its AlimId changes, so the customer simply sees the
/// new Alim on the same booking.
/// </summary>
public class AppointmentTransfer
{
    [Key]
    public int Id { get; set; }

    public int AppointmentId { get; set; }

    /// <summary>The accepted service request behind the appointment, when found.</summary>
    public int? RequestId { get; set; }

    public int FromAlimId { get; set; }
    public int ToAlimId { get; set; }

    [StringLength(500)]
    public string? Reason { get; set; }

    public DateTimeOffset TransferredAt { get; set; } = DateTimeOffset.UtcNow;

    // Navigation properties
    public virtual Appointment Appointment { get; set; } = null!;
    public virtual Alim FromAlim { get; set; } = null!;
    public virtual Alim ToAlim { get; set; } = null!;
}
