using BugTracker.Common.Exceptions;
using BugTracker.Data;
using BugTracker.DTOs.Tickets;
using BugTracker.Models;
using BugTracker.Models.Enums;
using Microsoft.EntityFrameworkCore;
using BugTracker.Models;
using BugTracker.Models.Enums;

namespace BugTracker.Services
{
    public class TicketsService : ITicketsService
    {
        private readonly AppDbContext _db;
        private readonly IAttachmentStorage _storage;
        private readonly INotificationPublisher _publisher;

        public TicketsService(AppDbContext db, IAttachmentStorage storage, INotificationPublisher publisher)
        {
            _db = db;
            _storage = storage;
            _publisher = publisher;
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
                .Select(project => new { project.Name, project.PublishedAt })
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

            ticket.History.Add(new TicketHistory
            {
                ActorId = userId,
                Type = TicketHistoryType.Created,
                CreatedAt = now
            });

            var recipientIds = await _db.ProjectMembers.AsNoTracking()
                .Where(member => member.ProjectId == projectId
                    && member.UserId != userId
                    && member.User.Roles.Any(role => role.Role == Role.Developer && !role.IsBlocked))
                .Select(member => member.UserId)
                .ToListAsync();

            var notifications = recipientIds.Select(recipientId => new Notification
            {
                UserId = recipientId,
                Role = Role.Developer,
                Type = NotificationType.TicketCreated,
                ProjectId = projectId,
                ProjectName = project.Name,
                Ticket = ticket,
                TicketTitle = ticket.Title,
                CreatedAt = now
            }).ToList();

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
                _db.Notifications.AddRange(notifications);
                await _db.SaveChangesAsync();
            }
            catch
            {
                _storage.Delete(storedNames);
                throw;
            }

            await _publisher.PublishAsync(notifications);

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
        public async Task<AttachmentFile> GetAttachmentAsync(
    int ticketId, int attachmentId, int userId, Role role)
        {
            var attachment = await _db.TicketAttachments.AsNoTracking()
                .Where(attachment => attachment.Id == attachmentId && attachment.TicketId == ticketId)
                .Select(attachment => new
                {
                    attachment.FileName,
                    attachment.StoredName,
                    attachment.ContentType,
                    attachment.Ticket.Project.AuthorId,
                    attachment.Ticket.Project.PublishedAt,
                    IsMember = attachment.Ticket.Project.Members.Any(member => member.UserId == userId)
                })
                .SingleOrDefaultAsync()
                ?? throw new NotFoundException("Attachment not found.");

            if (!ProjectAccess.CanRead(attachment.AuthorId, attachment.PublishedAt, attachment.IsMember, userId, role))
            {
                throw new ForbiddenException("You do not have access to this project.");
            }

            return new AttachmentFile(
                _storage.OpenRead(attachment.StoredName), attachment.FileName, attachment.ContentType);
        }
    }
}