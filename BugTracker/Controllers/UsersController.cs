using BugTracker.DTOs.Users;
using BugTracker.Models.Enums;
using BugTracker.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BugTracker.Controllers
{
    [ApiController]
    [Route("api/users")]
    public class UsersController : ControllerBase
    {
        private readonly IUsersService _service;

        public UsersController(IUsersService service)
        {
            _service = service;
        }

        [Authorize(Roles = "Developer")]
        [HttpGet]
        public async Task<ActionResult<List<DeveloperResponse>>> Search([FromQuery] UserSearchRequest request)
        {
            return Ok(await _service.SearchDevelopersAsync(request));
        }

        [Authorize]
        [HttpGet("me")]
        public async Task<ActionResult<CurrentUserResponse>> GetCurrent()
        {
            var userId = int.Parse(User.FindFirst("sub")!.Value);
            var role = Enum.Parse<Role>(User.FindFirst("role")!.Value);
            return Ok(await _service.GetCurrentAsync(userId, role));
        }
    }
}
