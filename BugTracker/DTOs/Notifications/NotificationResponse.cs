using BugTracker.Models;

namespace BugTracker.DTOs.Notifications
{
    public record NotificationResponse(
        int Id, string Type, int ProjectId, string ProjectName,
        int TicketId, string TicketTitle, bool IsRead, DateTimeOffset CreatedAt)
    {
        public static NotificationResponse From(Notification notification)
        {
            return new NotificationResponse(
                notification.Id, notification.Type.ToString(), notification.ProjectId,
                notification.ProjectName, notification.TicketId, notification.TicketTitle,
                notification.IsRead, notification.CreatedAt);
        }
    }
}