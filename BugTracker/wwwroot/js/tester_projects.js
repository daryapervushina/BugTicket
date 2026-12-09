const API_BASE_URL = "";

const TOKEN_KEY = "bugtracker_token";
const ROLE_KEY = "bugtracker_role";

const projectsList = document.getElementById("projects-list");
const projectSearch = document.getElementById("project-search");
const projectsMessage = document.getElementById("projects-message");

const emptyState = document.getElementById("empty-state");
const emptyTitle = document.getElementById("empty-title");
const emptyDescription = document.getElementById("empty-description");

const profileName = document.getElementById("profile-name");
const logoutButton = document.getElementById("logout-button");
const changeRoleLink = document.getElementById("change-role");

let token = localStorage.getItem(TOKEN_KEY);
let currentUserId = null;
let projects = [];
let isSwitchingRole = false;

//декодирует данные JWT-токена
function readJwtPayload(jwt) {
  try {
    const parts = jwt.split(".");

    if (parts.length !== 3) {
      return null;
    }

    const base64 = parts[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const padded = base64.padEnd(
      Math.ceil(base64.length / 4) * 4,
      "=",
    );

    const bytes = Uint8Array.from(
      atob(padded),
      (character) => character.charCodeAt(0),
    );

    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

//проверяет ID пользователя и то, что роль в токене — тестировщик
function initializeIdentity() {
  if (!token) {
    return false;
  }

  const payload = readJwtPayload(token);
  const userId = Number(payload?.sub);

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return false;
  }

  if (payload?.role !== "Tester") {
    return false;
  }

  currentUserId = userId;
  return true;
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(ROLE_KEY);

  token = null;
}

function redirectToLogin() {
  clearSession();
  window.location.href = "login.html";
}


function showMessage(message) {
  projectsMessage.textContent = message;
}

//понятный текст ошибки
async function readError(response) {
  if (response.status === 401) {
    return "Сессия истекла или недействительна. Войдите повторно.";
  }

  try {
    const data = await response.json();

    if (typeof data.detail === "string" && data.detail) {
      return data.detail;
    }

    if (data.errors && typeof data.errors === "object") {
      const messages = Object.values(data.errors).flat();

      const firstMessage = messages.find(
        (message) => typeof message === "string",
      );

      if (firstMessage) {
        return firstMessage;
      }
    }
  } catch {
  }

  if (response.status === 403) {
    return "У вас нет доступа к этому действию.";
  }

  return "Не удалось выполнить запрос. Попробуйте ещё раз.";
}

async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});

  headers.set("Authorization", `Bearer ${token}`);

  if (options.body) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const error = new Error(await readError(response));
    error.status = response.status;
    throw error;
  }

  return response.json();
}

function handleError(error) {
  if (error.status === 401) {
    clearSession();

    projectsList.replaceChildren();
    projectsList.hidden = true;
    emptyState.hidden = true;

    showMessage(
      "Сессия недействительна. Нажмите «Выйти» и войдите повторно.",
    );

    return;
  }

  const errorMessages = {
    "Both developer and tester roles are required.":
      "Чтобы сменить роль, обратитесь к администратору: вашему аккаунту должны быть назначены роли разработчика и тестировщика.",
  };

  showMessage(
    errorMessages[error.message] ||
      error.message ||
      "Не удалось выполнить запрос.",
  );
}


function formatCheckedAt(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date).replace(",", "");
}

//красивый формат юрл
function formatRepository(value) {
  try {
    const url = new URL(value);

    return `${url.host}${url.pathname}`.replace(/\/$/, "");
  } catch {
    return value || "Репозиторий не указан";
  }
}

//создание карточки проекта
function createProjectCard(project) {
  const card = document.createElement("article");
  card.className = "project-card";

  const title = document.createElement("h2");
  title.textContent = project.name;

  const repository = document.createElement("a");
  repository.className = "project-card__repository";

  repository.href =
    `tester_project_view.html?id=${encodeURIComponent(project.id)}`;

  repository.textContent = formatRepository(
    project.repositoryUrl,
  );

  const footer = document.createElement("div");
  footer.className = "project-card__footer";

  const ticketInfo = document.createElement("div");

  const ticketLabel = document.createElement("span");
  ticketLabel.className = "ticket-label";
  ticketLabel.textContent = "Открытых тикетов";

  const ticketCount = document.createElement("strong");
  ticketCount.className = "ticket-count";

  if (Number.isInteger(project.openTicketsCount)) {
    ticketCount.textContent = String(project.openTicketsCount);

    if (project.openTicketsCount === 0) {
      ticketCount.classList.add("ticket-count--empty");
    }
  } else {
    ticketCount.textContent = "—";
  }

  ticketInfo.append(ticketLabel, ticketCount);

  const status = document.createElement("span");
  const checkedDate = project.checkedAt
    ? formatCheckedAt(project.checkedAt)
    : null;

  if (project.checkedAt) {
    status.className = "chip chip--success";
    status.textContent = checkedDate
      ? `Проверен ${checkedDate}`
      : "Проверен";
  } else {
    status.className = "chip chip--danger";
    status.textContent = "Не проверен";
  }

  footer.append(ticketInfo, status);
  card.append(title, repository, footer);

  return card;
}

function renderProjects() {
  const search = projectSearch.value.trim().toLocaleLowerCase("ru");

  //ищет проекты по имени и урл репозитория
  const filteredProjects = projects.filter((project) => {
    const name = String(project.name || "").toLocaleLowerCase("ru");
    const repository = String(
      project.repositoryUrl || "",
    ).toLocaleLowerCase("ru");

    return name.includes(search) || repository.includes(search);
  });

  projectsList.replaceChildren();

  if (filteredProjects.length === 0) {
    projectsList.hidden = true;
    emptyState.hidden = false;

    if (projects.length === 0) {
      emptyTitle.textContent = "Пока нет опубликованных проектов";

      emptyDescription.textContent =
        "Когда проект опубликуют, он появится здесь.";
    } else {
      emptyTitle.textContent = "Проекты не найдены";

      emptyDescription.textContent =
        "Попробуйте изменить поисковый запрос.";
    }

    return;
  }

  //показывает список и добавляет новые карточки
  emptyState.hidden = true;
  projectsList.hidden = false;

  filteredProjects.forEach((project) => {
    projectsList.append(createProjectCard(project));
  });
}

//загружает список проектов с сервера
async function loadProjects() {
  projectsList.replaceChildren();
  projectsList.hidden = true;
  emptyState.hidden = true;

  showMessage("Загрузка проектов…");

  try {
    const data = await apiRequest("/api/projects");

    if (!Array.isArray(data)) {
      throw new Error("Сервер вернул некорректный список проектов.");
    }

    projects = data;

    renderProjects();
    showMessage("");
  } catch (error) {
    handleError(error);
  }
}


projectSearch.addEventListener("input", renderProjects);
logoutButton.addEventListener("click", redirectToLogin);

changeRoleLink.addEventListener("click", async (event) => {
  event.preventDefault();

  if (isSwitchingRole || !token) {
    return;
  }

  isSwitchingRole = true;
  changeRoleLink.setAttribute("aria-disabled", "true");
  showMessage("Смена роли…");

  try {
    const response = await apiRequest("/api/auth/switch-role", {
      method: "POST",
      body: JSON.stringify({
        role: "Developer",
      }),
    });

    if (!response.token || response.role !== "Developer") {
      throw new Error("Сервер вернул некорректный ответ.");
    }

    localStorage.setItem(TOKEN_KEY, response.token);
    localStorage.setItem(ROLE_KEY, response.role);

    window.location.href = "dev_projects.html";
  } catch (error) {
    handleError(error);
  } finally {
    isSwitchingRole = false;
    changeRoleLink.setAttribute("aria-disabled", "false");
  }
});

if (!token) {
  window.location.href = "login.html";
} else if (!initializeIdentity()) {
  showMessage(
    "Эта страница доступна тестировщику. Войдите с ролью тестировщика.",
  );
} else {
  loadProjects();
}