using BugTracker.Models;

namespace BugTracker.Services
{
    public interface INotificationPublisher
    {
        Task PublishAsync(IReadOnlyCollection<Notification> notifications);
    }
}