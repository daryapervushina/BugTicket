namespace BugTracker.Services
{
    public record StoredAttachment(string StoredName, string FileName, string ContentType, long Size);

    public interface IAttachmentStorage
    {
        Task ValidateAsync(IReadOnlyCollection<IFormFile> files, int existingCount = 0);
        Task<StoredAttachment> SaveAsync(IFormFile file, CancellationToken cancellationToken = default);
        void Delete(IEnumerable<string> storedNames);
        Stream OpenRead(string storedName);
    }
}