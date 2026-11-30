using System.ComponentModel.DataAnnotations;

namespace BugTracker.DTOs.Notifications
{
    public class NotificationPageRequest
    {
        [Range(1, 1000000)]
        public int Page { get; set; } = 1;

        [Range(1, 100)]
        public int PageSize { get; set; } = 50;
    }
}
