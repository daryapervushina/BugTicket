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
                Description = request.Description?.Trim() ?? string.Empty,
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

        public async Task UpdateFixAsync(int ticketId, int userId, UpdateTicketFixRequest request)
        {
            var projectId = await _db.Tickets.AsNoTracking()
                .Where(ticket => ticket.Id == ticketId)
                .Select(ticket => (int?)ticket.ProjectId)
                .SingleOrDefaultAsync()
                ?? throw new NotFoundException("Ticket not found.");

            var notifications = new List<Notification>();

            await using var transaction = await _db.Database.BeginTransactionAsync();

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

            if (ticket.AssigneeId != userId)
            {
                throw new ForbiddenException("Only the assignee can update the fix.");
            }
            if (ticket.ClosedAt != null || ticket.ReviewStatus == ReviewStatus.Fixed)
            {
                throw new ConflictException("Closed tickets cannot be changed.");
            }
            if (ticket.BugStatus == BugStatus.NotFixed)
            {
                throw new ConflictException("Take the ticket into work before updating the fix.");
            }

            var release = string.IsNullOrWhiteSpace(request.Release) ? null : request.Release.Trim();
            var links = request.Links.Select(link => link.Trim()).Distinct().ToList();
            var changes = new List<string>();
            var statusChanged = ticket.BugStatus != request.BugStatus;

            if (statusChanged)
            {
                changes.Add($"Bug status: {ticket.BugStatus} -> {request.BugStatus}.");
                ticket.BugStatus = request.BugStatus;
            }
            if (ticket.Release != release)
            {
                changes.Add($"Release: {ticket.Release ?? "none"} -> {release ?? "none"}.");
                ticket.Release = release;
            }
            if (!ticket.Links.SequenceEqual(links))
            {
                changes.Add($"Links: [{string.Join(", ", ticket.Links)}] -> [{string.Join(", ", links)}].");
                ticket.Links = links;
            }

            if (changes.Count > 0)
            {
                ticket.History.Add(new TicketHistory
                {
                    ActorId = userId,
                    Type = statusChanged ? TicketHistoryType.StatusChanged : TicketHistoryType.Updated,
                    Details = string.Join("\n", changes),
                    CreatedAt = DateTimeOffset.UtcNow
                });
                if (statusChanged && request.BugStatus == BugStatus.Fixed)
                {
                    var notification = new Notification
                    {
                        UserId = ticket.AuthorId,
                        Role = Role.Tester,
                        Type = NotificationType.TicketFixed,
                        ProjectId = ticket.ProjectId,
                        ProjectName = project.Name,
                        TicketId = ticket.Id,
                        TicketTitle = ticket.Title,
                        CreatedAt = DateTimeOffset.UtcNow
                    };
                    notifications.Add(notification);
                    _db.Notifications.Add(notification);
                }

                await _db.SaveChangesAsync();
            }

            await transaction.CommitAsync();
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
            var changes = new List<string>();

            if (ticket.Description != description)
            {
                changes.Add($"Description: {ticket.Description} -> {description}.");
                ticket.Description = description;
            }
            if (ticket.Priority != request.Priority)
            {
                changes.Add($"Priority: {ticket.Priority?.ToString() ?? "none"} -> {request.Priority?.ToString() ?? "none"}.");
                ticket.Priority = request.Priority;
            }
            if (ticket.Deadline != deadline)
            {
                changes.Add($"Deadline: {ticket.Deadline?.ToString("O") ?? "none"} -> {deadline?.ToString("O") ?? "none"}.");
                ticket.Deadline = deadline;
            }
            if (ticket.AssigneeId != request.AssigneeId)
            {
                changes.Add($"Assignee ID: {ticket.AssigneeId?.ToString() ?? "none"} -> {request.AssigneeId?.ToString() ?? "none"}.");
                ticket.AssigneeId = request.AssigneeId;
            }

            if (changes.Count > 0)
            {
                ticket.History.Add(new TicketHistory
                {
                    ActorId = userId,
                    Type = TicketHistoryType.Updated,
                    Details = string.Join("\n", changes),
                    CreatedAt = now
                });
                await _db.SaveChangesAsync();
            }

            await transaction.CommitAsync();
        }
        public async Task<TicketPageResponse> GetFilteredAsync(
            int projectId, int userId, Role role, TicketFilterRequest request)
        {
            var project = await _db.Projects.AsNoTracking()
                .Where(project => project.Id == projectId)
                .Select(project => new
                {
                    project.AuthorId,
                    project.PublishedAt,
                    IsMember = project.Members.Any(member => member.UserId == userId)
                }).SingleOrDefaultAsync()
                ?? throw new NotFoundException("Project not found.");

            if (!ProjectAccess.CanRead(project.AuthorId, project.PublishedAt, project.IsMember, userId, role))
            {
                throw new ForbiddenException("You do not have access to this project.");
            }
            if (request.OnlyMine && role != Role.Developer)
            {
                throw new ValidationException("OnlyMine is available to developers only.");
            }

            var response = new TicketPageResponse { Page = request.Page, PageSize = request.PageSize };
            if (project.PublishedAt == null)
            {
                return response;
            }

            var query = _db.Tickets.AsNoTracking().Where(ticket => ticket.ProjectId == projectId);
            if (request.BugStatus is { } bugStatus)
            {
                query = query.Where(ticket => ticket.BugStatus == bugStatus);
            }
            if (request.ReviewStatus is { } reviewStatus)
            {
                query = query.Where(ticket => ticket.ReviewStatus == reviewStatus);
            }
            if (request.Priority is { } priority)
            {
                query = query.Where(ticket => ticket.Priority == priority);
            }
            if (request.OnlyMine)
            {
                query = query.Where(ticket => ticket.AssigneeId == userId);
            }

            response.TotalCount = await query.CountAsync();
            response.Items = await query.OrderByDescending(ticket => ticket.CreatedAt)
                .ThenByDescending(ticket => ticket.Id)
                .Skip((request.Page - 1) * request.PageSize)
                .Take(request.PageSize)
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
                }).ToListAsync();
            return response;
        }

        public async Task<List<TicketAttachmentResponse>> AddAttachmentsAsync(
            int ticketId, int userId, AddTicketAttachmentsRequest request)
        {
            var storedNames = new List<string>();
            var attachments = new List<TicketAttachment>();

            try
            {
                await using var transaction = await _db.Database.BeginTransactionAsync();
                var ticket = await LockTicketForAttachmentsAsync(ticketId);
                var existingCount = await _db.TicketAttachments.CountAsync(attachment => attachment.TicketId == ticketId);
                await _storage.ValidateAsync(request.Files, existingCount);
                var now = DateTimeOffset.UtcNow;

                foreach (var file in request.Files)
                {
                    var stored = await _storage.SaveAsync(file);
                    storedNames.Add(stored.StoredName);
                    var attachment = new TicketAttachment
                    {
                        TicketId = ticketId,
                        FileName = stored.FileName,
                        StoredName = stored.StoredName,
                        ContentType = stored.ContentType,
                        Size = stored.Size,
                        UploadedAt = now
                    };
                    attachments.Add(attachment);
                    _db.TicketAttachments.Add(attachment);
                }

                ticket.History.Add(new TicketHistory
                {
                    ActorId = userId,
                    Type = TicketHistoryType.Updated,
                    Details = $"Attachments added: {string.Join(", ", attachments.Select(attachment => attachment.FileName))}.",
                    CreatedAt = now
                });
                await _db.SaveChangesAsync();
                await transaction.CommitAsync();
            }
            catch
            {
                _storage.Delete(storedNames);
                throw;
            }

            return attachments.Select(attachment => new TicketAttachmentResponse
            {
                Id = attachment.Id,
                FileName = attachment.FileName,
                ContentType = attachment.ContentType,
                Size = attachment.Size,
                UploadedAt = attachment.UploadedAt,
                Url = $"/api/tickets/{ticketId}/attachments/{attachment.Id}"
            }).ToList();
        }

        public async Task DeleteAttachmentAsync(int ticketId, int attachmentId, int userId)
        {
            string storedName;
            await using (var transaction = await _db.Database.BeginTransactionAsync())
            {
                var ticket = await LockTicketForAttachmentsAsync(ticketId);
                var attachment = await _db.TicketAttachments
                    .SingleOrDefaultAsync(attachment => attachment.Id == attachmentId && attachment.TicketId == ticketId)
                    ?? throw new NotFoundException("Attachment not found.");

                var count = await _db.TicketAttachments.CountAsync(attachment => attachment.TicketId == ticketId);
                if (count <= 1)
                {
                    throw new ConflictException("The last attachment cannot be deleted.");
                }

                storedName = attachment.StoredName;
                _db.TicketAttachments.Remove(attachment);
                ticket.History.Add(new TicketHistory
                {
                    ActorId = userId,
                    Type = TicketHistoryType.Updated,
                    Details = $"Attachment deleted: {attachment.FileName} (ID: {attachment.Id}).",
                    CreatedAt = DateTimeOffset.UtcNow
                });

                await _db.SaveChangesAsync();
                await transaction.CommitAsync();
            }

            _storage.Delete(new[] { storedName });
        }

        private async Task<Ticket> LockTicketForAttachmentsAsync(int ticketId)
        {
            var projectId = await _db.Tickets.AsNoTracking()
                .Where(ticket => ticket.Id == ticketId)
                .Select(ticket => (int?)ticket.ProjectId)
                .SingleOrDefaultAsync()
                ?? throw new NotFoundException("Ticket not found.");

            var projects = await _db.Projects
                .FromSqlInterpolated($@"SELECT * FROM ""Projects"" WHERE ""Id"" = {projectId} FOR UPDATE")
                .AsNoTracking().ToListAsync();
            var project = projects.SingleOrDefault()
                ?? throw new NotFoundException("Project not found.");
            if (project.PublishedAt == null)
            {
                throw new ForbiddenException("Attachments can only be changed in published projects.");
            }

            var tickets = await _db.Tickets
                .FromSqlInterpolated($@"SELECT * FROM ""Tickets"" WHERE ""Id"" = {ticketId} FOR UPDATE")
                .ToListAsync();
            var ticket = tickets.SingleOrDefault()
                ?? throw new NotFoundException("Ticket not found.");
            if (ticket.ClosedAt != null || ticket.ReviewStatus == ReviewStatus.Fixed)
            {
                throw new ConflictException("Attachments of closed tickets cannot be changed.");
            }

            return ticket;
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