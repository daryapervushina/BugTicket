namespace BugTracker.DTOs.Notifications
{
    public record NotificationListResponse(int UnreadCount, List<NotificationResponse> Items);
}