(function () {
  const API_BASE_URL = "";
  const ME_URL = API_BASE_URL + "/api/users/me";
  const SWITCH_ROLE_URL = API_BASE_URL + "/api/auth/switch-role";
  const TOKEN_KEY = "bugtracker_token";
  const ROLE_KEY = "bugtracker_role";
  const EMAIL_KEY = "bugtracker_email";
  const FIRST_NAME_KEY = "bugtracker_first_name";
  const LAST_NAME_KEY = "bugtracker_last_name";
  const MUST_CHANGE_KEY = "bugtracker_must_change_password";
  const LOGIN_PAGE = "login.html";
  const CHANGE_PASSWORD_PAGE = "change_password.html";
  const TESTER_ROLE = "Tester";

  const ROLE_LABELS = {
    Developer: "Разработчик",
    Tester: "Тестировщик",
    Admin: "Администратор",
  };

  const HOME_PAGES = {
    Developer: "dev_projects.html",
    Tester: "tester_projects.html",
  };

  const OPPOSITE_ROLES = {
    Developer: "Tester",
    Tester: "Developer",
  };

  const SWITCH_ERROR_TEXT = "Не удалось сменить роль. Попробуйте позже.";

  const avatarElement = document.getElementById("profile-avatar");
  const nameElement = document.getElementById("profile-name");
  const emailElement = document.getElementById("profile-email");
  const roleElement = document.getElementById("profile-role");
  const logoutButton = document.getElementById("logout-btn");
  const changeRoleLink = document.querySelector(".change-role");

  let switching = false;

  function redirectToLogin() {
    window.location.href = LOGIN_PAGE;
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROLE_KEY);
    localStorage.removeItem(EMAIL_KEY);
    localStorage.removeItem(FIRST_NAME_KEY);
    localStorage.removeItem(LAST_NAME_KEY);
    localStorage.removeItem(MUST_CHANGE_KEY);
  }

  function logout() {
    clearSession();
    redirectToLogin();
  }

  function fillProfile() {
    const firstName = localStorage.getItem(FIRST_NAME_KEY) || "";
    const lastName = localStorage.getItem(LAST_NAME_KEY) || "";
    const email = localStorage.getItem(EMAIL_KEY) || "";
    const role = localStorage.getItem(ROLE_KEY) || "";

    const fullName = `${firstName} ${lastName}`.trim();
    const initialsSource = fullName || email;
    const parts = fullName ? fullName.split(" ") : [email];
    const initials = parts
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("");

    avatarElement.textContent = initialsSource ? initials : "";
    nameElement.textContent = fullName;
    emailElement.textContent = email;
    roleElement.textContent = `Роль: ${ROLE_LABELS[role] || role}`;
  }

  async function loadCurrentUser() {
    const token = localStorage.getItem(TOKEN_KEY);

    try {
      const response = await fetch(ME_URL, {
        headers: {
          Authorization: "Bearer " + token,
        },
      });

      if (response.status === 401) {
        logout();
        return;
      }

      if (!response.ok) {
        return;
      }

      const user = await response.json();

      localStorage.setItem(FIRST_NAME_KEY, user.firstName || "");
      localStorage.setItem(LAST_NAME_KEY, user.lastName || "");

      if (user.email) {
        localStorage.setItem(EMAIL_KEY, user.email);
      }

      if (user.role) {
        localStorage.setItem(ROLE_KEY, user.role);
      }

      fillProfile();
    } catch (error) {
      return;
    }
  }

  async function switchRole(event) {
    event.preventDefault();

    if (switching) {
      return;
    }

    const targetRole = OPPOSITE_ROLES[localStorage.getItem(ROLE_KEY)];

    if (!targetRole) {
      logout();
      return;
    }

    const token = localStorage.getItem(TOKEN_KEY);
    switching = true;

    try {
      const response = await fetch(SWITCH_ROLE_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({ role: targetRole }),
      });

      if (response.status === 401 || response.status === 403) {
        logout();
        return;
      }

      if (!response.ok) {
        window.alert(SWITCH_ERROR_TEXT);
        return;
      }

      const data = await response.json();

      localStorage.setItem(TOKEN_KEY, data.token);
      localStorage.setItem(ROLE_KEY, data.role);

      if (data.mustChangePassword && data.role === TESTER_ROLE) {
        localStorage.setItem(MUST_CHANGE_KEY, "true");
        window.location.href = CHANGE_PASSWORD_PAGE;
        return;
      }

      localStorage.removeItem(MUST_CHANGE_KEY);
      window.location.href = HOME_PAGES[data.role] || LOGIN_PAGE;
    } catch (error) {
      window.alert(SWITCH_ERROR_TEXT);
    } finally {
      switching = false;
    }
  }

  window.BugTracker = { logout };

  if (!localStorage.getItem(TOKEN_KEY)) {
    return;
  }

  fillProfile();
  loadCurrentUser();

  if (logoutButton) {
    logoutButton.addEventListener("click", logout);
  }

  if (changeRoleLink) {
    changeRoleLink.addEventListener("click", switchRole);
  }
})();
