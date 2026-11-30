using System.ComponentModel.DataAnnotations;
using BugTracker.Models.Enums;

namespace BugTracker.DTOs.Tickets
{
    public class CreateTicketRequest: IValidatableObject
    {
        private const int MaxFileNameLength = 255;
        [Required, StringLength(100)]
        public string Title { get; set; } = string.Empty;

        public string Description { get; set; } = string.Empty;

        [Required]
        public string Steps { get; set; } = string.Empty;

        public int? AssigneeId { get; set; }

        [EnumDataType(typeof(TicketPriority))]
        public TicketPriority? Priority { get; set; }

        public DateTimeOffset? Deadline { get; set; }

        [Required, MinLength(1)]
        public List<IFormFile> Files { get; set; } = new();
        public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
        {
            if (Files.Any(file => file.FileName.Length > MaxFileNameLength))
            {
                yield return new ValidationResult(
                    $"File name must not exceed {MaxFileNameLength} characters.",
                    new[] { nameof(Files) });
            }
        }
    }
}