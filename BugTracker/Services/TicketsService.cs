using BugTracker.Common.Exceptions;
using BugTracker.Data;
using BugTracker.DTOs.Tickets;
using BugTracker.Models;
using BugTracker.Models.Enums;
using Microsoft.EntityFrameworkCore;

namespace BugTracker.Services
{
    public class TicketsService : ITicketsService
    {
        private readonly AppDbContext _db;
        private readonly IAttachmentStorage _storage;

        public TicketsService(AppDbContext db, IAttachmentStorage storage)
        {
            _db = db;
            _storage = storage;
        }

        public async Task<List<TicketListItemResponse>> GetProjectTicketsAsync(int projectId)
        {
            return await _db.Tickets.AsNoTracking()
                .Where(ticket => ticket.ProjectId == projectId)
                .OrderByDescending(ticket => ticket.CreatedAt)
                .ThenByDescending(ticket => ticket.Id)
                .Select(ticket => new TicketListItemResponse
                {
                    Id = ticket.Id,
                    Title = ticket.Title,
                    BugStatus = ticket.BugStatus,
                    ReviewStatus = ticket.ReviewStatus,
                    Priority = ticket.Priority,
                    Assignee = ticket.Assignee == null ? null : new TicketAssigneeResponse(
                        ticket.Assignee.Id, ticket.Assignee.FirstName, ticket.Assignee.LastName),
                    Deadline = ticket.Deadline
                })
                .ToListAsync();
        }

        public async Task<TicketListItemResponse> CreateAsync(
            int projectId, int userId, CreateTicketRequest request)
        {
            var project = await _db.Projects.AsNoTracking()
                .Where(project => project.Id == projectId)
                .Select(project => new { project.PublishedAt })
                .SingleOrDefaultAsync()
                ?? throw new NotFoundException("Project not found.");

            if (project.PublishedAt == null)
            {
                throw new ForbiddenException("Tickets can only be created in published projects.");
            }

            var now = DateTimeOffset.UtcNow;
            if (request.Deadline is { } deadline && deadline <= now)
            {
                throw new ValidationException("Deadline must be in the future.");
            }

            TicketAssigneeResponse? assignee = null;
            if (request.AssigneeId is { } assigneeId)
            {
                assignee = await _db.ProjectMembers.AsNoTracking()
                    .Where(member => member.ProjectId == projectId
                        && member.UserId == assigneeId
                        && member.User.Roles.Any(role => role.Role == Role.Developer && !role.IsBlocked))
                    .Select(member => new TicketAssigneeResponse(
                        member.User.Id, member.User.FirstName, member.User.LastName))
                    .SingleOrDefaultAsync()
                    ?? throw new ValidationException("The assignee must be an active developer of this project.");
            }

            await _storage.ValidateAsync(request.Files);

            var ticket = new Ticket
            {
                ProjectId = projectId,
                AuthorId = userId,
                AssigneeId = assignee?.Id,
                Title = request.Title.Trim(),
                Description = request.Description.Trim(),
                Steps = request.Steps.Trim(),
                BugStatus = BugStatus.NotFixed,
                ReviewStatus = ReviewStatus.NotFixed,
                Priority = request.Priority,
                Deadline = request.Deadline,
                CreatedAt = now
            };

            var storedNames = new List<string>();
            try
            {
                foreach (var file in request.Files)
                {
                    var stored = await _storage.SaveAsync(file);
                    storedNames.Add(stored.StoredName);
                    ticket.Attachments.Add(new TicketAttachment
                    {
                        FileName = stored.FileName,
                        StoredName = stored.StoredName,
                        ContentType = stored.ContentType,
                        Size = stored.Size,
                        UploadedAt = now
                    });
                }

                _db.Tickets.Add(ticket);
                await _db.SaveChangesAsync();
            }
            catch
            {
                _storage.Delete(storedNames);
                throw;
            }

            return new TicketListItemResponse
            {
                Id = ticket.Id,
                Title = ticket.Title,
                BugStatus = ticket.BugStatus,
                ReviewStatus = ticket.ReviewStatus,
                Priority = ticket.Priority,
                Assignee = assignee,
                Deadline = ticket.Deadline
            };
        }
    }
}