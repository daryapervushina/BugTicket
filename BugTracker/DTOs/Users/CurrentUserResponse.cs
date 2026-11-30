using BugTracker.Models.Enums;
using System.Text.Json.Serialization;

namespace BugTracker.DTOs.Users
{
    public class CurrentUserResponse
    {
        public int Id { get; set; }
        public string FirstName { get; set; } = string.Empty;
        public string LastName { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;

        [JsonConverter(typeof(JsonStringEnumConverter<Role>))]
        public Role Role { get; set; }
    }
}
