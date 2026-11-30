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
