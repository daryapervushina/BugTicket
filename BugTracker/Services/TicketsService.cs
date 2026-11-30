using System.Text.Json;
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
            await _storage.ValidateAsync(request.Files);

            var ticket = new Ticket
            {
                ProjectId = projectId,
                AuthorId = userId,
                AssigneeId = request.AssigneeId,
                Title = request.Title.Trim(),
                Description = request.Description.Trim(),
                Steps = request.Steps.Trim(),
                BugStatus = BugStatus.NotFixed,
                ReviewStatus = ReviewStatus.NotFixed,
                Priority = request.Priority,
                Deadline = request.Deadline?.ToUniversalTime(),
                CreatedAt = now
            };

            ticket.History.Add(new TicketHistory
            {
                ActorId = userId,
                Type = TicketHistoryType.Created,
                CreatedAt = now
            });

            var notifications = new List<Notification>();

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

                await using var transaction = await _db.Database.BeginTransactionAsync();
                var projects = await _db.Projects
                    .FromSqlInterpolated($@"SELECT * FROM ""Projects"" WHERE ""Id"" = {projectId} FOR UPDATE")
                    .AsNoTracking()
                    .ToListAsync();
                var lockedProject = projects.SingleOrDefault()
                    ?? throw new NotFoundException("Project not found.");

                if (lockedProject.PublishedAt == null)
                {
                    throw new ForbiddenException("Tickets can only be created in published projects.");
                }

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
    
                var recipientIds = await _db.ProjectMembers.AsNoTracking()
                    .Where(member => member.ProjectId == projectId
                        && member.UserId != userId
                        && member.User.Roles.Any(role => role.Role == Role.Developer && !role.IsBlocked))
                    .Select(member => member.UserId)
                    .ToListAsync();
    
                notifications = recipientIds.Select(recipientId => new Notification
                {
                    UserId = recipientId,
                    Role = Role.Developer,
                    Type = NotificationType.TicketCreated,
                    ProjectId = projectId,
                    ProjectName = lockedProject.Name,
                    Ticket = ticket,
                    TicketTitle = ticket.Title,
                    CreatedAt = now
                }).ToList();
    
                _db.Tickets.Add(ticket);
                _db.Notifications.AddRange(notifications);
                await _db.SaveChangesAsync();
                await transaction.CommitAsync();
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
        public async Task<TicketDetailsResponse> GetByIdAsync(int ticketId, int userId, Role role)
        {
            var result = await _db.Tickets.AsNoTracking()
                .Where(ticket => ticket.Id == ticketId)
                .Select(ticket => new
                {
                    ticket.Project.AuthorId,
                    ticket.Project.PublishedAt,
                    IsMember = ticket.Project.Members.Any(member => member.UserId == userId),
                    Response = new TicketDetailsResponse
                    {
                        Id = ticket.Id,
                        ProjectId = ticket.ProjectId,
                        AuthorId = ticket.AuthorId,
                        Title = ticket.Title,
                        Description = ticket.Description,
                        Steps = ticket.Steps,
                        BugStatus = ticket.BugStatus,
                        ReviewStatus = ticket.ReviewStatus,
                        Priority = ticket.Priority,
                        Assignee = ticket.Assignee == null ? null : new TicketAssigneeResponse(
                            ticket.Assignee.Id, ticket.Assignee.FirstName, ticket.Assignee.LastName),
                        Deadline = ticket.Deadline,
                        CreatedAt = ticket.CreatedAt,
                        ClosedAt = ticket.ClosedAt,
                        Release = ticket.Release,
                        Links = ticket.Links,
                        ReturnReason = ticket.History
                            .Where(history => history.Type == TicketHistoryType.Returned)
                            .OrderByDescending(history => history.CreatedAt)
                            .ThenByDescending(history => history.Id)
                            .Select(history => history.Details)
                            .FirstOrDefault(),
                        Attachments = ticket.Attachments
                            .OrderBy(attachment => attachment.Id)
                            .Select(attachment => new TicketAttachmentResponse
                            {
                                Id = attachment.Id,
                                FileName = attachment.FileName,
                                ContentType = attachment.ContentType,
                                Size = attachment.Size,
                                UploadedAt = attachment.UploadedAt
                            }).ToList()
                    }
                })
                .SingleOrDefaultAsync()
                ?? throw new NotFoundException("Ticket not found.");

            if (!ProjectAccess.CanRead(result.AuthorId, result.PublishedAt, result.IsMember, userId, role))
            {
                throw new ForbiddenException("You do not have access to this project.");
            }

            foreach (var attachment in result.Response.Attachments)
            {
                attachment.Url = $"/api/tickets/{ticketId}/attachments/{attachment.Id}";
            }

            return result.Response;
        }

        public Task TakeAsync(int ticketId, int userId)
        {
            return ChangeAssignmentAsync(ticketId, userId, true);
        }

        public Task AbandonAsync(int ticketId, int userId)
        {
            return ChangeAssignmentAsync(ticketId, userId, false);
        }

        private async Task ChangeAssignmentAsync(int ticketId, int userId, bool take)
        {
            var projectId = await _db.Tickets.AsNoTracking()
                .Where(ticket => ticket.Id == ticketId)
                .Select(ticket => (int?)ticket.ProjectId)
                .SingleOrDefaultAsync()
                ?? throw new NotFoundException("Ticket not found.");

            var notifications = new List<Notification>();

            await using (var transaction = await _db.Database.BeginTransactionAsync())
            {
                var projects = await _db.Projects
                    .FromSqlInterpolated($@"SELECT * FROM ""Projects"" WHERE ""Id"" = {projectId} FOR UPDATE")
                    .AsNoTracking()
                    .ToListAsync();
                var project = projects.SingleOrDefault()
                    ?? throw new NotFoundException("Project not found.");

                if (project.PublishedAt == null
                    || !await _db.ProjectMembers.AnyAsync(member => member.ProjectId == projectId
                        && member.UserId == userId
                        && member.User.Roles.Any(role => role.Role == Role.Developer)))
                {
                    throw new ForbiddenException("You must be a developer of this published project.");
                }

                var tickets = await _db.Tickets
                    .FromSqlInterpolated($@"SELECT * FROM ""Tickets"" WHERE ""Id"" = {ticketId} FOR UPDATE")
                    .ToListAsync();
                var ticket = tickets.SingleOrDefault()
                    ?? throw new NotFoundException("Ticket not found.");

                if (ticket.ClosedAt != null || ticket.ReviewStatus == ReviewStatus.Fixed)
                {
                    throw new ConflictException("Closed tickets cannot be changed.");
                }

                if (take)
                {
                    if (ticket.AssigneeId != null && ticket.AssigneeId != userId)
                    {
                        throw new ConflictException("The ticket is already assigned to another developer.");
                    }
                    if (ticket.BugStatus != BugStatus.NotFixed)
                    {
                        throw new ConflictException("Only tickets with the NotFixed status can be taken.");
                    }

                    ticket.AssigneeId = userId;
                    ticket.BugStatus = BugStatus.InProgress;
                }
                else
                {
                    if (ticket.AssigneeId != userId)
                    {
                        throw new ForbiddenException("Only the assignee can abandon this ticket.");
                    }
                    if (ticket.BugStatus == BugStatus.Fixed)
                    {
                        throw new ConflictException("A ticket awaiting review cannot be abandoned.");
                    }

                    ticket.AssigneeId = null;
                    ticket.BugStatus = BugStatus.NotFixed;
                }

                var now = DateTimeOffset.UtcNow;
                ticket.History.Add(new TicketHistory
                {
                    ActorId = userId,
                    Type = take ? TicketHistoryType.Taken : TicketHistoryType.Abandoned,
                    CreatedAt = now
                });

                if (take)
                {
                    notifications.Add(new Notification
                    {
                        UserId = ticket.AuthorId,
                        Role = Role.Tester,
                        Type = NotificationType.TicketTaken,
                        ProjectId = projectId,
                        ProjectName = project.Name,
                        TicketId = ticket.Id,
                        TicketTitle = ticket.Title,
                        CreatedAt = now
                    });
                    _db.Notifications.AddRange(notifications);
                }

                await _db.SaveChangesAsync();
                await transaction.CommitAsync();
            }

            await _publisher.PublishAsync(notifications);
        }

        public Task ConfirmAsync(int ticketId, int userId)
        {
            return ReviewAsync(ticketId, userId, null);
        }

        public Task ReturnAsync(int ticketId, int userId, ReturnTicketRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Reason))
            {
                throw new ValidationException("A return reason is required.");
            }

            return ReviewAsync(ticketId, userId, request.Reason.Trim());
        }

        private async Task ReviewAsync(int ticketId, int userId, string? reason)
        {
            var projectId = await _db.Tickets.AsNoTracking()
                .Where(ticket => ticket.Id == ticketId)
                .Select(ticket => (int?)ticket.ProjectId)
                .SingleOrDefaultAsync()
                ?? throw new NotFoundException("Ticket not found.");

            var notifications = new List<Notification>();

            await using (var transaction = await _db.Database.BeginTransactionAsync())
            {
                var projects = await _db.Projects
                    .FromSqlInterpolated($@"SELECT * FROM ""Projects"" WHERE ""Id"" = {projectId} FOR UPDATE")
                    .AsNoTracking()
                    .ToListAsync();
                var project = projects.SingleOrDefault()
                    ?? throw new NotFoundException("Project not found.");

                if (project.PublishedAt == null)
                {
                    throw new ForbiddenException("Tickets can only be reviewed in published projects.");
                }

                var tickets = await _db.Tickets
                    .FromSqlInterpolated($@"SELECT * FROM ""Tickets"" WHERE ""Id"" = {ticketId} FOR UPDATE")
                    .ToListAsync();
                var ticket = tickets.SingleOrDefault()
                    ?? throw new NotFoundException("Ticket not found.");

                if (ticket.AssigneeId == userId)
                {
                    throw new ForbiddenException("You cannot review a ticket assigned to yourself.");
                }

                if (ticket.ClosedAt != null || ticket.ReviewStatus != ReviewStatus.NotFixed
                    || ticket.BugStatus != BugStatus.Fixed)
                {
                    throw new ConflictException("The ticket is not awaiting review.");
                }

                var now = DateTimeOffset.UtcNow;
                var confirmed = reason == null;

                if (confirmed)
                {
                    ticket.ReviewStatus = ReviewStatus.Fixed;
                    ticket.ClosedAt = now;
                }
                else
                {
                    ticket.BugStatus = BugStatus.NotFixed;
                }

                ticket.History.Add(new TicketHistory
                {
                    ActorId = userId,
                    Type = confirmed ? TicketHistoryType.Confirmed : TicketHistoryType.Returned,
                    Details = reason,
                    CreatedAt = now
                });

                if (ticket.AssigneeId is { } assigneeId)
                {
                    notifications.Add(new Notification
                    {
                        UserId = assigneeId,
                        Role = Role.Developer,
                        Type = confirmed ? NotificationType.TicketConfirmed : NotificationType.TicketReturned,
                        ProjectId = projectId,
                        ProjectName = project.Name,
                        TicketId = ticket.Id,
                        TicketTitle = ticket.Title,
                        CreatedAt = now
                    });
                    _db.Notifications.AddRange(notifications);
                }

                await _db.SaveChangesAsync();
                await transaction.CommitAsync();
            }

            await _publisher.PublishAsync(notifications);
        }

        public async Task<List<TicketHistoryResponse>> GetHistoryAsync(int ticketId, int userId, Role role)
        {
            var project = await _db.Tickets.AsNoTracking()
                .Where(ticket => ticket.Id == ticketId)
                .Select(ticket => new
                {
                    ticket.Project.AuthorId,
                    ticket.Project.PublishedAt,
                    IsMember = ticket.Project.Members.Any(member => member.UserId == userId)
                })
                .SingleOrDefaultAsync()
                ?? throw new NotFoundException("Ticket not found.");

            if (!ProjectAccess.CanRead(project.AuthorId, project.PublishedAt, project.IsMember, userId, role))
            {
                throw new ForbiddenException("You do not have access to this project.");
            }

            return await _db.Set<TicketHistory>().AsNoTracking()
                .Where(history => history.TicketId == ticketId)
                .OrderByDescending(history => history.CreatedAt)
                .ThenByDescending(history => history.Id)
                .Select(history => new TicketHistoryResponse
                {
                    Id = history.Id,
                    ActorId = history.ActorId,
                    ActorFirstName = history.Actor.FirstName,
                    ActorLastName = history.Actor.LastName,
                    Type = history.Type,
                    Details = history.Details,
                    CreatedAt = history.CreatedAt
                })
                .ToListAsync();
        }

        public async Task UpdateAsync(int ticketId, int userId, UpdateTicketRequest request)
        {
            var projectId = await _db.Tickets.AsNoTracking()
                .Where(ticket => ticket.Id == ticketId)
                .Select(ticket => (int?)ticket.ProjectId)
                .SingleOrDefaultAsync()
                ?? throw new NotFoundException("Ticket not found.");

            await using var transaction = await _db.Database.BeginTransactionAsync();

            var projects = await _db.Projects
                .FromSqlInterpolated($@"SELECT * FROM ""Projects"" WHERE ""Id"" = {projectId} FOR UPDATE")
                .AsNoTracking()
                .ToListAsync();
            var project = projects.SingleOrDefault()
                ?? throw new NotFoundException("Project not found.");

            if (project.PublishedAt == null)
            {
                throw new ForbiddenException("Tickets can only be edited in published projects.");
            }

            var tickets = await _db.Tickets
                .FromSqlInterpolated($@"SELECT * FROM ""Tickets"" WHERE ""Id"" = {ticketId} FOR UPDATE")
                .ToListAsync();
            var ticket = tickets.SingleOrDefault()
                ?? throw new NotFoundException("Ticket not found.");

            if (ticket.ClosedAt != null || ticket.ReviewStatus == ReviewStatus.Fixed)
            {
                throw new ConflictException("Closed tickets cannot be edited.");
            }

            var now = DateTimeOffset.UtcNow;
            var deadline = request.Deadline?.ToUniversalTime();
            if (deadline != ticket.Deadline && deadline is { } newDeadline && newDeadline <= now)
            {
                throw new ValidationException("Deadline must be in the future.");
            }

            if (request.AssigneeId is { } assigneeId
                && !await _db.ProjectMembers.AnyAsync(member => member.ProjectId == projectId
                    && member.UserId == assigneeId
                    && member.User.Roles.Any(role => role.Role == Role.Developer)))
            {
                throw new ValidationException("The assignee must be a developer of this project.");
            }

            var description = request.Description.Trim();
            var changes = new Dictionary<string, object>();

            if (ticket.Description != description)
            {
                changes.Add("description", new { OldValue = ticket.Description, NewValue = description });
                ticket.Description = description;
            }
            if (ticket.Priority != request.Priority)
            {
                changes.Add("priority", new
                {
                    OldValue = ticket.Priority?.ToString(),
                    NewValue = request.Priority?.ToString()
                });
                ticket.Priority = request.Priority;
            }
            if (ticket.Deadline != deadline)
            {
                changes.Add("deadline", new { OldValue = ticket.Deadline, NewValue = deadline });
                ticket.Deadline = deadline;
            }
            if (ticket.AssigneeId != request.AssigneeId)
            {
                changes.Add("assigneeId", new { OldValue = ticket.AssigneeId, NewValue = request.AssigneeId });
                ticket.AssigneeId = request.AssigneeId;
            }

            if (changes.Count > 0)
            {
                ticket.History.Add(new TicketHistory
                {
                    ActorId = userId,
                    Type = TicketHistoryType.Updated,
                    Details = JsonSerializer.Serialize(changes),
                    CreatedAt = now
                });
                await _db.SaveChangesAsync();
            }

            await transaction.CommitAsync();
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