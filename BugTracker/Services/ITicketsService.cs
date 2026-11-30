using BugTracker.DTOs.Tickets;
using BugTracker.Models.Enums;

namespace BugTracker.Services
{
    public record AttachmentFile(Stream Content, string FileName, string ContentType);
    public interface ITicketsService
    {
        Task<List<TicketListItemResponse>> GetProjectTicketsAsync(int projectId);
        Task<TicketListItemResponse> CreateAsync(
            int projectId,
            int userId,
            CreateTicketRequest request);
        Task<TicketDetailsResponse> GetByIdAsync(int ticketId, int userId, Role role);
        Task TakeAsync(int ticketId, int userId);
        Task AbandonAsync(int ticketId, int userId);
        Task ConfirmAsync(int ticketId, int userId);
        Task ReturnAsync(int ticketId, int userId, ReturnTicketRequest request);
        Task<List<TicketHistoryResponse>> GetHistoryAsync(int ticketId, int userId, Role role);
        Task UpdateAsync(int ticketId, int userId, UpdateTicketRequest request);
        Task<AttachmentFile> GetAttachmentAsync(int ticketId, int attachmentId, int userId, Role role);
    }
}