using BugTracker.DTOs.Tickets;
using BugTracker.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BugTracker.Controllers
{
    [ApiController]
    [Route("api/projects/{projectId:int}/tickets")]
    public class TicketsController: ControllerBase
    {
        private const long MaxRequestBytes = 110L * 1024 * 1024;
        private readonly ITicketsService _service;
        public TicketsController (ITicketsService service)
        {
            _service = service;
        }
        [Authorize( Roles ="Tester")]
        [HttpPost]
        [Consumes("multipart/form-data")]
        [RequestSizeLimit(MaxRequestBytes)]
        [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
        public async Task <ActionResult<TicketListItemResponse>> Create(
            int projectId,
            [FromForm] CreateTicketRequest request)
        {
            var userId = int.Parse(User.FindFirst("sub")!.Value);
            var response = await _service.CreateAsync(projectId, userId, request);
            return StatusCode(StatusCodes.Status201Created, response);
        }
    }

}