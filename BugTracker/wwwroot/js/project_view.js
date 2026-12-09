const API_BASE_URL = "";

const TOKEN_KEY = "bugtracker_token";
const ROLE_KEY = "bugtracker_role";

const projectForm = document.getElementById("project-form");

const projectNameInput = document.getElementById("project-name");
const repositoryInput = document.getElementById("repository");
const repositoryLink = document.getElementById("repository-link");

const projectTitle = document.getElementById("project-title");
const breadcrumbProjectName = document.getElementById(
  "breadcrumb-project-name",
);

const projectDate = document.getElementById("project-date");
const projectStatus = document.getElementById("project-status");
const projectMessage = document.getElementById("project-message");

const saveButton = document.getElementById("save-project");
const publishButton = document.getElementById("publish-project");

const profileName = document.getElementById("profile-name");
const profileRole = document.getElementById("profile-role");
const changeRoleLink = document.getElementById("change-role");
const logoutButton = document.getElementById("logout-button");

const developerList = document.getElementById("developer-list");
const ticketsBody = document.getElementById("tickets-body");

const ticketSearch = document.getElementById("ticket-search");
const statusFilter = document.getElementById("status-filter");
const priorityFilter = document.getElementById("priority-filter");
const onlyMine = document.getElementById("only-mine");
const hideClosed = document.getElementById("hide-closed");

const bugStatusLabels = {
  NotFixed: "Не исправлен",
  InProgress: "В разработке",
  Fixed: "Исправлен",
};

const reviewStatusLabels = {
  NotFixed: "Не исправлен",
  Fixed: "Исправлен",
};

const priorityLabels = {
  High: "Высокий",
  Medium: "Средний",
  Low: "Низкий",
};

let token = localStorage.getItem(TOKEN_KEY);
let currentUserId = null;
let currentRole = null;

let project = null;
let tickets = [];
let isBusy = false;

const projectId = getProjectId();

const developerSearch = document.getElementById("developer-search");
const developerOptions = document.getElementById("developer-options");

let selectedDeveloperMap = new Map();
let developerSearchVersion = 0;
let developerSearchTimer;

function developerName(user) {
  return [user.firstName, user.lastName].filter(Boolean).join(" ") || `Разработчик #${user.id}`;
}

//закрывает результаты поиска и делает прежние запросы неактуальными
function closeDeveloperOptions() {
  developerSearchVersion++;
  clearTimeout(developerSearchTimer);
  developerOptions.replaceChildren();
}

//ищет разработчиков по тексту в поле поиска
async function searchDevelopers() {
  if (!canChooseDevelopers()) return;

  const version = ++developerSearchVersion;
  const query = new URLSearchParams({
    q: developerSearch.value.trim(),
  });

  try {
    const users = await apiRequest(`/api/users?${query}`);

    if (
      version !== developerSearchVersion ||
      !canChooseDevelopers() ||
      document.activeElement !== developerSearch
    ) {
      return;
    }

    if (!Array.isArray(users)) {
      throw new Error("Некорректный ответ поиска разработчиков.");
    }

    developerOptions.replaceChildren();

    if (!users.length) {
      const item = document.createElement("div");
      item.className = "developer-option";
      item.textContent = "Разработчики не найдены";
      developerOptions.append(item);
    }

    for (const user of users) {
      const id = Number(user.id);

      if (!Number.isSafeInteger(id) || id <= 0) continue;

      const label = document.createElement("label");
      label.className = "developer-option";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selectedDeveloperMap.has(id);

      checkbox.disabled = id === getAuthorId();

      checkbox.addEventListener("change", () => {
        if (!canChooseDevelopers()) return;

        if (checkbox.checked) selectedDeveloperMap.set(id, user);
        else if (id !== getAuthorId()) selectedDeveloperMap.delete(id);

        onDevelopersChanged();
        renderSelectedDevelopers();
      });

      const developerText = user.email
        ? `${developerName(user)} · ${user.email}`
        : developerName(user);

      label.append(
        checkbox,
        document.createTextNode(` ${developerText}`),
      );

      developerOptions.append(label);
    }
  } catch (error) {
    if (version === developerSearchVersion) {
      developerOptions.replaceChildren();
      showMessage(error.message || "Не удалось загрузить разработчиков.");
    }
  }
}

developerSearch.addEventListener("focus", searchDevelopers);

developerSearch.addEventListener("input", () => {
  developerSearchVersion++;
  clearTimeout(developerSearchTimer);
  developerSearchTimer = setTimeout(searchDevelopers, 250);
});

document.addEventListener("click", (event) => {
  if (!event.target.closest(".developer-picker")) closeDeveloperOptions();
});

//признаки загрузки и изменения состава разработчиков
let developersLoaded = false;
let developersChanged = false;

function getAuthorId() {
  return project?.authorId;
}

function canChooseDevelopers() {
  return developersLoaded && !isBusy && canEditProject();
}

function onDevelopersChanged() {
  const savedIds = new Set(project?.developerIds || []);
  const selectedIds = Array.from(selectedDeveloperMap.keys());

  developersChanged =
    selectedIds.length !== savedIds.size ||
    selectedIds.some((id) => !savedIds.has(id));

  updateControls();
}

//отображает выбранных разработчиков в виде плашек
function renderSelectedDevelopers() {
  developerList.replaceChildren();

  for (const [id, user] of selectedDeveloperMap) {
    const chip = document.createElement("span");
    chip.className = "developer-chip";

    const suffix =
      id === currentUserId
        ? " (вы)"
        : id === getAuthorId()
          ? " · автор"
          : "";

    chip.append(document.createTextNode(developerName(user) + suffix));

    if (id !== getAuthorId() && canChooseDevelopers()) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "developer-chip__remove";
      button.textContent = "×";

      button.setAttribute(
        "aria-label",
        `Удалить ${developerName(user)}`,
      );

      button.addEventListener("click", () => {
        if (!canChooseDevelopers()) return;

        selectedDeveloperMap.delete(id);
        closeDeveloperOptions();
        onDevelopersChanged();
      });

      chip.append(button);
    }

    developerList.append(chip);
  }
}

//загружает сведения об участниках проекта
async function loadProjectDevelopers() {
  developersLoaded = false;

  const ids = Array.isArray(project.developerIds)
    ? project.developerIds
    : [];

  const users = await apiRequest(
    `/api/projects/${projectId}/developers`,
  );

  if (!Array.isArray(users)) {
    throw new Error("Не удалось загрузить участников проекта.");
  }

  const byId = new Map(
    users.map(user => [Number(user.id), user]),
  );

  selectedDeveloperMap = new Map(
    ids.map(id => [id, byId.get(id) || { id }]),
  );

  developersChanged = false;
  developersLoaded = true;

  updateControls();
  renderSelectedDevelopers();
}

//получает и проверяет ID проекта из адреса страницы
function getProjectId() {
  const value = new URLSearchParams(window.location.search).get("id");

  if (!value || !/^\d+$/.test(value)) {
    return null;
  }

  const id = Number(value);

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function readJwtPayload(jwt) {
  try {
    const parts = jwt.split(".");

    if (parts.length !== 3) {
      return null;
    }

    const base64 = parts[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const paddedBase64 = base64.padEnd(
      Math.ceil(base64.length / 4) * 4,
      "=",
    );

    const bytes = Uint8Array.from(
      atob(paddedBase64),
      (character) => character.charCodeAt(0),
    );

    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

//получает ID и роль пользователя из токена
function initializeIdentity() {
  if (!token) {
    return false;
  }

  const payload = readJwtPayload(token);

  if (!payload) {
    return false;
  }

  const userId = Number(payload.sub);
  const role = payload.role;

  if (
    !Number.isSafeInteger(userId) ||
    userId <= 0 ||
    !["Developer", "Tester"].includes(role)
  ) {
    return false;
  }

  currentUserId = userId;
  currentRole = role;

  return true;
}

//показывает текущую роль в боковой панели
function renderProfile() {
  profileRole.textContent =
    currentRole === "Developer"
      ? "Роль: Разработчик"
      : "Роль: Тестировщик";
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(ROLE_KEY);

  token = null;
  currentUserId = null;
  currentRole = null;
}

function redirectToLogin() {
  clearSession();
  window.location.href = "login.html";
}

function showMessage(message) {
  projectMessage.textContent = message;
}

function clearMessage() {
  projectMessage.textContent = "";
}

async function readError(response) {
  if (response.status === 401) {
    return "Сессия недействительна или истекла. Войдите повторно.";
  }

  try {
    const data = await response.json();

    if (data.errors && typeof data.errors === "object") {
      const messages = Object.values(data.errors).flat();

      const firstMessage = messages.find(
        (message) => typeof message === "string",
      );

      if (firstMessage) {
        return firstMessage;
      }
    }

    if (typeof data.detail === "string" && data.detail) {
      return data.detail;
    }

    if (typeof data.title === "string" && data.title) {
      return data.title;
    }
  } catch {
  }

  if (response.status === 403) {
    return "У вас нет доступа к этому действию.";
  }

  if (response.status === 404) {
    return "Запрошенные данные не найдены.";
  }

  if (response.status === 409) {
    return "Данные изменились. Обновите страницу и повторите действие.";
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

function handleRequestError(error) {
  if (error.status === 401) {
    showMessage(
      "Сессия недействительна или истекла. Войдите повторно.",
    );

    clearSession();
    updateControls();
    changeRoleLink.hidden = true;
    return;
  }

  showMessage(
    error.message || "Не удалось выполнить запрос.",
  );
}

logoutButton.addEventListener("click", redirectToLogin);

changeRoleLink.addEventListener("click", async (event) => {
  event.preventDefault();

  if (isBusy || !token || !currentRole) {
    return;
  }

  const targetRole =
    currentRole === "Developer"
      ? "Tester"
      : "Developer";

  isBusy = true;
  updateControls();
  showMessage("Смена роли…");

  try {
    const response = await apiRequest("/api/auth/switch-role", {
      method: "POST",
      body: JSON.stringify({
        role: targetRole,
      }),
    });

    if (!response.token || !response.role) {
      throw new Error("Сервер вернул некорректный ответ.");
    }

    localStorage.setItem(TOKEN_KEY, response.token);
    localStorage.setItem(ROLE_KEY, response.role);

    token = response.token;

    if (!initializeIdentity()) {
      clearSession();
      throw new Error(
        "Не удалось прочитать новую сессию. Войдите повторно.",
      );
    }

    renderProfile();

    const refreshedProject = await apiRequest(
      `/api/projects/${projectId}`,
    );

    project = refreshedProject;
    tickets = Array.isArray(refreshedProject.tickets)
      ? refreshedProject.tickets
      : [];

    renderProject();
    showMessage("Роль изменена.");
  } catch (error) {
    if (error.status === 403 && token) {
      const payload = readJwtPayload(token);

      // Если роль уже сменилась, но проект новой роли недоступен
      if (payload && payload.role === targetRole) {
        project = null;
        tickets = [];

        projectTitle.textContent = "Проект недоступен";
        breadcrumbProjectName.textContent = "Проект";
        projectDate.textContent = "";
        projectStatus.textContent = "";

        projectNameInput.value = "";
        repositoryInput.value = "";
        repositoryLink.hidden = true;

        developerList.replaceChildren();
        ticketsBody.replaceChildren();

        showMessage(
          "Роль изменена, но у новой роли нет доступа к этому проекту.",
        );
        return;
      }
    }

    handleRequestError(error);
  } finally {
    isBusy = false;
    updateControls();
  }
});

function formatDate(value, includeTime = false) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  const options = {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  };

  if (includeTime) {
    options.hour = "2-digit";
    options.minute = "2-digit";
  }

  return new Intl.DateTimeFormat("ru-RU", options).format(date);
}

function canEditProject() {
  if (!token || !project || currentRole !== "Developer") {
    return false;
  }

  if (project.authorId === currentUserId) {
    return true;
  }

  return (
    Boolean(project.publishedAt) &&
    Array.isArray(project.developerIds) &&
    project.developerIds.includes(currentUserId)
  );
}

//проверяет, может ли пользователь опубликовать проект
function canPublishProject() {
  return Boolean(
    token &&
      project &&
      currentRole === "Developer" &&
      project.authorId === currentUserId &&
      !project.publishedAt,
  );
}

//проверяет, изменились ли название или состав разработчиков
function hasProjectChanges() {
  return Boolean(project) && (
    projectNameInput.value.trim() !== project.name || developersChanged
  );
}

//обновляет доступность полей и кнопок
function updateControls() {
  const canEdit = canEditProject();

  projectNameInput.disabled = isBusy || !canEdit;
  saveButton.disabled = isBusy || !canEdit || !hasProjectChanges();
  publishButton.disabled = isBusy || !canPublishProject();

  developerSearch.disabled =
    isBusy || !developersLoaded || !canEditProject();

  if (developerSearch.disabled) closeDeveloperOptions();

  renderSelectedDevelopers();

  if (project && project.publishedAt) {
    publishButton.textContent = "Опубликован";
  } else {
    publishButton.textContent = "Опубликовать";
  }
}

//заполняет страницу данными проекта
function renderProject() {
  document.title = `${project.name} — BugTracker`;

  projectTitle.textContent = project.name;
  breadcrumbProjectName.textContent = project.name;

  projectNameInput.value = project.name;
  repositoryInput.value = project.repositoryUrl;

  try {
    const url = new URL(project.repositoryUrl);

    if (url.protocol === "http:" || url.protocol === "https:") {
      repositoryLink.href = url.href;
      repositoryLink.hidden = false;
    } else {
      repositoryLink.removeAttribute("href");
      repositoryLink.hidden = true;
    }
  } catch {
    repositoryLink.removeAttribute("href");
    repositoryLink.hidden = true;
  }

  //показывает дату и плашку публикации либо черновика
  if (project.publishedAt) {
    projectDate.textContent =
      `Опубликован ${formatDate(project.publishedAt)}`;

    projectStatus.textContent = "Опубликован";
    projectStatus.className = "chip chip--info";
  } else {
    projectDate.textContent =
      `Создан ${formatDate(project.createdAt)}`;

    projectStatus.textContent = "Черновик";
    projectStatus.className = "chip chip--neutral";
  }

  renderDevelopers();
  renderTickets();
  updateControls();
}

function renderDevelopers() {
  renderSelectedDevelopers();
}

//загружает проект, его тикеты и участников
async function loadProject() {
  isBusy = true;
  updateControls();
  showMessage("Загрузка проекта…");

  try {
    const data = await apiRequest(`/api/projects/${projectId}`);

    project = data;

    tickets = Array.isArray(data.tickets)
      ? data.tickets
      : [];

    renderProject();

    try {
      await loadProjectDevelopers();
      clearMessage();
    } catch (error) {
      developersLoaded = false;
      showMessage("Не удалось загрузить участников. Обновите страницу.");
    }
  } catch (error) {
    projectTitle.textContent = "Не удалось загрузить проект";
    breadcrumbProjectName.textContent = "Проект";

    handleRequestError(error);
  } finally {
    isBusy = false;
    updateControls();
  }
}

projectNameInput.addEventListener("input", updateControls);

projectForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (isBusy || !canEditProject() || !hasProjectChanges()) {
    return;
  }

  const name = projectNameInput.value.trim();

  if (!name) {
    showMessage("Введите название проекта.");
    projectNameInput.focus();
    return;
  }

  if (name.length > 100) {
    showMessage(
      "Название проекта не должно превышать 100 символов.",
    );

    projectNameInput.focus();
    return;
  }

  isBusy = true;
  updateControls();
  showMessage("Сохранение…");

  try {

    const updatedProject = await apiRequest(
      `/api/projects/${projectId}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          name,
          ...(developersLoaded && developersChanged
            ? { developerIds: Array.from(selectedDeveloperMap.keys()) }
            : {}),
        }),
      },
    );

    project = {
      ...project,
      ...updatedProject,
    };

    developersChanged = false;
    renderProject();
    showMessage("Проект сохранён.");
  } catch (error) {
    handleRequestError(error);
  } finally {
    isBusy = false;
    updateControls();
  }
});

publishButton.addEventListener("click", async () => {
  if (isBusy || !canPublishProject()) {
    return;
  }

  if (developersChanged) {
    showMessage("Сначала сохраните изменения участников.");
    return;
  }

  if (projectNameInput.value.trim() !== project.name) {
    showMessage(
      "Сначала сохраните изменённое название проекта.",
    );
    return;
  }

  isBusy = true;
  updateControls();
  showMessage("Публикация…");

  try {
    //отправляет запрос на публикацию
    const publishedProject = await apiRequest(
      `/api/projects/${projectId}/publish`,
      {
        method: "POST",
      },
    );

    project = {
      ...project,
      ...publishedProject,
    };

    renderProject();

    try {
      //повторно загружает проект и тикеты после публикации
      const refreshedProject = await apiRequest(
        `/api/projects/${projectId}`,
      );

      project = refreshedProject;

      tickets = Array.isArray(refreshedProject.tickets)
        ? refreshedProject.tickets
        : [];

      renderProject();
      showMessage("Проект опубликован.");
    } catch (error) {
      if (error.status === 401) {
        handleRequestError(error);
      } else {
        showMessage(
          "Проект опубликован, но обновить тикеты не удалось. Обновите страницу.",
        );
      }
    }
  } catch (error) {
    handleRequestError(error);
  } finally {
    isBusy = false;
    updateControls();
  }
});

function chipClass(value) {
  const classes = {
    Исправлен: "chip--success",
    "В разработке": "chip--warning",
    "Не исправлен": "chip--danger",
    Высокий: "chip--danger",
    Средний: "chip--warning",
    Низкий: "chip--neutral",
  };

  return classes[value] || "chip--neutral";
}

function verificationChipClass(value) {
  return value === "Исправлен"
    ? "chip--success-outline"
    : "chip--outline";
}

//создаёт плашку с заданным текстом и классом
function createChip(text, className) {
  const chip = document.createElement("span");

  chip.className = `chip ${className}`;
  chip.textContent = text;

  return chip;
}

//создаёт текстовую ячейку и добавляет её в строку таблицы
function addTextCell(row, text, className = "") {
  const cell = document.createElement("td");

  cell.textContent = text;

  if (className) {
    cell.className = className;
  }

  row.append(cell);
}

//создаёт ячейку с плашкой и добавляет её в строку
function addChipCell(row, text, className) {
  const cell = document.createElement("td");

  cell.append(createChip(text, className));
  row.append(cell);
}

//фильтрует, сортирует и отображает тикеты проекта
function renderTickets() {
  const search = ticketSearch.value.trim().toLowerCase();
  const selectedStatus = statusFilter.value;
  const selectedPriority = priorityFilter.value;

  //проверяет каждый тикет по поиску и выбранным фильтрам
  const filteredTickets = tickets.filter((ticket) => {
    const bugStatus =
      bugStatusLabels[ticket.bugStatus] ||
      ticket.bugStatus ||
      "—";

    const priority =
      priorityLabels[ticket.priority] || "—";

    const title = ticket.title || "";

    const matchesSearch =
      title.toLowerCase().includes(search) ||
      String(ticket.id).includes(search);

    const matchesStatus =
      selectedStatus === "all" ||
      bugStatus === selectedStatus;

    const matchesPriority =
      selectedPriority === "all" ||
      priority === selectedPriority;

    const matchesMine =
      !onlyMine.checked ||
      ticket.assignee?.id === currentUserId;

    const matchesClosed =
      !hideClosed.checked ||
      ticket.reviewStatus !== "Fixed";

    return (
      matchesSearch &&
      matchesStatus &&
      matchesPriority &&
      matchesMine &&
      matchesClosed
    );
  });

  const priorityValues = {
    High: 3,
    Medium: 2,
    Low: 1,
  };

  //сортирует тикеты по убыванию приоритета.
  filteredTickets.sort((first, second) => {
    const firstValue = priorityValues[first.priority];
    const secondValue = priorityValues[second.priority];

    if (firstValue == null && secondValue == null) {
      return 0;
    }

    if (firstValue == null) {
      return 1;
    }

    if (secondValue == null) {
      return -1;
    }

    return secondValue - firstValue;
  });

  ticketsBody.replaceChildren();

  if (filteredTickets.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = 7;

    if (!project?.publishedAt) {
      cell.textContent =
        "Тикеты доступны после публикации проекта.";
    } else if (tickets.length === 0) {
      cell.textContent = "В проекте пока нет тикетов.";
    } else {
      cell.textContent =
        "По заданным фильтрам тикеты не найдены.";
    }

    row.append(cell);
    ticketsBody.append(row);
    return;
  }

  //создаёт строку таблицы для каждого подходящего тикета
  filteredTickets.forEach((ticket) => {
    const row = document.createElement("tr");

    const bugStatus =
      bugStatusLabels[ticket.bugStatus] ||
      ticket.bugStatus ||
      "—";

    const reviewStatus =
      reviewStatusLabels[ticket.reviewStatus] ||
      ticket.reviewStatus ||
      "—";

    const priority =
      priorityLabels[ticket.priority] || "—";

    const assignee = ticket.assignee
      ? [
          ticket.assignee.firstName,
          ticket.assignee.lastName,
        ]
          .filter(Boolean)
          .join(" ")
      : "";

    const deadline = formatDate(ticket.deadline, true);

    const deadlineTime = ticket.deadline
      ? new Date(ticket.deadline).getTime()
      : NaN;

    const isOverdue =
      Number.isFinite(deadlineTime) &&
      deadlineTime < Date.now() &&
      ticket.reviewStatus !== "Fixed";

    addTextCell(
      row,
      `#${ticket.id}`,
      "data-table__number",
    );

    const titleCell = document.createElement("td");

    const isMyTicket =
      ticket.assignee?.id === currentUserId;

    const isClosed =
      ticket.reviewStatus === "Fixed";

    const canTake =
      ticket.bugStatus === "NotFixed" &&
      ticket.reviewStatus !== "Fixed" &&
      (!ticket.assignee || isMyTicket);

    const isMyInProgress =
      isMyTicket &&
      ticket.bugStatus === "InProgress" &&
      ticket.reviewStatus !== "Fixed";

    const isMyPendingReview =
      isMyTicket &&
      ticket.bugStatus === "Fixed" &&
      ticket.reviewStatus === "NotFixed";

    if (
      isClosed ||
      canTake ||
      isMyInProgress ||
      isMyPendingReview
    ) {
      const link = document.createElement("a");

      link.className = "data-table__link";
      link.textContent = ticket.title || "Без названия";

      //выбирает страницу по состоянию тикета
      const page = isClosed
        ? "ticket_closed.html"
        : canTake
          ? "ticket_view_noInCharge.html"
          : isMyPendingReview
            ? "ticket_pending_review.html"
            : "ticket_in_progress.html";

      link.href = `${page}?id=${encodeURIComponent(ticket.id)}`;

      titleCell.append(link);
    } else {
      titleCell.textContent = ticket.title || "Без названия";
    }

    row.append(titleCell);

    addChipCell(
      row,
      bugStatus,
      chipClass(bugStatus),
    );

    addChipCell(
      row,
      reviewStatus,
      verificationChipClass(reviewStatus),
    );

    addChipCell(
      row,
      priority,
      chipClass(priority),
    );

    addTextCell(
      row,
      assignee || "Не назначен",
      assignee ? "" : "data-table__muted",
    );

    addTextCell(
      row,
      deadline,
      isOverdue ? "data-table__overdue" : "",
    );

    ticketsBody.append(row);
  });
}

//перерисовывает таблицу при изменении поиска или фильтров
ticketSearch.addEventListener("input", renderTickets);
statusFilter.addEventListener("change", renderTickets);
priorityFilter.addEventListener("change", renderTickets);
onlyMine.addEventListener("change", renderTickets);
hideClosed.addEventListener("change", renderTickets);

if (!token) {
  window.location.href = "login.html";
} else if (!initializeIdentity()) {
  clearSession();

  projectTitle.textContent =
    "Не удалось определить пользователя";

  showMessage("Войдите в аккаунт повторно.");

  changeRoleLink.hidden = true;
} else {
  renderProfile();

  if (!projectId) {
    projectTitle.textContent = "Проект не выбран";

    showMessage(
      "В адресе страницы нет корректного ID проекта. Откройте проект из списка.",
    );
  } else {
    loadProject();
  }
}