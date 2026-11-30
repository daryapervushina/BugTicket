using BugTracker.Models.Enums;

namespace BugTracker.Services
{
    public static class ProjectAccess
    {
        public static bool CanRead(
            int authorId, DateTimeOffset? publishedAt, bool isMember, int userId, Role role)
        {
            return publishedAt == null
                ? role == Role.Developer && authorId == userId
                : role == Role.Tester
                    || (role == Role.Developer && (authorId == userId || isMember));
        }
    }
}