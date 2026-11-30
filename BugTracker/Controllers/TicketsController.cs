using BugTracker.Models.Enums;
using BugTracker.DTOs.Tickets;
using BugTracker.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BugTracker.Controllers
{
    [ApiController]
    [Route("api/tickets")]
    public class TicketsController: ControllerBase
    {
        private const long MaxRequestBytes = 110L * 1024 * 1024;
        private readonly ITicketsService _service;
        public TicketsController (ITicketsService service)
        {
            _service = service;
        }
        [Authorize(Roles = "Developer,Tester")]
        [HttpGet("~/api/projects/{projectId:int}/tickets")]
        public async Task<ActionResult<TicketPageResponse>> GetFiltered(
            int projectId, [FromQuery] TicketFilterRequest request)
        {
            var userId = int.Parse(User.FindFirst("sub")!.Value);
            var role = Enum.Parse<Role>(User.FindFirst("role")!.Value);
            return Ok(await _service.GetFilteredAsync(projectId, userId, role, request));
        }

        [Authorize(Roles = "Developer,Tester")]
        [HttpGet("{id:int}")]
        public async Task<ActionResult<TicketDetailsResponse>> GetById(int id)
        {
            var userId = int.Parse(User.FindFirst("sub")!.Value);
            var role = Enum.Parse<Role>(User.FindFirst("role")!.Value);
            return Ok(await _service.GetByIdAsync(id, userId, role));
        }

        [Authorize(Roles = "Developer")]
        [HttpPost("{id:int}/take")]
        public async Task<IActionResult> Take(int id)
        {
            var userId = int.Parse(User.FindFirst("sub")!.Value);
            await _service.TakeAsync(id, userId);
            return NoContent();
        }

        [Authorize(Roles = "Developer")]
        [HttpPost("{id:int}/abandon")]
        public async Task<IActionResult> Abandon(int id)
        {
            var userId = int.Parse(User.FindFirst("sub")!.Value);
            await _service.AbandonAsync(id, userId);
            return NoContent();
        }

        [Authorize(Roles = "Developer")]
        [HttpPatch("{id:int}")]
        public async Task<IActionResult> UpdateFix(int id, [FromBody] UpdateTicketFixRequest request)
        {
            var userId = int.Parse(User.FindFirst("sub")!.Value);
            await _service.UpdateFixAsync(id, userId, request);
            return NoContent();
        }

        [Authorize(Roles = "Tester")]
        [HttpPost("{id:int}/confirm")]
        public async Task<IActionResult> Confirm(int id)
        {
            var userId = int.Parse(User.FindFirst("sub")!.Value);
            await _service.ConfirmAsync(id, userId);
            return NoContent();
        }

        [Authorize(Roles = "Tester")]
        [HttpPost("{id:int}/return")]
        public async Task<IActionResult> Return(int id, [FromBody] ReturnTicketRequest request)
        {
            var userId = int.Parse(User.FindFirst("sub")!.Value);
            await _service.ReturnAsync(id, userId, request);
            return NoContent();
        }

        [Authorize(Roles = "Developer,Tester")]
        [HttpGet("{id:int}/history")]
        public async Task<ActionResult<List<TicketHistoryResponse>>> GetHistory(int id)
        {
            var userId = int.Parse(User.FindFirst("sub")!.Value);
            var role = Enum.Parse<Role>(User.FindFirst("role")!.Value);
            return Ok(await _service.GetHistoryAsync(id, userId, role));
        }

        [Authorize(Roles = "Tester")]
        [HttpPut("{id:int}")]
        public async Task<IActionResult> Update(int id, [FromBody] UpdateTicketRequest request)
        {
            var userId = int.Parse(User.FindFirst("sub")!.Value);
            await _service.UpdateAsync(id, userId, request);
            return NoContent();
        }
        [Authorize( Roles ="Tester")]
        [HttpPost("~/api/projects/{projectId:int}/tickets")]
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