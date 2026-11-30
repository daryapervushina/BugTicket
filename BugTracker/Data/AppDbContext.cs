using BugTracker.Models;
using Microsoft.EntityFrameworkCore;

namespace BugTracker.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options)
            : base(options)
        {
        }

        public DbSet<Ticket> Tickets => Set<Ticket>();
        public DbSet<User> Users => Set<User>();
        public DbSet<UserRole> UserRoles => Set<UserRole>();
        public DbSet<Project> Projects => Set<Project>();
        public DbSet<Notification> Notifications => Set<Notification>();
        public DbSet<ProjectMember> ProjectMembers => Set<ProjectMember>();
        public DbSet<TicketAttachment> TicketAttachments => Set<TicketAttachment>();
        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            modelBuilder.Entity<Ticket>().Property(ticket => ticket.Title).HasMaxLength(100);

            modelBuilder.Entity<Ticket>()
                .HasOne(ticket => ticket.Project)
                .WithMany(project => project.Tickets)
                .HasForeignKey(ticket => ticket.ProjectId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<Ticket>()
                .HasOne(ticket => ticket.Author)
                .WithMany()
                .HasForeignKey(ticket => ticket.AuthorId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Ticket>()
                .HasOne(ticket => ticket.Assignee)
                .WithMany()
                .HasForeignKey(ticket => ticket.AssigneeId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Project>()
                .HasIndex(project => new { project.AuthorId, project.CreationRequestId })
                .IsUnique();

            modelBuilder.Entity<User>()
                .HasIndex(user => user.Email)
                .IsUnique();

            modelBuilder.Entity<UserRole>()
                .HasKey(userRole => new { userRole.UserId, userRole.Role });

            modelBuilder.Entity<ProjectMember>()
                .HasKey(member => new { member.ProjectId, member.UserId });


            modelBuilder.Entity<Project>()
                .HasOne(project => project.Author)
                .WithMany(user => user.AuthoredProjects)
                .HasForeignKey(project => project.AuthorId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<ProjectMember>()
                .HasOne(member => member.User)
                .WithMany(user => user.ProjectMemberships)
                .HasForeignKey(member => member.UserId);
            modelBuilder.Entity<TicketAttachment>(entity =>
            {
                entity.HasIndex(attachment => attachment.StoredName).IsUnique();
                entity.HasOne(attachment => attachment.Ticket)
                    .WithMany(ticket => ticket.Attachments)
                    .HasForeignKey(attachment => attachment.TicketId)
                    .OnDelete(DeleteBehavior.Cascade);
            });
            modelBuilder.Entity<TicketHistory>(entity =>
            {
                entity.HasIndex(history => new { history.TicketId, history.CreatedAt });
                entity.HasOne(history => history.Ticket)
                    .WithMany(ticket => ticket.History)
                    .HasForeignKey(history => history.TicketId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasOne(history => history.Actor)
                    .WithMany()
                    .HasForeignKey(history => history.ActorId)
                    .OnDelete(DeleteBehavior.Restrict);
            });

            modelBuilder.Entity<Notification>(entity =>
            {
                entity.HasIndex(notification => new { notification.UserId, notification.Role, notification.CreatedAt });
                entity.HasOne(notification => notification.User)
                    .WithMany()
                    .HasForeignKey(notification => notification.UserId)
                    .OnDelete(DeleteBehavior.Cascade);
                entity.HasOne(notification => notification.Ticket)
                    .WithMany()
                    .HasForeignKey(notification => notification.TicketId)
                    .OnDelete(DeleteBehavior.Cascade);
            });
        }
    }
}