//проверка роли пользователя и перенаправление на соответствующую страницу 
(function () {
  const TOKEN_KEY = "bugtracker_token";
  const ROLE_KEY = "bugtracker_role";
  const LOGIN_PAGE = "login.html";
  const HOME_PAGES = {
    Developer: "dev_projects.html",
    Tester: "tester_projects.html",
  };

  const requiredRole = document.body.dataset.requiredRole;

  if (!requiredRole) {
    return;
  }

  const token = localStorage.getItem(TOKEN_KEY);
  const role = localStorage.getItem(ROLE_KEY);

  if (!token || !role) {
    window.location.replace(LOGIN_PAGE);
    return;
  }

  if (role !== requiredRole) {
    window.location.replace(HOME_PAGES[role] || LOGIN_PAGE);
  }
})();
