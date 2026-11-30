using BugTracker.Models.Enums;
using System.ComponentModel.DataAnnotations;

namespace BugTracker.DTOs.Users
{
    public class UserSearchRequest
    {
        [EnumDataType(typeof(Role))]
        public Role Role { get; set; } = Role.Developer;
        public string? Q { get; set; }
    }
}
