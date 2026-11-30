using BugTracker.Models.Enums;

namespace BugTracker.Models
{
    public class Notification
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public User User { get; set; } = null!;
        public Role Role { get; set; }
        public NotificationType Type { get; set; }
        public int ProjectId { get; set; }
        public string ProjectName { get; set; } = string.Empty;
        public int TicketId { get; set; }
        public Ticket Ticket { get; set; } = null!;
        public string TicketTitle { get; set; } = string.Empty;
        public bool IsRead { get; set; }
        public DateTimeOffset CreatedAt { get; set; }
    }
}