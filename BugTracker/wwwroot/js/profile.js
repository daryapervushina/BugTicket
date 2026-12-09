(function () {
  const TOKEN_KEY = "bugtracker_token";
  const ROLE_KEY = "bugtracker_role";
  const EMAIL_KEY = "bugtracker_email";
  const FIRST_NAME_KEY = "bugtracker_first_name";
  const LAST_NAME_KEY = "bugtracker_last_name";

  const ROLE_LABELS = {
    Developer: "Разработчик",
    Tester: "Тестировщик",
    Admin: "Администратор",
  };

  const avatarElement = document.getElementById("profile-avatar");
  const nameElement = document.getElementById("profile-name");
  const emailElement = document.getElementById("profile-email");
  const roleElement = document.getElementById("profile-role");

  if (!avatarElement || !nameElement || !emailElement || !roleElement) {
    return;
  }

  //заполнение профиля данными 
  function fillProfile(user) {
    const firstName = (user.firstName || "").trim();
    const lastName = (user.lastName || "").trim();
    const email = user.email || "";
    const role = user.role || "";

    const fullName = [firstName, lastName]
      .filter(Boolean)
      .join(" ");

      //для аватара
    const initials = [firstName, lastName]
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase())
      .join("");

    avatarElement.textContent = initials || "?";
    nameElement.textContent = fullName || "Пользователь";
    emailElement.textContent = email;

    roleElement.textContent = role
      ? `Роль: ${ROLE_LABELS[role] || role}`
      : "";
  }

  //загружает данные текущего пользователя
  async function loadCurrentUser() {
    const token = localStorage.getItem(TOKEN_KEY);

    if (!token) {
      return;
    }

    try {
      const response = await fetch("/api/users/me", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Ошибка загрузки профиля: ${response.status}`);
      }

      const user = await response.json();
      
      if (localStorage.getItem(TOKEN_KEY) !== token) {
        return;
      }

      localStorage.setItem(FIRST_NAME_KEY, user.firstName || "");
      localStorage.setItem(LAST_NAME_KEY, user.lastName || "");
      localStorage.setItem(EMAIL_KEY, user.email || "");
      localStorage.setItem(ROLE_KEY, user.role || "");

      fillProfile(user);
    } catch (error) {
      console.error("Не удалось загрузить профиль:", error);

      if (localStorage.getItem(TOKEN_KEY) === token) {
        nameElement.textContent = "Не удалось загрузить профиль";
        emailElement.textContent = "";
      }
    }
  }

  loadCurrentUser();
})();