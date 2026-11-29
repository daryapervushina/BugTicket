using BugTracker.Common.Exceptions;
using BugTracker.Data;
using BugTracker.DTOs.Notifications;
using BugTracker.Models.Enums;
using Microsoft.EntityFrameworkCore;

namespace BugTracker.Services
{
    public class NotificationsService : INotificationsService
    {
        private const int PageSize = 50;
        private readonly AppDbContext _db;

        public NotificationsService(AppDbContext db)
        {
            _db = db;
        }

        public async Task<NotificationListResponse> GetAsync(int userId, Role role)
        {
            var query = _db.Notifications.AsNoTracking()
                .Where(notification => notification.UserId == userId && notification.Role == role);

            var unreadCount = await query.CountAsync(notification => !notification.IsRead);
            var items = await query
                .OrderByDescending(notification => notification.CreatedAt)
                .ThenByDescending(notification => notification.Id)
                .Take(PageSize)
                .ToListAsync();

            return new NotificationListResponse(
                unreadCount, items.Select(NotificationResponse.From).ToList());
        }
        public async Task MarkReadAsync(int id, int userId, Role role)
        {
            var affected = await _db.Notifications
                .Where(notification => notification.Id == id
                    && notification.UserId == userId
                    && notification.Role == role)
                .ExecuteUpdateAsync(setters => setters.SetProperty(notification => notification.IsRead, true));

            if (affected == 0)
            {
                throw new NotFoundException("Notification not found.");
            }
        }
        
        public async Task MarkAllReadAsync(int userId, Role role)
        {
            await _db.Notifications
                .Where(notification => notification.UserId == userId
                    && notification.Role == role && !notification.IsRead)
                .ExecuteUpdateAsync(setters => setters.SetProperty(notification => notification.IsRead, true));
        }
    }
}