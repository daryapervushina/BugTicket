using BugTracker.Models.Enums;
using System.ComponentModel.DataAnnotations;

namespace BugTracker.DTOs.Tickets
{
    public class TicketFilterRequest
    {
        [EnumDataType(typeof(BugStatus))]
        public BugStatus? BugStatus { get; set; }
        [EnumDataType(typeof(ReviewStatus))]
        public ReviewStatus? ReviewStatus { get; set; }
        [EnumDataType(typeof(TicketPriority))]
        public TicketPriority? Priority { get; set; }
        public bool OnlyMine { get; set; }
        [Range(1, 1000000)]
        public int Page { get; set; } = 1;
        [Range(1, 100)]
        public int PageSize { get; set; } = 20;
    }
}
