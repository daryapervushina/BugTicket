using BugTracker.DTOs.Notifications;
using BugTracker.Models.Enums;
using BugTracker.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BugTracker.Controllers
{
    [ApiController]
    [Authorize(Roles = "Developer,Tester")]
    [Route("api/notifications")]
    public class NotificationsController : ControllerBase
    {
        private readonly INotificationsService _service;

        public NotificationsController(INotificationsService service)
        {
            _service = service;
        }

        [HttpGet]
        public async Task<ActionResult<NotificationListResponse>> Get([FromQuery] NotificationPageRequest request)
        {
            return Ok(await _service.GetAsync(UserId, Role, request));
        }

        [HttpPost("{id:int}/read")]
        public async Task<IActionResult> MarkRead(int id)
        {
            await _service.MarkReadAsync(id, UserId, Role);
            return NoContent();
        }

        [HttpPost("read-all")]
        public async Task<IActionResult> MarkAllRead()
        {
            await _service.MarkAllReadAsync(UserId, Role);
            return NoContent();
        }

        private int UserId => int.Parse(User.FindFirst("sub")!.Value);
        private Role Role => Enum.Parse<Role>(User.FindFirst("role")!.Value);
    }
}