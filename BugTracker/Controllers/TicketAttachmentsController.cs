using BugTracker.Models.Enums;
using BugTracker.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;

namespace BugTracker.Controllers
{
    [ApiController]
    [Authorize(Roles = "Developer,Tester")]
    [Route("api/tickets/{ticketId:int}/attachments")]
    public class TicketAttachmentsController : ControllerBase
    {
        private readonly ITicketsService _service;

        public TicketAttachmentsController(ITicketsService service)
        {
            _service = service;
        }

        [HttpGet("{attachmentId:int}")]
        public async Task<IActionResult> Download(int ticketId, int attachmentId)
        {
            var userId = int.Parse(User.FindFirst("sub")!.Value);
            var role = Enum.Parse<Role>(User.FindFirst("role")!.Value);
            var file = await _service.GetAttachmentAsync(ticketId, attachmentId, userId, role);

            var disposition = new ContentDispositionHeaderValue(
                file.ContentType.StartsWith("image/") ? "inline" : "attachment");
            disposition.SetHttpFileName(file.FileName);
            Response.Headers.ContentDisposition = disposition.ToString();
            Response.Headers["X-Content-Type-Options"] = "nosniff";

            return File(file.Content, file.ContentType);
        }
    }
}