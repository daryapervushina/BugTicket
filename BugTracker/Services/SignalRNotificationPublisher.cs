using BugTracker.DTOs.Notifications;
using BugTracker.Hubs;
using BugTracker.Models;
using Microsoft.AspNetCore.SignalR;

namespace BugTracker.Services
{
    public class SignalRNotificationPublisher : INotificationPublisher
    {
        private readonly IHubContext<NotificationsHub> _hub;
        private readonly ILogger<SignalRNotificationPublisher> _logger;

        public SignalRNotificationPublisher(
            IHubContext<NotificationsHub> hub, ILogger<SignalRNotificationPublisher> logger)
        {
            _hub = hub;
            _logger = logger;
        }

        public async Task PublishAsync(IReadOnlyCollection<Notification> notifications)
        {
            foreach (var notification in notifications)
            {
                try
                {
                    await _hub.Clients
                        .Group(NotificationsHub.GroupName(notification.Role, notification.UserId))
                        .SendAsync(NotificationsHub.EventName, NotificationResponse.From(notification));
                }
                catch (Exception ex)
                {
                    
                    _logger.LogWarning(ex, "Failed to push notification {NotificationId}", notification.Id);
                }
            }
        }
    }
}