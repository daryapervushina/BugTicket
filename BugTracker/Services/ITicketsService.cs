using BugTracker.DTOs.Tickets;

namespace BugTracker.Services
{
    public interface ITicketsService
    {
        Task<List<TicketListItemResponse>> GetProjectTicketsAsync(int projectId);
        Task<TicketListItemResponse> CreateAsync(
            int projectId,
            int userId,
            CreateTicketRequest request);
    }
}