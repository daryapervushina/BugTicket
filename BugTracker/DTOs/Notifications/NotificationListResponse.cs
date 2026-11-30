namespace BugTracker.DTOs.Notifications
{
    public record NotificationListResponse(
        int UnreadCount,
        List<NotificationResponse> Items,
        int TotalCount,
        int Page,
        int PageSize)
    {
        public bool HasMore => (long)Page * PageSize < TotalCount;
    }
}
