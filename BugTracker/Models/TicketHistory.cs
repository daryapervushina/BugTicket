using BugTracker.Models.Enums;

namespace BugTracker.Models
{
    public class TicketHistory
    {
        public int Id { get; set; }
        public int TicketId { get; set; }
        public Ticket Ticket { get; set; } = null!;
        public int ActorId { get; set; }
        public User Actor { get; set; } = null!;
        public TicketHistoryType Type { get; set; }
        public string? Details { get; set; }
        public DateTimeOffset CreatedAt { get; set; }
    }
}