using BugTracker.Common.Exceptions;
using BugTracker.Options;
using Microsoft.Extensions.Options;

namespace BugTracker.Services
{
    public class AttachmentStorage : IAttachmentStorage
    {
        private static readonly Dictionary<string, string> AllowedTypes = new(StringComparer.OrdinalIgnoreCase)
        {
            [".png"] = "image/png",
            [".jpg"] = "image/jpeg",
            [".jpeg"] = "image/jpeg",
            [".txt"] = "text/plain"
        };

        private static ReadOnlySpan<byte> PngSignature => new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };
        private static ReadOnlySpan<byte> JpegSignature => new byte[] { 0xFF, 0xD8, 0xFF };

        private const int HeaderSize = 8192;

        private readonly AttachmentOptions _options;
        private readonly string _root; 

        public AttachmentStorage(IOptions<AttachmentOptions> options, IWebHostEnvironment environment)
        {
            _options = options.Value;
            _root = Path.IsPathRooted(_options.RootPath)
                ? _options.RootPath
                : Path.Combine(environment.ContentRootPath, _options.RootPath);
            Directory.CreateDirectory(_root);
        }

        public async Task ValidateAsync(IReadOnlyCollection<IFormFile> files, int existingCount = 0)
        {
            if (files.Count == 0)
            {
                throw new ValidationException("Attach at least one file.");
            }
            if (files.Count > _options.MaxFilesPerTicket - existingCount)
            {
                throw new ValidationException($"No more than {_options.MaxFilesPerTicket} files can be attached.");
            }

            foreach (var file in files)
            {
                var name = GetDisplayName(file);
                var extension = Path.GetExtension(name);

                if (name.Length > 255 || !AllowedTypes.ContainsKey(extension)
                    || file.Length == 0
                    || file.Length > _options.MaxFileSizeBytes)
                {
                    throw new ValidationException(
                        $"File \"{name}\" is not supported. Allowed: PNG, JPG, TXT up to {_options.MaxFileSizeBytes / (1024 * 1024)} MB.");
                }

                var buffer = new byte[HeaderSize];
                await using var stream = file.OpenReadStream();
                var read = await stream.ReadAtLeastAsync(buffer, buffer.Length, throwOnEndOfStream: false);
                var head = new ReadOnlySpan<byte>(buffer, 0, read);

                var contentMatches = extension.ToLowerInvariant() switch
                {
                    ".png" => head.StartsWith(PngSignature),
                    ".jpg" or ".jpeg" => head.StartsWith(JpegSignature),
                    _ => head.IndexOf((byte)0) < 0
                };

                if (!contentMatches)
                {
                    throw new ValidationException($"File \"{name}\" is not supported.");
                }
            }
        }

        public async Task<StoredAttachment> SaveAsync(IFormFile file, CancellationToken cancellationToken = default)
        {
            var name = GetDisplayName(file);
            var extension = Path.GetExtension(name).ToLowerInvariant();
            var storedName = $"{Guid.NewGuid():N}{extension}";

            var path = Path.Combine(_root, storedName);
            try
            {
                await using (var target = new FileStream(path, FileMode.CreateNew, FileAccess.Write,
                    FileShare.None, 81920, useAsync: true))
                {
                    await file.CopyToAsync(target, cancellationToken);
                }
            }
            catch
            {
                File.Delete(path);
                throw;
            }

      
            return new StoredAttachment(storedName, name, AllowedTypes[extension], file.Length);
        }
        public Stream OpenRead(string storedName)
        {
            var path = Path.Combine(_root, storedName);
            try
            {
                return new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, useAsync: true);
            }
            catch (Exception ex) when (ex is FileNotFoundException or DirectoryNotFoundException)
            {
                throw new NotFoundException("Attachment file is missing.");
            }
        }
        public void Delete(IEnumerable<string> storedNames)
        {
            foreach (var storedName in storedNames)
            {
                try
                {
                    File.Delete(Path.Combine(_root, storedName));
                }
                catch (IOException)
                {
                }
            }
        }

        private static string GetDisplayName(IFormFile file)
        {
            return Path.GetFileName(file.FileName.Replace('\\', '/'));
        }
    }
}