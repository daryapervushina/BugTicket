const TOKEN_KEY = "bugtracker_token";
const ROLE_KEY = "bugtracker_role";

const projectName = document.getElementById("project-name");
const breadcrumbName = document.getElementById("breadcrumb-name");
const repositoryLink = document.getElementById("repository-link");
const projectCheckStatus = document.getElementById("project-check-status");
const markCheckedButton = document.getElementById("mark-checked");
const createTicketButton = document.getElementById("create-ticket");
const pageMessage = document.getElementById("page-message");

const profileAvatar = document.getElementById("profile-avatar");
const profileName = document.getElementById("profile-name");
const profileEmail = document.getElementById("profile-email");
const logoutButton = document.getElementById("logout-button");
const changeRoleLink = document.getElementById("change-role");

const ticketSearch = document.getElementById("ticket-search");
const statusFilter = document.getElementById("status-filter");
const priorityFilter = document.getElementById("priority-filter");
const hideClosed = document.getElementById("hide-closed");
const prioritySortButton = document.getElementById("priority-sort");
const sortIcon = document.getElementById("sort-icon");
const ticketsBody = document.getElementById("tickets-body");

const projectIdValue = new URLSearchParams(
  window.location.search,
).get("id");

const projectId = /^\d+$/.test(projectIdValue || "")
  ? Number(projectIdValue)
  : null;

let token = localStorage.getItem(TOKEN_KEY);
let project = null;
let tickets = [];
let sortDirection = "desc";
let busy = false;

const bugLabels = {
  NotFixed: "Не исправлен",
  InProgress: "В разработке",
  Fixed: "Исправлен",
};

const reviewLabels = {
  NotFixed: "Не исправлен",
  Fixed: "Исправлен",
};

const priorityLabels = {
  High: "Высокий",
  Medium: "Средний",
  Low: "Низкий",
};

const priorityValues = {
  High: 3,
  Medium: 2,
  Low: 1,
};

function showMessage(text) {
  pageMessage.textContent = text;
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

function clearSession() {
  [
    TOKEN_KEY,
    ROLE_KEY,
    "bugtracker_email",
    "bugtracker_first_name",
    "bugtracker_last_name",
    "bugtracker_must_change_password",
  ].forEach((key) => localStorage.removeItem(key));

  token = null;
}

function redirectToLogin() {
  clearSession();
  window.location.href = "login.html";
}

async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});

  headers.set("Authorization", `Bearer ${token}`);

  if (options.body) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = "Не удалось выполнить запрос.";

    if (response.status === 401) {
      message = "Сессия истекла. Войдите повторно.";
    } else if (response.status === 403) {
      message = "У вас нет доступа к этому действию.";
    } else if (response.status === 404) {
      message = "Проект не найден.";
    }

    try {
      const data = await response.json();

      if (typeof data.detail === "string" && data.detail) {
        message = data.detail;
      }
    } catch {
    }

    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

function handleError(error) {
  if (error.status === 401) {
    clearSession();

    markCheckedButton.disabled = true;
    createTicketButton.disabled = true;

    showMessage("Сессия истекла. Нажмите «Выйти» и войдите повторно.");
    return;
  }

  showMessage(error.message || "Не удалось выполнить запрос.");
}

function formatDate(value) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date).replace(",", "");
}

async function loadProfile() {
  try {
    const user = await apiRequest("/api/users/me");

    const parts = [user.firstName, user.lastName].filter(Boolean);

    profileName.textContent = parts.join(" ") || "Пользователь";
    profileEmail.textContent = user.email || "";

    profileAvatar.textContent =
      parts.map((part) => part.trim().charAt(0).toUpperCase()).join("") || "?";
  } catch (error) {
    if (error.status === 401) {
      handleError(error);
    }
  }
}

function updateControls() {
  markCheckedButton.disabled =
    busy || !token || !project || !project.publishedAt || Boolean(project.checkedAt);

  createTicketButton.disabled =
    busy || !token || !project || !project.publishedAt;
}

function renderProject() {
  projectName.textContent = project.name;
  breadcrumbName.textContent = project.name;
  document.title = `${project.name} — BugTracker`;

  try {
    const url = new URL(project.repositoryUrl);

    if (url.protocol === "http:" || url.protocol === "https:") {
      repositoryLink.href = url.href;
      repositoryLink.textContent = `${project.repositoryUrl} ↗`;
      repositoryLink.hidden = false;
    } else {
      repositoryLink.hidden = true;
    }
  } catch {
    repositoryLink.hidden = true;
  }

  if (project.checkedAt) {
    projectCheckStatus.className = "chip chip--success";

    projectCheckStatus.textContent =
      `Проверен ${formatDate(project.checkedAt)}`;
  } else {
    projectCheckStatus.className = "chip chip--danger";
    projectCheckStatus.textContent = "Проект не проверен";
  }

  updateControls();
}

function chipClass(value) {
  const classes = {
    NotFixed: "chip--danger",
    InProgress: "chip--warning",
    Fixed: "chip--success",
    High: "chip--danger",
    Medium: "chip--warning",
    Low: "chip--neutral",
  };

  return classes[value] || "chip--neutral";
}

function addTextCell(row, text, className = "") {
  const cell = document.createElement("td");
  cell.textContent = text;

  if (className) {
    cell.className = className;
  }

  row.append(cell);
}

function addChipCell(row, text, className) {
  const cell = document.createElement("td");
  const chip = document.createElement("span");

  chip.className = `chip ${className}`;
  chip.textContent = text;

  cell.append(chip);
  row.append(cell);
}

function renderTickets() {
  if (!project) {
    return;
  }

  const search = ticketSearch.value.trim().toLowerCase();

  const filtered = tickets.filter((ticket) => {
    const matchesSearch =
      (ticket.title || "").toLowerCase().includes(search) ||
      String(ticket.id).includes(search);

    const matchesStatus =
      statusFilter.value === "all" ||
      ticket.bugStatus === statusFilter.value;

    const matchesPriority =
      priorityFilter.value === "all" ||
      ticket.priority === priorityFilter.value;

    const matchesClosed =
      !hideClosed.checked ||
      ticket.reviewStatus !== "Fixed";

    return (
      matchesSearch &&
      matchesStatus &&
      matchesPriority &&
      matchesClosed
    );
  });

  filtered.sort((first, second) => {
    const a = priorityValues[first.priority];
    const b = priorityValues[second.priority];

    if (a == null && b == null) return 0;
    if (a == null) return 1;
    if (b == null) return -1;

    return sortDirection === "desc" ? b - a : a - b;
  });

  ticketsBody.replaceChildren();

  if (filtered.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = 7;

    cell.textContent = tickets.length
      ? "По заданным фильтрам тикеты не найдены."
      : "В проекте пока нет тикетов.";

    row.append(cell);
    ticketsBody.append(row);
    return;
  }

  filtered.forEach((ticket) => {
    const row = document.createElement("tr");

    const assignee = ticket.assignee
      ? [ticket.assignee.firstName, ticket.assignee.lastName]
          .filter(Boolean)
          .join(" ")
      : "";

    const deadlineTime = ticket.deadline
      ? new Date(ticket.deadline).getTime()
      : NaN;

    const overdue =
      Number.isFinite(deadlineTime) &&
      deadlineTime < Date.now() &&
      ticket.reviewStatus !== "Fixed";

    addTextCell(row, `#${ticket.id}`, "data-table__number");

    const titleCell = document.createElement("td");

    const isInProgress =
      ticket.bugStatus === "InProgress" &&
      ticket.reviewStatus !== "Fixed";

    const isAwaitingReview =
      ticket.bugStatus === "Fixed" &&
      ticket.reviewStatus === "NotFixed";

    const isClosed =
      ticket.reviewStatus === "Fixed";

    let ticketPage = null;

    if (isClosed) {
      ticketPage = "ticket_closed.html";
    } else if (isAwaitingReview) {
      ticketPage = "tester_ticket_view.html";
    } else if (isInProgress) {
      ticketPage = "tester_ticket_in_progress.html";
    }

    if (ticketPage) {
      const link = document.createElement("a");

      link.className = "data-table__link";
      link.href =
        `${ticketPage}?id=${encodeURIComponent(ticket.id)}`;

      link.textContent = ticket.title || "Без названия";

      titleCell.append(link);
    } else {
      titleCell.textContent = ticket.title || "Без названия";
    }

    row.append(titleCell);

    addChipCell(
      row,
      bugLabels[ticket.bugStatus] || "—",
      chipClass(ticket.bugStatus),
    );

    addChipCell(
      row,
      reviewLabels[ticket.reviewStatus] || "—",
      ticket.reviewStatus === "Fixed"
        ? "chip--success-outline"
        : "chip--outline",
    );

    addChipCell(
      row,
      priorityLabels[ticket.priority] || "—",
      chipClass(ticket.priority),
    );

    addTextCell(
      row,
      assignee || "Не назначен",
      assignee ? "" : "data-table__muted",
    );

    addTextCell(
      row,
      formatDate(ticket.deadline),
      overdue ? "data-table__overdue" : "",
    );

    ticketsBody.append(row);
  });
}

async function loadProject() {
  busy = true;
  updateControls();
  showMessage("Загрузка проекта…");

  try {
    const data = await apiRequest(`/api/projects/${projectId}`);

    project = data;
    tickets = Array.isArray(data.tickets) ? data.tickets : [];

    renderProject();
    renderTickets();
    showMessage("");
  } catch (error) {
    projectName.textContent = "Не удалось загрузить проект";
    breadcrumbName.textContent = "Проект";

    handleError(error);
  } finally {
    busy = false;
    updateControls();
  }
}

markCheckedButton.addEventListener("click", async () => {
  if (busy || !project || !token || project.checkedAt) {
    return;
  }

  busy = true;
  updateControls();
  showMessage("Сохранение отметки…");

  try {
    const updated = await apiRequest(`/api/projects/${projectId}`, {
      method: "PATCH",
      body: JSON.stringify({
        isChecked: true,
      }),
    });

    project = {
      ...project,
      ...updated,
    };

    renderProject();
    showMessage("Проект отмечен проверенным.");
  } catch (error) {
    handleError(error);
  } finally {
    busy = false;
    updateControls();
  }
});

createTicketButton.addEventListener("click", () => {
  if (!project || !token) {
    return;
  }

  window.location.href =
    `ticket-create.html?projectId=${encodeURIComponent(projectId)}`;
});

prioritySortButton.addEventListener("click", () => {
  sortDirection = sortDirection === "desc" ? "asc" : "desc";
  sortIcon.textContent = sortDirection === "desc" ? "↓" : "↑";
  renderTickets();
});

ticketSearch.addEventListener("input", renderTickets);
statusFilter.addEventListener("change", renderTickets);
priorityFilter.addEventListener("change", renderTickets);
hideClosed.addEventListener("change", renderTickets);

logoutButton.addEventListener("click", redirectToLogin);

changeRoleLink.addEventListener("click", async (event) => {
  event.preventDefault();

  if (busy || !token) {
    return;
  }

  busy = true;
  updateControls();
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
    busy = false;
    updateControls();
  }
});

const payload = token ? readJwtPayload(token) : null;

if (!token) {
  window.location.href = "login.html";
} else if (payload?.role !== "Tester") {
  projectName.textContent = "Доступна роль тестировщика";

  showMessage(
    "Войдите с ролью тестировщика, чтобы открыть страницу.",
  );
} else if (!Number.isSafeInteger(projectId) || projectId <= 0) {
  projectName.textContent = "Проект не выбран";
  breadcrumbName.textContent = "Проект";

  showMessage("Откройте проект из списка проектов.");
} else {
  loadProject();
}