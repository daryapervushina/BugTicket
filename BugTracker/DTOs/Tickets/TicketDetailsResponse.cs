namespace BugTracker.DTOs.Tickets
{
    public class TicketDetailsResponse : TicketListItemResponse
    {
        public int ProjectId { get; set; }
        public int AuthorId { get; set; }
        public string Description { get; set; } = string.Empty;
        public string Steps { get; set; } = string.Empty;
        public DateTimeOffset CreatedAt { get; set; }
        public DateTimeOffset? ClosedAt { get; set; }
        public string? Release { get; set; }
        public List<string> Links { get; set; } = new List<string>();
        public string? ReturnReason { get; set; }
        public List<TicketAttachmentResponse> Attachments { get; set; } = new List<TicketAttachmentResponse>();
    }
}
