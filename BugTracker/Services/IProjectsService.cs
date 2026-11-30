using BugTracker.Models.Enums;
using BugTracker.DTOs.Projects;

namespace BugTracker.Services
{
    public interface IProjectsService
    {
        Task<ProjectDetailsResponse> GetByIdAsync(int projectId, int userId, Role role);
        Task<List<ProjectListItemResponse>> GetDeveloperProjectsAsync(int userId);
        Task<List<TesterProjectListItemResponse>> GetTesterProjectsAsync();
        Task<ProjectResponse> PublishAsync(int projectId, int userId);
        Task<ProjectResponse> UpdateAsync(int projectId, int userId, Role role, UpdateProjectRequest request);
        Task<ProjectResponse> CreateAsync(int authorId, Guid idempotencyKey, CreateProjectRequest request);
        Task<List<ProjectDeveloperResponse>> GetDevelopersAsync(int projectId, int userId, Role role);
    }
}
