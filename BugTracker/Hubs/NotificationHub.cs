using BugTracker.Models.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace BugTracker.Hubs
{
    [Authorize(Roles = "Developer,Tester")]
    public class NotificationsHub : Hub
    {
        public const string EventName = "notification";

        public static string GroupName(Role role, int userId) => $"{role}:{userId}";

        public override async Task OnConnectedAsync()
        {
            var principal = Context.User;
            if (int.TryParse(principal?.FindFirst("sub")?.Value, out var userId)
                && Enum.TryParse<Role>(principal?.FindFirst("role")?.Value, out var role))
            {
                await Groups.AddToGroupAsync(Context.ConnectionId, GroupName(role, userId));
            }
            await base.OnConnectedAsync();
        }
    }
}