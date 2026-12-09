const TOKEN_KEY = "bugtracker_token";
const ROLE_KEY = "bugtracker_role";

const ticketIdValue = new URLSearchParams(
  window.location.search,
).get("id");

const ticketId = /^\d+$/.test(ticketIdValue || "")
  ? Number(ticketIdValue)
  : null;

const titleElement = document.getElementById("ticket-title");
const metaElement = document.getElementById("ticket-meta");
const messageElement = document.getElementById("ticket-message");

const breadcrumbProject = document.getElementById("breadcrumb-project");
const breadcrumbTicket = document.getElementById("breadcrumb-ticket");
const backToProject = document.getElementById("back-to-project");

const bugStatusElement = document.getElementById("bug-status");
const reviewStatusElement = document.getElementById("review-status");
const headerPriorityElement = document.getElementById("header-priority");

const descriptionElement = document.getElementById("ticket-description");
const stepsElement = document.getElementById("ticket-steps");
const attachmentsElement = document.getElementById("ticket-attachments");

const takeButton = document.getElementById("take-ticket");
const assignmentBanner = document.getElementById("assignment-banner");

const assignmentBannerTitle = document.getElementById(
  "assignment-banner-title",
);

const assignmentBannerText = document.getElementById(
  "assignment-banner-text",
);

const responsibleElement = document.getElementById("responsible");
const bugStatusSelect = document.getElementById("bug-status-select");

const parameterReview = document.getElementById("parameter-review");
const parameterPriority = document.getElementById("parameter-priority");
const parameterDeadline = document.getElementById("parameter-deadline");
const parameterRelease = document.getElementById("parameter-release");
const parameterLinks = document.getElementById("parameter-links");
const createdElement = document.getElementById("ticket-created");

const logoutButton = document.getElementById("logout-button");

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
  Low: "Низкий",
  Medium: "Средний",
  High: "Высокий",
};

const chipClasses = {
  NotFixed: "chip--danger",
  InProgress: "chip--warning",
  Fixed: "chip--success",
  Low: "chip--neutral",
  Medium: "chip--warning",
  High: "chip--danger",
};

let token = localStorage.getItem(TOKEN_KEY);
let currentUserId = null;
let ticket = null;
let isBusy = false;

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

//получает ID пользователя из токена и проверяет роль разработчика
function initializeIdentity() {
  const payload = token ? readJwtPayload(token) : null;
  const userId = Number(payload?.sub);

  if (
    !Number.isSafeInteger(userId) ||
    userId <= 0 ||
    payload?.role !== "Developer"
  ) {
    return false;
  }

  currentUserId = userId;
  return true;
}

function showMessage(message) {
  messageElement.textContent = message;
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

async function readError(response) {
  if (response.status === 401) {
    return "Сессия истекла. Войдите повторно.";
  }

  try {
    const data = await response.json();

    if (data.errors && typeof data.errors === "object") {
      const errors = Object.values(data.errors).flat();
      const firstError = errors.find(
        (item) => typeof item === "string",
      );

      if (firstError) {
        return firstError;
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
    return "Тикет или файл не найден.";
  }

  if (response.status === 409) {
    return "Тикет уже изменился. Обновите страницу.";
  }

  return "Не удалось выполнить запрос.";
}

async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});

  headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(path, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const error = new Error(await readError(response));
    error.status = response.status;
    throw error;
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

function setChip(element, text, className) {
  element.className = `chip ${className}`;
  element.textContent = text;
}

// проверяет, может ли текущий разработчик взять тикет в работу
function canTakeTicket() {
  return Boolean(
    token &&
    ticket &&
    (
      !ticket.assignee ||
      ticket.assignee.id === currentUserId
    ) &&
    ticket.bugStatus === "NotFixed" &&
    ticket.reviewStatus !== "Fixed" &&
    !ticket.closedAt
  );
}

//обновляет доступность кнопки
function updateControls() {
  takeButton.disabled = isBusy || !canTakeTicket();

  assignmentBanner.hidden = !canTakeTicket();

  if (ticket?.assignee?.id === currentUserId) {
    assignmentBannerTitle.textContent = "Тикет назначен вам";
    assignmentBannerText.textContent =
      "Возьмите его в работу, чтобы начать исправление.";
  } else {
    assignmentBannerTitle.textContent = "Тикет никому не назначен";
    assignmentBannerText.textContent =
      "Возьмите его в работу - вы станете ответственным, статус бага сменится на «В разработке».";
  }
}

// оздаёт ссылки на коммиты
function renderLinks(links) {
  parameterLinks.replaceChildren();

  if (!Array.isArray(links) || links.length === 0) {
    parameterLinks.textContent = "—";
    return;
  }

  links.forEach((value) => {
    try {
      const url = new URL(value);

      if (url.protocol !== "http:" && url.protocol !== "https:") {
        return;
      }

      const link = document.createElement("a");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = value;

      parameterLinks.append(link);
    } catch {
    }
  });

  if (!parameterLinks.children.length) {
    parameterLinks.textContent = "—";
  }
}

const attachmentViewer = document.getElementById("attachment-viewer");
const attachmentViewerInfo = document.getElementById("attachment-viewer-info");
const attachmentViewerImage = document.getElementById("attachment-viewer-image");
const attachmentViewerText = document.getElementById("attachment-viewer-text");

const attachmentViewerDownload = document.getElementById(
  "attachment-viewer-download",
);

const attachmentViewerClose = document.getElementById(
  "attachment-viewer-close",
);

let attachmentUrls = [];
let selectedAttachment = null;
let selectedAttachmentUrl = null;

let attachmentRenderVersion = 0;

//освобождает временные ссылки на вложения
function revokeAttachmentUrls() {
  attachmentUrls.forEach((url) => URL.revokeObjectURL(url));
  attachmentUrls = [];
}

//преобразует размер файла в байты, килобайты или мегабайты
function formatFileSize(size) {
  if (!Number.isFinite(size) || size < 0) {
    return "";
  }

  if (size < 1024) {
    return `${size} Б`;
  }

  if (size < 1024 * 1024) {
    return `${Math.round(size / 1024)} КБ`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} МБ`;
}

//загружает содержимое вложения с сервера
async function fetchAttachmentBlob(attachment) {
  if (!token) {
    throw new Error("Сессия истекла. Войдите повторно.");
  }

  const response = await fetch(
    `/api/tickets/${ticketId}/attachments/${attachment.id}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  return response.blob();
}

function closeAttachmentViewer() {
  attachmentViewer.hidden = true;

  attachmentViewerImage.removeAttribute("src");
  attachmentViewerImage.alt = "";
  attachmentViewerImage.hidden = true;

  attachmentViewerText.textContent = "";
  attachmentViewerText.hidden = true;

  selectedAttachment = null;
  selectedAttachmentUrl = null;
}

async function openAttachment(attachment, blob, objectUrl) {
  selectedAttachment = attachment;
  selectedAttachmentUrl = objectUrl;

  attachmentViewerInfo.textContent = [
    attachment.fileName || "Вложение",
    formatFileSize(attachment.size),
  ]
    .filter(Boolean)
    .join(" · ");

  attachmentViewerImage.hidden = true;
  attachmentViewerText.hidden = true;
  attachmentViewerImage.removeAttribute("src");
  attachmentViewerText.textContent = "";

  const contentType = (
    attachment.contentType ||
    blob.type ||
    ""
  ).toLowerCase();

  if (contentType.startsWith("image/")) {
    attachmentViewerImage.src = objectUrl;
    attachmentViewerImage.alt = attachment.fileName || "Изображение";
    attachmentViewerImage.hidden = false;
  } else if (contentType.startsWith("text/")) {
    attachmentViewerText.textContent = await blob.text();
    attachmentViewerText.hidden = false;
  } else {
    attachmentViewerText.textContent =
      "Предпросмотр этого типа файла недоступен. Вы можете скачать файл.";
    attachmentViewerText.hidden = false;
  }

  attachmentViewer.hidden = false;
  attachmentViewerClose.focus();
}

attachmentViewerClose.addEventListener("click", closeAttachmentViewer);

attachmentViewerDownload.addEventListener("click", () => {
  if (!selectedAttachment || !selectedAttachmentUrl) {
    return;
  }

  const link = document.createElement("a");

  link.href = selectedAttachmentUrl;
  link.download = selectedAttachment.fileName || "attachment";

  document.body.append(link);
  link.click();
  link.remove();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !attachmentViewer.hidden) {
    closeAttachmentViewer();
  }
});

window.addEventListener("pagehide", revokeAttachmentUrls);

//создаёт плитки вложений и загружает их содержимое
async function renderAttachments(attachments) {
  const version = ++attachmentRenderVersion;

  closeAttachmentViewer();
  revokeAttachmentUrls();
  attachmentsElement.replaceChildren();

  if (!Array.isArray(attachments) || attachments.length === 0) {
    attachmentsElement.textContent = "Вложений нет";
    return;
  }

  attachments.forEach((attachment) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ticket-attachment-button";
    button.disabled = true;

    const preview = document.createElement("span");
    preview.className = "ticket-attachment-button__preview";
    preview.textContent = "Загрузка…";

    const name = document.createElement("span");
    name.className = "ticket-attachment-button__name";
    name.textContent = attachment.fileName || "Вложение";
    name.title = attachment.fileName || "Вложение";

    button.append(preview, name);
    attachmentsElement.append(button);

    //загружает файл и создаёт временную ссылку на него
    fetchAttachmentBlob(attachment)
      .then((blob) => {
        if (version !== attachmentRenderVersion) {
          return;
        }

        const objectUrl = URL.createObjectURL(blob);
        attachmentUrls.push(objectUrl);

        const contentType = (
          attachment.contentType ||
          blob.type ||
          ""
        ).toLowerCase();

        preview.replaceChildren();

        if (contentType.startsWith("image/")) {
          const image = document.createElement("img");
          image.src = objectUrl;
          image.alt = "";

          preview.append(image);
        } else {
          preview.textContent = contentType.startsWith("text/")
            ? "TXT"
            : "Файл";
        }

        button.disabled = false;

        //при нажатии открывает загруженное вложение
        button.addEventListener("click", async () => {
          try {
            await openAttachment(attachment, blob, objectUrl);
          } catch {
            showMessage("Не удалось открыть вложение.");
          }
        });
      })
      .catch((error) => {
        if (version !== attachmentRenderVersion) {
          return;
        }

        preview.textContent = "Ошибка";
        name.title = error.message || "Не удалось загрузить вложение";
      });
  });
}

//заполняет страницу загруженными данными тикета
function renderTicket() {
  titleElement.textContent = `#${ticket.id} ${ticket.title}`;
  breadcrumbTicket.textContent = `Тикет #${ticket.id}`;
  document.title = `Тикет #${ticket.id} — BugTracker`;

  metaElement.textContent = `Создан ${formatDate(ticket.createdAt)}`;

  setChip(
    bugStatusElement,
    bugStatusLabels[ticket.bugStatus] || "—",
    chipClasses[ticket.bugStatus] || "chip--neutral",
  );

  setChip(
    reviewStatusElement,
    reviewStatusLabels[ticket.reviewStatus] || "—",
    ticket.reviewStatus === "Fixed"
      ? "chip--success-outline"
      : "chip--outline",
  );

  setChip(
    headerPriorityElement,
    priorityLabels[ticket.priority] || "—",
    chipClasses[ticket.priority] || "chip--neutral",
  );

  descriptionElement.textContent = ticket.description || "—";
  stepsElement.textContent = ticket.steps || "—";

  bugStatusSelect.value =
    bugStatusLabels[ticket.bugStatus] || "Не исправлен";

  setChip(
    parameterReview,
    reviewStatusLabels[ticket.reviewStatus] || "—",
    ticket.reviewStatus === "Fixed"
      ? "chip--success-outline"
      : "chip--outline",
  );

  setChip(
    parameterPriority,
    priorityLabels[ticket.priority] || "—",
    chipClasses[ticket.priority] || "chip--neutral",
  );

  //показывает ответственного или текст «Не назначен»
  if (ticket.assignee) {
    const fullName = [
      ticket.assignee.firstName,
      ticket.assignee.lastName,
    ]
      .filter(Boolean)
      .join(" ");

    responsibleElement.textContent =
      ticket.assignee.id === currentUserId
        ? `${fullName} (вы)`
        : fullName || `Разработчик #${ticket.assignee.id}`;

    responsibleElement.classList.remove("parameter__value--muted");
  } else {
    responsibleElement.textContent = "Не назначен";
    responsibleElement.classList.add("parameter__value--muted");
  }

  //заполняет дедлайн, релиз, ссылки и вложения
  parameterDeadline.textContent = ticket.deadline
    ? formatDate(ticket.deadline)
    : "Не установлен";

  parameterRelease.textContent = ticket.release || "—";

  renderLinks(ticket.links);
  renderAttachments(ticket.attachments);

  createdElement.textContent =
    `Тикет создан ${formatDate(ticket.createdAt)} · Автор #${ticket.authorId}`;

  loadTicketAuthor();

  //настраивает ссылки возврата к проекту
  backToProject.href =
    `project_view.html?id=${encodeURIComponent(ticket.projectId)}`;

  breadcrumbProject.href = backToProject.href;

  updateControls();
}

//загружает название проекта для навигационной цепочки.
async function loadProjectName(projectId) {
  try {
    const project = await apiRequest(`/api/projects/${projectId}`);
    breadcrumbProject.textContent = project.name || "Проект";
  } catch {
    breadcrumbProject.textContent = "Проект";
  }
}

//загружает данные тикета и обновляет страницу
async function loadTicket() {
  isBusy = true;
  updateControls();
  showMessage("Загрузка тикета…");

  try {
    ticket = await apiRequest(`/api/tickets/${ticketId}`);

    renderTicket();
    showMessage("");

    loadProjectName(ticket.projectId);

    if (!canTakeTicket()) {
      showMessage(
        "Тикет уже назначен или его состояние изменилось.",
      );
    }
  } catch (error) {
    titleElement.textContent = "Не удалось загрузить тикет";
    showMessage(error.message);
  } finally {
    isBusy = false;
    updateControls();
  }
}

//отправляет запрос на взятие тикета в работу
takeButton.addEventListener("click", async () => {
  if (isBusy || !canTakeTicket()) {
    return;
  }

  isBusy = true;
  updateControls();
  showMessage("Тикет берётся в работу…");

  try {
    await apiRequest(`/api/tickets/${ticketId}/take`, {
      method: "POST",
    });

    window.location.href =
      `ticket_in_progress.html?id=${encodeURIComponent(ticketId)}`;
  } catch (error) {
    showMessage(error.message);

    if (error.status === 409) {
      try {
        ticket = await apiRequest(`/api/tickets/${ticketId}`);
        renderTicket();
      } catch {
      }
    }
  } finally {
    isBusy = false;
    updateControls();
  }
});

logoutButton.addEventListener("click", () => {
  [
    TOKEN_KEY,
    ROLE_KEY,
    "bugtracker_email",
    "bugtracker_first_name",
    "bugtracker_last_name",
    "bugtracker_must_change_password",
  ].forEach((key) => localStorage.removeItem(key));

  token = null;
  window.location.href = "login.html";
});

if (!token) {
  window.location.href = "login.html";
} else if (!initializeIdentity()) {
  titleElement.textContent = "Нет доступа к странице";
  showMessage("Войдите с ролью разработчика.");
} else if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
  titleElement.textContent = "Тикет не выбран";
  showMessage("Откройте тикет из проекта.");
} else {
  loadTicket();
}

//получает имя автора тикета из события создания в истории
async function loadTicketAuthor() {
  try {
    const history = await apiRequest(
      `/api/tickets/${ticketId}/history`,
    );

    if (!Array.isArray(history)) {
      return;
    }

    const creation = history.find(
      (item) =>
        item.type === "Created" &&
        item.actorId === ticket.authorId,
    );

    if (!creation) {
      return;
    }

    const authorName = [
      creation.actorFirstName,
      creation.actorLastName,
    ]
      .filter(Boolean)
      .join(" ");

    if (!authorName) {
      return;
    }

    metaElement.textContent =
      `Создан ${formatDate(ticket.createdAt)} · ${authorName}`;

    createdElement.textContent =
      `Тикет создан ${formatDate(ticket.createdAt)} · Автор: ${authorName}`;
  } catch (error) {
    console.error("Не удалось загрузить автора тикета:", error);
  }
}