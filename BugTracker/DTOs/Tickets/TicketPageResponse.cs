namespace BugTracker.DTOs.Tickets
{
    public class TicketPageResponse
    {
        public List<TicketListItemResponse> Items { get; set; } = new List<TicketListItemResponse>();
        public int TotalCount { get; set; }
        public int Page { get; set; }
        public int PageSize { get; set; }
    }
}
