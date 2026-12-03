using BugTracker.Common.Exceptions;
using BugTracker.Data;
using BugTracker.DTOs.Users;
using BugTracker.Models.Enums;
using Microsoft.EntityFrameworkCore;

namespace BugTracker.Services
{
    public class UsersService : IUsersService
    {
        private readonly AppDbContext _db;

        public UsersService(AppDbContext db)
        {
            _db = db;
        }

        public async Task<List<DeveloperResponse>> SearchDevelopersAsync(UserSearchRequest request)
        {
            if (request.Role != Role.Developer)
            {
                throw new ValidationException("Only searching for developers is supported.");
            }

            var query = _db.Users.AsNoTracking()
                .Where(user => user.Roles.Any(role => role.Role == Role.Developer));

            if (!string.IsNullOrWhiteSpace(request.Q))
            {
                var search = request.Q.Trim().ToLower();
                query = query.Where(user => user.FirstName.ToLower().Contains(search)
                    || user.LastName.ToLower().Contains(search)
                    || (user.FirstName + " " + user.LastName).ToLower().Contains(search));
            }

            return await query.OrderBy(user => user.LastName).ThenBy(user => user.FirstName)
                .ThenBy(user => user.Id)
                .Select(user => new DeveloperResponse(user.Id, user.FirstName, user.LastName, user.Email))
                .ToListAsync();
        }

        public async Task<CurrentUserResponse> GetCurrentAsync(int userId, Role role)
        {
            return await _db.Users.AsNoTracking()
                .Where(user => user.Id == userId)
                .Select(user => new CurrentUserResponse
                {
                    Id = user.Id,
                    FirstName = user.FirstName,
                    LastName = user.LastName,
                    Email = user.Email,
                    Role = role
                })
                .SingleOrDefaultAsync()
                ?? throw new NotFoundException("User not found.");
        }
    }
}
