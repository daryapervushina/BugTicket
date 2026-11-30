using BugTracker.DTOs.Users;
using BugTracker.Models.Enums;

namespace BugTracker.Services
{
    public interface IUsersService
    {
        Task<List<DeveloperResponse>> SearchDevelopersAsync(UserSearchRequest request);
        Task<CurrentUserResponse> GetCurrentAsync(int userId, Role role);
    }
}
