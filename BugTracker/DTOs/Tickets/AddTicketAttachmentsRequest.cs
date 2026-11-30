using System.ComponentModel.DataAnnotations;

namespace BugTracker.DTOs.Tickets
{
    public class AddTicketAttachmentsRequest
    {
        [Required, MinLength(1)]
        public List<IFormFile> Files { get; set; } = new List<IFormFile>();
    }
}
