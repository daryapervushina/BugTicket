using BugTracker.Models.Enums;
using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;
using TicketBugStatus = BugTracker.Models.Enums.BugStatus;

namespace BugTracker.DTOs.Tickets
{
    [JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
    public class UpdateTicketFixRequest : IValidatableObject
    {
        [JsonRequired]
        [EnumDataType(typeof(BugStatus))]
        [JsonConverter(typeof(JsonStringEnumConverter<BugStatus>))]
        public BugStatus BugStatus { get; set; }

        [JsonRequired]
        public string? Release { get; set; }

        [JsonRequired]
        [Required]
        public List<string> Links { get; set; } = new List<string>();

        public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
        {
            if (BugStatus == TicketBugStatus.Fixed)
            {
                if (string.IsNullOrWhiteSpace(Release))
                {
                    yield return new ValidationResult(
                        "A release is required for the Fixed status.", new[] { nameof(Release) });
                }
                if (Links == null || Links.Count == 0)
                {
                    yield return new ValidationResult(
                        "At least one commit or merge request link is required for the Fixed status.",
                        new[] { nameof(Links) });
                }
            }

            if (Links != null)
            {
                for (var index = 0; index < Links.Count; index++)
                {
                    var link = Links[index];
                    if (string.IsNullOrWhiteSpace(link)
                        || !Uri.TryCreate(link.Trim(), UriKind.Absolute, out var uri)
                        || (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp)
                        || (uri.Host != "github.com" && uri.Host != "gitlab.com"))
                    {
                        yield return new ValidationResult(
                            "Provide a valid HTTP or HTTPS link to GitHub or GitLab.", new[] { $"{nameof(Links)}[{index}]" });
                    }
                }
            }
        }
    }
}