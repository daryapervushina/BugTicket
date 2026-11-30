using BugTracker.Models.Enums;
using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace BugTracker.DTOs.Tickets
{
    [JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
    public class UpdateTicketRequest
    {
        [JsonRequired]
        [Required(AllowEmptyStrings = true)]
        public string Description { get; set; } = string.Empty;

        [JsonRequired]
        [EnumDataType(typeof(TicketPriority))]
        [JsonConverter(typeof(JsonStringEnumConverter<TicketPriority>))]
        public TicketPriority? Priority { get; set; }

        [JsonRequired]
        public DateTimeOffset? Deadline { get; set; }

        [JsonRequired]
        [Range(1, int.MaxValue)]
        public int? AssigneeId { get; set; }
    }
}