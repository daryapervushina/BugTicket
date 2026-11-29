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
        Task<AttachmentFile> GetAttachmentAsync(int ticketId, int attachmentId, int userId, Role role);
    }
}