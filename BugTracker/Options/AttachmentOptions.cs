namespace BugTracker.Options
{
    public class AttachmentOptions
    {
        public const string SectionName = "Attachments";
        public string RootPath { get; set; } = "uploads";
        public long MaxFileSizeBytes { get; set; } = 10 * 1024 * 1024;
        public int MaxFilesPerTicket { get; set; } = 10;
    }
}