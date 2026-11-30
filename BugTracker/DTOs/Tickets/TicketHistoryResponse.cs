using BugTracker.Models.Enums;
using System.Text.Json.Serialization;

namespace BugTracker.DTOs.Tickets
{
    public class TicketHistoryResponse
    {
        public int Id { get; set; }
        public int ActorId { get; set; }
        public string ActorFirstName { get; set; } = string.Empty;
        public string ActorLastName { get; set; } = string.Empty;

        [JsonConverter(typeof(JsonStringEnumConverter<TicketHistoryType>))]
        public TicketHistoryType Type { get; set; }

        public string? Details { get; set; }
        public DateTimeOffset CreatedAt { get; set; }
    }
}
