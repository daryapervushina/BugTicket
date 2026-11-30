using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace BugTracker.DTOs.Tickets
{
    [JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
    public class ReturnTicketRequest
    {
        [Required(ErrorMessage = "A return reason is required.")]
        public string Reason { get; set; } = string.Empty;
    }
}
