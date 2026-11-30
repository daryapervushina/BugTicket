using BugTracker.DTOs.Notifications;
using BugTracker.Models.Enums;

namespace BugTracker.Services
{
    public interface INotificationsService
    {
        Task<NotificationListResponse> GetAsync(int userId, Role role, NotificationPageRequest request);
        Task MarkReadAsync(int id, int userId, Role role);
        Task MarkAllReadAsync(int userId, Role role);
    }
}