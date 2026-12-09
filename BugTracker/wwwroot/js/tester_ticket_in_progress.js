const API_BASE_URL = "";
const TOKEN_KEY = "bugtracker_token";
const PROJECTS_PAGE = "tester_projects.html";
const PROJECT_PAGE = "tester_project_view.html";
const IN_PROGRESS_PAGE = "tester_ticket_in_progress.html";

const MAX_FILES = 10;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ["png", "jpg", "jpeg", "txt"];
const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg"];

const DEFAULT_FILES_ERROR = "Приложите хотя бы один файл";
const LAST_FILE_DELETE_ERROR =
  "Нельзя удалить последний файл. В тикете должен остаться хотя бы один файл.";

const LOAD_ERROR_TITLE = "Не удалось загрузить тикет";
const SAVE_ERROR_TITLE = "Не удалось сохранить изменения";
const CONFIRM_ERROR_TITLE = "Не удалось подтвердить исправление";
const BAD_DATA_TEXT = "Проверьте введённые данные.";
const FORBIDDEN_TEXT = "Нет доступа к этому тикету.";
const ACTION_FORBIDDEN_TEXT = "Нет прав на изменение этого тикета.";
const NOT_FOUND_TEXT = "Тикет не найден или недоступен.";
const SERVER_ERROR_TEXT = "Не удалось загрузить тикет. Попробуйте позже.";
const SAVE_ERROR_TEXT = "Не удалось сохранить изменения. Попробуйте позже.";

const CONFIRM_ERROR_TEXT =
  "Не удалось подтвердить исправление. Попробуйте позже.";

const RETURN_ERROR_TEXT =
  "Не удалось вернуть тикет на доработку. Попробуйте позже.";

const NETWORK_ERROR_TEXT =
  "Ошибка сети. Проверьте подключение к серверу.";

const NO_TICKET_TEXT =
  "Не указан тикет. Откройте его из списка тикетов проекта.";

const UPLOAD_ERROR_TEXT =
  "Не удалось загрузить файлы. Попробуйте позже.";

const DELETE_ERROR_TEXT =
  "Не удалось удалить вложение. Попробуйте позже.";

const FILE_TOO_LARGE_TEXT = "Слишком большой объём файлов.";

const FILE_NOT_SUPPORTED_TEXT =
  "Один из файлов не поддерживается. Допустимы PNG, JPG и TXT до 10 МБ, файл не должен быть пустым.";

const DEFAULT_RETURN_ERROR = "Обязательное поле";

const FIELD_ERROR_TEXTS = {
  description: "Проверьте описание тикета.",
  priority: "Проверьте выбранный приоритет.",
  deadline: "Проверьте дедлайн.",
  assigneeid: "Проверьте выбранного ответственного.",
  files:
    "Приложите хотя бы один файл. Имя файла не должно быть длиннее 255 символов.",
  reason: "Укажите причину возврата на доработку.",
};

const DETAIL_TEXTS = {
  "Deadline must be in the future.": "Дедлайн должен быть в будущем.",
  "The assignee must be an active developer of this project.":
    "Ответственный должен быть активным разработчиком этого проекта.",
  "Attach at least one file.": "Приложите хотя бы один файл.",
  "A return reason is required.": "Укажите причину возврата на доработку.",
};

const PRIORITY_KEYS = {
  High: "high",
  Medium: "medium",
  Low: "low",
};

const PRIORITY_API = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

const PRIORITY_VIEW = {
  High: { text: "Высокий", className: "chip--danger" },
  Medium: { text: "Средний", className: "chip--warning" },
  Low: { text: "Низкий", className: "chip--neutral" },
};

const BUG_STATUS_VIEW = {
  NotFixed: { text: "Не исправлен", className: "chip--danger" },
  InProgress: { text: "В разработке", className: "chip--warning" },
  Fixed: { text: "Исправлен", className: "chip--success" },
};

const REVIEW_STATUS_VIEW = {
  NotFixed: { text: "Не исправлен", className: "chip--outline" },
  Fixed: { text: "Исправлен", className: "chip--success-outline" },
};

const HISTORY_TEXTS = {
  Created: "тикет создан",
  Updated: "тикет изменён",
  Taken: "тикет взят в работу",
  Abandoned: "отказ от тикета",
  StatusChanged: "обновлено исправление",
  Returned: "тикет возвращён на доработку",
  Confirmed: "исправление подтверждено",
};

//разделяет подробности истории по названиям изменённых полей
const HISTORY_DETAIL_SPLIT =
  /\n(?=(?:Bug status|Release|Links|Description|Priority|Deadline|Assignee ID|Attachments added|Attachment deleted): )/;

//получает ID тикета из адресной строки
const urlParams = new URLSearchParams(window.location.search);
const ticketId = urlParams.get("id");

//элементы навигации и заголовка тикета
const backLink = document.querySelector(".back-link");
const breadcrumbProject = document.getElementById("breadcrumb-project");
const breadcrumbTicket = document.querySelector(".breadcrumbs strong");
const headerTitle = document.querySelector(".ticket-header__title");

const saveButton = document.getElementById("save-ticket-btn");
const returnButton = document.getElementById("return-ticket-btn");
const confirmButton = document.getElementById("confirm-ticket-btn");
const ticketForm = document.querySelector(".ticket-form");

const ticketCreated = document.getElementById("ticket-created");
const metaBugStatus = document.getElementById("ticket-meta-bug-status");
const metaReviewStatus = document.getElementById("ticket-meta-review-status");
const metaPriority = document.getElementById("ticket-meta-priority");

const statusBanner = document.getElementById("ticket-status-banner");
const statusBannerTitle = document.getElementById("status-banner-title");
const ticketBanner = document.getElementById("ticket-banner");
const bannerTitle = ticketBanner.querySelector(".banner__title");
const bannerText = ticketBanner.querySelector(".banner__text");

const titleValue = document.getElementById("ticket-title-value");
const descriptionInput = document.getElementById("ticket-description");
const stepsValue = document.getElementById("ticket-steps-value");
const bugStatusChip = document.getElementById("bug-status-chip");
const reviewStatusChip = document.getElementById("review-status-chip");
const assigneeInput = document.getElementById("ticket-assignee");
const priorityInput = document.getElementById("ticket-priority");
const deadlineInput = document.getElementById("ticket-deadline");

const fixSection = document.getElementById("ticket-fix-section");
const releaseValue = document.getElementById("ticket-release-value");
const linksList = document.getElementById("ticket-links-list");
const paramsCreated = document.getElementById("ticket-params-created");
const historyList = document.getElementById("ticket-history-list");

const customSelects = document.querySelectorAll(".custom-select");
const assigneeSelect = document.getElementById("assignee-select");
const prioritySelect = document.getElementById("priority-select");
const assigneeDropdown = assigneeSelect.querySelector(
  ".custom-select__dropdown",
);

const fileInput = document.getElementById("ticket-files");
const filesList = document.getElementById("ticket-files-list");
const addFileButton = document.getElementById("ticket-add-file");
const filesError = document.getElementById("ticket-files-error");

const viewer = document.getElementById("file-viewer");
const viewerStage = document.getElementById("viewer-stage");
const viewerInfo = document.getElementById("viewer-info");
const viewerImage = document.getElementById("viewer-image");
const viewerDownload = document.getElementById("viewer-download");
const viewerClose = document.getElementById("viewer-close");
const viewerPrev = document.getElementById("viewer-prev");
const viewerNext = document.getElementById("viewer-next");

const returnOverlay = document.getElementById("return-ticket-overlay");
const returnSubtitle = document.getElementById("return-modal-subtitle");
const returnReasonField = document.getElementById("return-reason-field");
const returnReasonInput = document.getElementById("return-reason-input");
const returnReasonError = document.getElementById("return-reason-error");
const returnSubmitButton = document.getElementById("return-ticket-submit");
const returnCloseButtons = document.querySelectorAll("[data-close-return]");

const deleteOverlay = document.getElementById("delete-attachment-overlay");
const deleteText = document.getElementById("delete-attachment-text");
const deleteConfirmButton = document.getElementById(
  "delete-attachment-confirm",
);
const deleteCloseButtons = document.querySelectorAll("[data-close-delete]");

const defaultBannerTitle = bannerTitle.textContent;
const defaultBannerText = bannerText.textContent;

const entries = [];
const developerNames = new Map();

let projectId = null;
let currentUserId = null;
let rejectedMessage = "";
let viewerIndex = 0;
let submitAttempted = false;
let pendingDeleteEntry = null;
let isTicketClosed = false;
let isUploadingFiles = false;
let isDeletingAttachment = false;
let isSavingTicket = false;
let isConfirmingTicket = false;
let isReturningTicket = false;

function logout() {
  window.BugTracker.logout();
}

//отправляет запрос с токеном пользователя
function apiFetch(path, options = {}) {
  const headers = Object.assign(
    {
      Authorization: "Bearer " + localStorage.getItem(TOKEN_KEY),
    },
    options.headers,
  );

  return fetch(API_BASE_URL + path, Object.assign({}, options, { headers }));
}

//возвращает текст ошибки для первого поля из ответа сервера
function getFieldErrorText(data) {
  if (!data || !data.errors) {
    return "";
  }

  const field = Object.keys(data.errors)[0] || "";
  const name = field.split(".").pop().toLowerCase();

  return FIELD_ERROR_TEXTS[name] || BAD_DATA_TEXT;
}

//переводит известные подробные ошибки сервера
function getDetailText(data) {
  const detail = (data && data.detail) || "";

  if (!detail) {
    return "";
  }

  if (DETAIL_TEXTS[detail]) {
    return DETAIL_TEXTS[detail];
  }

  const limitMatch = detail.match(
    /^No more than (\d+) files can be attached\.$/,
  );

  if (limitMatch) {
    return `Можно прикрепить не больше ${limitMatch[1]} файлов.`;
  }

  if (detail.startsWith('File "')) {
    return FILE_NOT_SUPPORTED_TEXT;
  }

  if (/last attachment|at least one (?:file|attachment)/i.test(detail)) {
    return LAST_FILE_DELETE_ERROR;
  }

  if (/closed|confirmed/i.test(detail)) {
    return "Тикет уже закрыт и недоступен для изменений.";
  }

  return "";
}

//выбирает сообщение об ошибке с учётом HTTP-статуса и ответа сервера
async function readApiError(response, fallback) {
  if (response.status === 404) {
    return NOT_FOUND_TEXT;
  }

  if (response.status === 413) {
    return FILE_TOO_LARGE_TEXT;
  }

  let data = null;

  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }

  if (response.status === 403) {
    return getDetailText(data) || ACTION_FORBIDDEN_TEXT;
  }

  if (response.status === 400) {
    return getFieldErrorText(data) || getDetailText(data) || fallback;
  }

  if (response.status === 409 || response.status === 422) {
    return getDetailText(data) || fallback;
  }

  return fallback;
}

//возвращает адрес проекта или списка проектов, если ID проекта ещё неизвестен
function getProjectUrl() {
  if (!projectId) {
    return PROJECTS_PAGE;
  }

  return PROJECT_PAGE + "?id=" + encodeURIComponent(projectId);
}

//устанавливает начальный адрес кнопки возврата
function initNavigation() {
  if (backLink) {
    backLink.href = PROJECTS_PAGE;
  }
}

//показывает плашку с заголовком и текстом ошибки
function showActionError(title, message) {
  bannerTitle.textContent = title;
  bannerText.textContent = message;
  ticketBanner.hidden = false;
}

//показывает плашку ошибки загрузки тикета
function showLoadError(message) {
  showActionError(LOAD_ERROR_TITLE, message);
}

//добавляет или убирает оформление ошибки у поля
function setFieldError(field, errorElement, hasError, message) {
  field.classList.toggle("input-field--error", hasError);

  if (typeof message === "string") {
    errorElement.textContent = message;
  }

  errorElement.hidden = !hasError;
}

//проверяет, приложен ли хотя бы один файл
function isFormValid() {
  return entries.length > 0;
}

//возвращает исходные тексты плашки
function resetBanner() {
  bannerTitle.textContent = defaultBannerTitle;
  bannerText.textContent = defaultBannerText;
}

//обновляет ошибку и кнопку сохранения после попытки отправки формы
function updateFormState() {
  if (!submitAttempted) {
    return;
  }

  const valid = isFormValid();
  resetBanner();
  ticketBanner.hidden = valid;
  saveButton.disabled = !valid || isSavingTicket;
}

//закрывает все пользовательские выпадающие списки
function closeSelects() {
  customSelects.forEach((select) => select.classList.remove("is-open"));
}

//настраивает открытие списка и выбор одного из его вариантов
function initSelect(select) {
  const trigger = select.querySelector(".custom-select__trigger");
  const text = select.querySelector(".custom-select__text");
  const hidden = select.querySelector('input[type="hidden"]');
  const dropdown = select.querySelector(".custom-select__dropdown");

  trigger.addEventListener("click", () => {
    if (isTicketClosed) {
      return;
    }

    const isOpen = select.classList.contains("is-open");
    closeSelects();
    select.classList.toggle("is-open", !isOpen);
  });

  dropdown.addEventListener("click", (event) => {
    if (isTicketClosed) {
      return;
    }

    const option = event.target.closest(".custom-select__option");

    if (!option) {
      return;
    }

    const value = option.dataset.value;
    text.textContent = option.textContent.trim();
    text.classList.toggle("has-value", value !== "");
    hidden.value = value;
    select.classList.remove("is-open");
  });
}

//устанавливает значение и подпись пользовательского списка
function setSelectValue(select, hidden, value, label) {
  const text = select.querySelector(".custom-select__text");
  hidden.value = value;
  text.textContent = label;
  text.classList.toggle("has-value", value !== "");
}

function setChip(element, value, views) {
  const view = views[value] || {
    text: value || "",
    className: "chip--neutral",
  };

  Array.from(element.classList)
    .filter((name) => name.startsWith("chip--"))
    .forEach((name) => element.classList.remove(name));

  element.classList.add(view.className);
  element.textContent = view.text;
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function parseDate(value) {
  if (!value) {
    return null;
  }

  const date = new Date(String(value).replace(/(\.\d{3})\d+/, "$1"));

  return Number.isNaN(date.getTime()) ? null : date;
}

//форматирует дату и время с указанием года
function formatDateTime(value) {
  const date = parseDate(value);

  if (!date) {
    return "";
  }

  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

//форматирует дату и время без года
function formatShortDateTime(value) {
  const date = parseDate(value);

  if (!date) {
    return "";
  }

  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseDeadlineInput(value) {
  const trimmed = String(value || "").trim();

  if (!trimmed) {
    return null;
  }

  const match = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/);

  if (!match) {
    return null;
  }

  const date = new Date(
    Number(match[3]),
    Number(match[2]) - 1,
    Number(match[1]),
    Number(match[4]),
    Number(match[5]),
  );

  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

//заполняет поле дедлайна и обновляет кнопку очистки
function setDeadline(value) {
  const wrap = deadlineInput.closest(".date-input");
  const clearButton = wrap.querySelector("[data-clear-deadline]");
  const hasValue = value !== "";

  deadlineInput.dataset.original = value;
  deadlineInput.value = value;
  updateDeadlineOverdue();

  wrap.classList.toggle("has-value", hasValue);

  if (clearButton) {
    clearButton.hidden = !hasValue || isTicketClosed;
  }
}

//проверяет просрочку и обновляет оформление поля
function updateDeadlineOverdue() {
  const message = document.getElementById("deadline-overdue-message");
  const deadline = parseDeadlineInput(deadlineInput.value);
  const deadlineTime = deadline ? new Date(deadline).getTime() : NaN;

  const overdue =
    !isTicketClosed &&
    Number.isFinite(deadlineTime) &&
    deadlineTime < Date.now();

  deadlineInput.classList.toggle("deadline-overdue", overdue);
  message.hidden = !overdue;
}

deadlineInput.addEventListener("change", updateDeadlineOverdue);

function getExtension(name) {
  return name.split(".").pop().toLowerCase();
}

//форматирует размер файла в килобайтах или мегабайтах
function formatSize(bytes) {
  if (!bytes) {
    return "";
  }

  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  }

  return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
}

//загружает вложение и создаёт временную ссылку, если её ещё нет
function ensureBlob(entry) {
  if (entry.url) {
    return Promise.resolve(entry.url);
  }

  if (entry.loading) {
    return entry.loading;
  }

  entry.loading = apiFetch(
    "/api/tickets/" +
      encodeURIComponent(ticketId) +
      "/attachments/" +
      encodeURIComponent(entry.id),
  )
    .then((response) => {
      if (response.status === 401) {
        logout();
        return null;
      }

      if (!response.ok) {
        return null;
      }

      return response.blob();
    })
    .then((blob) => {
      if (blob) {
        entry.url = URL.createObjectURL(blob);
        entry.isObjectUrl = true;
      }

      return entry.url;
    })
    .catch(() => "")
    .finally(() => {
      entry.loading = null;
    });

  return entry.loading;
}

//загружает предпросмотр и обновляет список файлов
async function loadPreview(entry) {
  const url = await ensureBlob(entry);

  if (url && entries.includes(entry)) {
    renderFiles();
  }
}

//возвращает только вложения-изображения
function getImages() {
  return entries.filter((entry) => entry.isImage);
}

//скачивает выбранное вложение
async function downloadEntry(entry) {
  if (!entry) {
    return;
  }

  const url = await ensureBlob(entry);

  if (!url) {
    return;
  }

  const link = document.createElement("a");
  link.href = url;
  link.download = entry.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

//обновляет ошибку файлов и состояние формы
function updateFilesState() {
  const hasFiles = entries.length > 0;
  const showEmptyError = submitAttempted && !hasFiles;
  addFileButton.classList.toggle("add-file--error", showEmptyError);

  if (rejectedMessage) {
    filesError.textContent = rejectedMessage;
    filesError.hidden = false;
  } else {
    filesError.textContent = DEFAULT_FILES_ERROR;
    filesError.hidden = !showEmptyError;
  }

  updateFormState();
}

function showValidationErrors() {
  submitAttempted = true;
  updateFilesState();
}

//показывает выбранное изображение и информацию о нём
async function renderViewer() {
  const images = getImages();
  const entry = images[viewerIndex];

  if (!entry) {
    closeViewer();
    return;
  }

  const url = await ensureBlob(entry);

  if (!url || !viewer.classList.contains("is-open")) {
    return;
  }

  const sizeText = formatSize(entry.size);
  const parts = [entry.name, `${viewerIndex + 1} из ${images.length}`];

  if (sizeText) {
    parts.push(sizeText);
  }

  viewerImage.src = url;
  viewerImage.alt = entry.name;
  viewerInfo.textContent = parts.join(" · ");
  viewerPrev.hidden = images.length < 2;
  viewerNext.hidden = images.length < 2;
}

//открывает просмотр выбранного изображения
function openViewer(entry) {
  viewerIndex = getImages().indexOf(entry);
  viewer.classList.add("is-open");
  renderViewer();
}

//закрывает просмотр изображения
function closeViewer() {
  viewer.classList.remove("is-open");
  viewerImage.src = "";
}

function stepViewer(delta) {
  const total = getImages().length;

  if (total < 2) {
    return;
  }

  viewerIndex = (viewerIndex + delta + total) % total;
  renderViewer();
}

//открывает окно подтверждения удаления файла
function openDeleteModal(entry) {
  if (isDeletingAttachment || isTicketClosed) {
    return;
  }

  pendingDeleteEntry = entry;
  deleteText.textContent = `Файл ${entry.name} будет удалён без возможности восстановления.`;
  deleteOverlay.classList.add("is-open");
}

//закрывает окно удаления, если запрос не выполняется
function closeDeleteModal(force = false) {
  if (isDeletingAttachment && !force) {
    return;
  }

  deleteOverlay.classList.remove("is-open");
  pendingDeleteEntry = null;
}

//удаляет файл из списка и освобождает временную ссылку
function removeEntry(entry) {
  const index = entries.indexOf(entry);

  if (index === -1) {
    return;
  }

  entries.splice(index, 1);

  if (entry.isObjectUrl && entry.url) {
    URL.revokeObjectURL(entry.url);
  }

  rejectedMessage = "";
  renderFiles();
  updateFilesState();
}

//подтверждает удаление вложения на сервере
async function handleDeleteConfirm() {
  if (!pendingDeleteEntry || isDeletingAttachment) {
    return;
  }

  const entryToDelete = pendingDeleteEntry;

  if (entryToDelete.id === null || entryToDelete.id === undefined) {
    closeDeleteModal(true);
    removeEntry(entryToDelete);
    return;
  }

  isDeletingAttachment = true;
  deleteConfirmButton.disabled = true;

  try {
    const response = await apiFetch(
      "/api/tickets/" +
        encodeURIComponent(ticketId) +
        "/attachments/" +
        encodeURIComponent(entryToDelete.id),
      {
        method: "DELETE",
      },
    );

    if (response.status === 401) {
      logout();
      return;
    }

    if (!response.ok) {
      const isLastFileError =
        entries.length <= 1 &&
        (response.status === 400 ||
          response.status === 409 ||
          response.status === 422);

      const fallback = isLastFileError
        ? LAST_FILE_DELETE_ERROR
        : DELETE_ERROR_TEXT;

      rejectedMessage = await readApiError(response, fallback);
      updateFilesState();
      closeDeleteModal(true);
      return;
    }

    //после удаления обновляет список и историю тикета
    closeDeleteModal(true);
    removeEntry(entryToDelete);
    loadHistory();
  } catch (error) {
    rejectedMessage = NETWORK_ERROR_TEXT;
    updateFilesState();
    closeDeleteModal(true);
  } finally {
    isDeletingAttachment = false;
    deleteConfirmButton.disabled = false;
  }
}

//создаёт плитку изображения или текстового файла
function createTile(entry) {
  const tile = document.createElement("div");
  tile.className = entry.isImage
    ? "ticket-file"
    : "ticket-file ticket-file--text";

  const openButton = document.createElement("button");
  openButton.type = "button";
  openButton.className = "ticket-file__open";
  openButton.title = entry.name;

  //для изображения добавляет миниатюру, для другого файла — значок и тип
  if (entry.isImage) {
    if (entry.url) {
      const preview = document.createElement("img");
      preview.className = "ticket-file__preview";
      preview.src = entry.url;
      preview.alt = "";
      openButton.appendChild(preview);
    }
  } else {
    const icon = document.createElement("span");
    icon.className = "ticket-file__icon";
    icon.setAttribute("aria-hidden", "true");

    const type = document.createElement("span");
    type.className = "ticket-file__type";
    type.textContent = getExtension(entry.name).toUpperCase();

    openButton.append(icon, type);
  }

  //изображение открывает в просмотрщике, другой файл скачивает
  openButton.addEventListener("click", () => {
    if (entry.isImage) {
      openViewer(entry);
    } else {
      downloadEntry(entry);
    }
  });

  const fileName = document.createElement("span");
  fileName.className = "ticket-file__name";
  fileName.textContent = entry.name;
  fileName.title = entry.name;

  tile.append(openButton);

  //добавляет кнопку удаления, если тикет не закрыт
  if (!isTicketClosed) {
    const removeIcon = document.createElement("img");
    removeIcon.src = "../assets/icons/close.svg";
    removeIcon.alt = "";

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "ticket-file__remove";
    removeButton.setAttribute("aria-label", "Удалить файл");
    removeButton.appendChild(removeIcon);
    removeButton.addEventListener("click", () => openDeleteModal(entry));

    tile.append(removeButton);
  }

  tile.append(fileName);
  return tile;
}

//перерисовывает плитки всех файлов
function renderFiles() {
  filesList.querySelectorAll(".ticket-file").forEach((tile) => tile.remove());

  entries.forEach((entry) => {
    filesList.appendChild(createTile(entry));
  });
}

//преобразует данные вложения сервера во внутренний объект страницы
function createAttachmentEntry(attachment) {
  return {
    id: attachment.id,
    name: attachment.fileName,
    size: attachment.size,
    url: "",
    isImage: String(attachment.contentType || "").startsWith("image/"),
    isObjectUrl: false,
    file: null,
    loading: null,
  };
}

//проверяет и загружает новые вложения тикета
async function addFiles(files) {
  if (!ticketId || isUploadingFiles || isTicketClosed) {
    return;
  }

  const validFiles = [];
  const rejected = [];

  //отбирает файлы по формату, размеру и допустимому количеству
  Array.from(files).forEach((file) => {
    const extension = getExtension(file.name);

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      rejected.push(`${file.name} (формат)`);
      return;
    }

    if (file.size === 0) {
      rejected.push(`${file.name} (пустой файл)`);
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      rejected.push(`${file.name} (больше 10 МБ)`);
      return;
    }

    if (entries.length + validFiles.length >= MAX_FILES) {
      rejected.push(`${file.name} (максимум ${MAX_FILES} файлов)`);
      return;
    }

    validFiles.push(file);
  });

  const localRejectedMessage = rejected.length
    ? `Не добавлено: ${rejected.join(", ")}`
    : "";

  if (validFiles.length === 0) {
    rejectedMessage = localRejectedMessage;
    updateFilesState();
    return;
  }

  const formData = new FormData();

  validFiles.forEach((file) => {
    formData.append("files", file);
  });

  isUploadingFiles = true;
  fileInput.disabled = true;

  try {
    const response = await apiFetch(
      "/api/tickets/" + encodeURIComponent(ticketId) + "/attachments",
      {
        method: "POST",
        body: formData,
      },
    );

    if (response.status === 401) {
      logout();
      return;
    }

    if (!response.ok) {
      rejectedMessage = await readApiError(response, UPLOAD_ERROR_TEXT);
      updateFilesState();
      return;
    }

    //добавляет полученные вложения на страницу и обновляет историю
    const added = await response.json();
    const newEntries = Array.isArray(added)
      ? added.map(createAttachmentEntry)
      : [];

    newEntries.forEach((entry) => {
      entries.push(entry);
    });

    rejectedMessage = localRejectedMessage;
    renderFiles();
    updateFilesState();
    newEntries.filter((entry) => entry.isImage).forEach(loadPreview);
    loadHistory();
  } catch (error) {
    rejectedMessage = NETWORK_ERROR_TEXT;
    updateFilesState();
  } finally {
    isUploadingFiles = false;
    fileInput.disabled = isTicketClosed;
  }
}

//открывает окно возврата тикета и очищает прежнюю ошибку
function openReturnModal() {
  if (isReturningTicket || isTicketClosed) {
    return;
  }

  setFieldError(
    returnReasonField,
    returnReasonError,
    false,
    DEFAULT_RETURN_ERROR,
  );

  returnOverlay.classList.add("is-open");
  returnReasonInput.focus();
}

//закрывает окно возврата, если запрос не выполняется
function closeReturnModal(force = false) {
  if (isReturningTicket && !force) {
    return;
  }

  returnOverlay.classList.remove("is-open");

  setFieldError(
    returnReasonField,
    returnReasonError,
    false,
    DEFAULT_RETURN_ERROR,
  );
}

//проверяет причину и отправляет тикет на доработку
async function handleReturnSubmit() {
  if (!ticketId || isReturningTicket) {
    return;
  }

  const reason = returnReasonInput.value.trim();

  if (reason === "") {
    setFieldError(
      returnReasonField,
      returnReasonError,
      true,
      DEFAULT_RETURN_ERROR,
    );
    returnReasonInput.focus();
    return;
  }

  let succeeded = false;
  isReturningTicket = true;
  returnSubmitButton.disabled = true;

  try {
    const response = await apiFetch(
      "/api/tickets/" + encodeURIComponent(ticketId) + "/return",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ reason }),
      },
    );

    if (response.status === 401) {
      logout();
      return;
    }

    if (!response.ok) {
      const errorMessage = await readApiError(response, RETURN_ERROR_TEXT);
      setFieldError(returnReasonField, returnReasonError, true, errorMessage);
      return;
    }

    succeeded = true;
    closeReturnModal(true);
    window.location.href = getProjectUrl();
  } catch (error) {
    setFieldError(
      returnReasonField,
      returnReasonError,
      true,
      NETWORK_ERROR_TEXT,
    );
  } finally {
    if (!succeeded) {
      isReturningTicket = false;
      returnSubmitButton.disabled = false;
    }
  }
}

//сохраняет описание, приоритет, дедлайн и ответственного
async function handleSaveClick() {
  if (
    !ticketId ||
    isTicketClosed ||
    isSavingTicket ||
    isConfirmingTicket ||
    isReturningTicket
  ) {
    return;
  }

  if (!isFormValid()) {
    showValidationErrors();
    return;
  }

  //собирает изменяемые поля для сервера
  const payload = {
    description: descriptionInput.value.trim(),
    priority: PRIORITY_API[priorityInput.value] || null,
    deadline: parseDeadlineInput(deadlineInput.value),
    assigneeId: assigneeInput.value ? Number(assigneeInput.value) : null,
  };

  isSavingTicket = true;
  saveButton.disabled = true;

  try {
    const response = await apiFetch(
      "/api/tickets/" + encodeURIComponent(ticketId),
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      },
    );

    if (response.status === 401) {
      logout();
      return;
    }

    if (!response.ok) {
      const errorMessage = await readApiError(response, SAVE_ERROR_TEXT);
      showActionError(SAVE_ERROR_TITLE, errorMessage);
      return;
    }

    //после сохранения повторно загружает тикет
    ticketBanner.hidden = true;
    await loadTicket();
  } catch (error) {
    showActionError(SAVE_ERROR_TITLE, NETWORK_ERROR_TEXT);
  } finally {
    isSavingTicket = false;
    saveButton.disabled = submitAttempted && !isFormValid();
  }
}

//подтверждает исправление тикета
async function handleConfirmClick() {
  if (
    !ticketId ||
    isTicketClosed ||
    isConfirmingTicket ||
    isSavingTicket ||
    isReturningTicket
  ) {
    return;
  }

  let succeeded = false;
  isConfirmingTicket = true;
  confirmButton.disabled = true;

  try {
    const response = await apiFetch(
      "/api/tickets/" + encodeURIComponent(ticketId) + "/confirm",
      {
        method: "POST",
      },
    );

    if (response.status === 401) {
      logout();
      return;
    }

    if (!response.ok) {
      const errorMessage = await readApiError(response, CONFIRM_ERROR_TEXT);
      showActionError(CONFIRM_ERROR_TITLE, errorMessage);
      return;
    }

    //после подтверждения возвращает пользователя к проекту
    succeeded = true;
    window.location.href = getProjectUrl();
  } catch (error) {
    showActionError(CONFIRM_ERROR_TITLE, NETWORK_ERROR_TEXT);
  } finally {
    if (!succeeded) {
      isConfirmingTicket = false;
      confirmButton.disabled = false;
    }
  }
}

//форматирует ссылку на коммит или Merge Request
function formatLink(link) {
  try {
    const url = new URL(link);
    const parts = url.pathname.split("/").filter(Boolean);
    const repo = parts.slice(0, 2).join("/");
    const commitIndex = parts.indexOf("commit");

    const requestIndex = parts.findIndex(
      (part) => part === "pull" || part === "merge_requests",
    );

    if (commitIndex !== -1 && parts[commitIndex + 1]) {
      return `Commit ${parts[commitIndex + 1].slice(0, 7)} · ${repo}`;
    }

    if (requestIndex !== -1 && parts[requestIndex + 1]) {
      return `Merge Request #${parts[requestIndex + 1]} · ${repo}`;
    }

    return url.host + url.pathname;
  } catch (error) {
    return link;
  }
}

//показывает ссылки исправления со значком стрелки
function renderLinks(links) {
  linksList.innerHTML = "";

  links.forEach((link) => {
    const anchor = document.createElement("a");
    anchor.className = "merge-request-chip";
    anchor.href = link;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";

    const icon = document.createElement("img");
    icon.src = "../assets/icons/blueArrow.svg";
    icon.alt = "";

    const label = document.createElement("span");
    label.textContent = formatLink(link);

    anchor.append(icon, label);
    linksList.appendChild(anchor);
  });
}

function getUserName(user) {
  return `${user.firstName || ""} ${user.lastName || ""}`.trim();
}

//переводит название статуса для истории изменений
function translateStatus(name) {
  return BUG_STATUS_VIEW[name] ? BUG_STATUS_VIEW[name].text : name;
}

//переводит название приоритета для истории изменений
function translatePriority(name) {
  if (name === "none") {
    return "не задан";
  }

  return PRIORITY_VIEW[name] ? PRIORITY_VIEW[name].text : name;
}

//форматирует дедлайн для истории изменений
function translateDeadline(value) {
  if (value === "none") {
    return "нет";
  }

  return formatDateTime(value) || value;
}

//заменяет ID ответственного именем, если оно известно
function translateAssignee(value) {
  if (value === "none") {
    return "не назначен";
  }

  return developerNames.get(Number(value)) || `№${value}`;
}

function translateNone(value) {
  return value === "none" ? "нет" : value;
}

//переводит одну строку подробностей истории
function translateDetailLine(line) {
  let match = line.match(/^Bug status: (\w+) -> (\w+)\.$/);

  if (match) {
    return `Статус бага: ${translateStatus(match[1])} → ${translateStatus(match[2])}`;
  }

  match = line.match(/^Release: ([\s\S]*) -> ([\s\S]*)\.$/);

  if (match) {
    return `Релиз: ${translateNone(match[1])} → ${translateNone(match[2])}`;
  }

  if (/^Links: /.test(line)) {
    return "Ссылки на коммиты изменены";
  }

  if (/^Description: /.test(line)) {
    return "Описание изменено";
  }

  match = line.match(/^Priority: (\w+) -> (\w+)\.$/);

  if (match) {
    return `Приоритет: ${translatePriority(match[1])} → ${translatePriority(match[2])}`;
  }

  match = line.match(/^Deadline: (\S+) -> (\S+)\.$/);

  if (match) {
    return `Дедлайн: ${translateDeadline(match[1])} → ${translateDeadline(match[2])}`;
  }

  match = line.match(/^Assignee ID: (\w+) -> (\w+)\.$/);

  if (match) {
    return `Ответственный: ${translateAssignee(match[1])} → ${translateAssignee(match[2])}`;
  }

  match = line.match(/^Attachments added: ([\s\S]*)\.$/);

  if (match) {
    return `Добавлены файлы: ${match[1]}`;
  }

  match = line.match(/^Attachment deleted: ([\s\S]*) \(ID: \d+\)\.$/);

  if (match) {
    return `Удалён файл: ${match[1]}`;
  }

  return line;
}

//переводит подробности события истории
function translateHistoryDetails(item) {
  if (!item.details) {
    return "";
  }

  if (item.type === "Returned") {
    return `Причина: ${item.details}`;
  }

  return item.details
    .split(HISTORY_DETAIL_SPLIT)
    .map(translateDetailLine)
    .join("; ");
}

//сортирует события и отображает историю тикета
function renderHistory(items) {
  historyList.innerHTML = "";

  const sorted = items
    .slice()
    .sort(
      (first, second) => new Date(second.createdAt) - new Date(first.createdAt),
    );

  sorted.forEach((item, index) => {
    const row = document.createElement("li");
    row.className =
      index === 0 ? "history-item history-item--active" : "history-item";

    const dot = document.createElement("span");
    dot.className = "history-item__dot";
    dot.setAttribute("aria-hidden", "true");

    const date = document.createElement("span");
    date.className = "history-item__date";
    date.textContent = formatShortDateTime(item.createdAt);

    const actor =
      currentUserId !== null && item.actorId === currentUserId
        ? "Вы"
        : `${item.actorFirstName || ""} ${item.actorLastName || ""}`.trim();

    const action = HISTORY_TEXTS[item.type] || item.type;
    const details = translateHistoryDetails(item);

    const text = document.createElement("p");
    text.className = "history-item__text";
    text.textContent = details
      ? `${actor}: ${action} (${details})`
      : `${actor}: ${action}`;

    row.append(dot, date, text);
    historyList.appendChild(row);
  });
}

//загружает ID текущего пользователя
async function loadCurrentUser() {
  try {
    const response = await apiFetch("/api/users/me");

    if (response.status === 401) {
      logout();
      return;
    }

    if (!response.ok) {
      return;
    }

    const user = await response.json();

    if (typeof user.id === "number") {
      currentUserId = user.id;
    }
  } catch (error) {
    return;
  }
}

//загружает название проекта для навигационной цепочки
async function loadProject() {
  if (!projectId) {
    return;
  }

  try {
    const response = await apiFetch(
      "/api/projects/" + encodeURIComponent(projectId),
    );

    if (response.status === 401) {
      logout();
      return;
    }

    if (!response.ok) {
      return;
    }

    const project = await response.json();
    const projectName = project.name || project.title || "";

    if (projectName && breadcrumbProject) {
      breadcrumbProject.textContent = projectName;
    }
  } catch (error) {
    return;
  }
}

async function loadDevelopers(assignee) {
  if (!projectId) {
    return;
  }

  try {
    const response = await apiFetch(
      "/api/projects/" + encodeURIComponent(projectId) + "/developers",
    );

    if (response.status === 401) {
      logout();
      return;
    }

    if (!response.ok) {
      return;
    }

    const developers = await response.json();

    if (!Array.isArray(developers)) {
      return;
    }

    const options = developers.slice();

    if (assignee && !options.some((item) => item.id === assignee.id)) {
      options.unshift(assignee);
    }

    assigneeDropdown.innerHTML = "";

    options.forEach((developer) => {
      const name = getUserName(developer);
      developerNames.set(developer.id, name);

      const option = document.createElement("div");
      option.className = "custom-select__option";
      option.dataset.value = String(developer.id);
      option.textContent = name;
      assigneeDropdown.appendChild(option);
    });
  } catch (error) {
    return;
  }
}

//загружает и отображает историю изменений тикета
async function loadHistory() {
  try {
    const response = await apiFetch(
      "/api/tickets/" + encodeURIComponent(ticketId) + "/history",
    );

    if (response.status === 401) {
      logout();
      return;
    }

    if (!response.ok) {
      return;
    }

    const items = await response.json();

    if (Array.isArray(items)) {
      renderHistory(items);
    }
  } catch (error) {
    return;
  }
}

//заполняет экран данными тикета
function fillTicket(ticket) {
  const number = `#${ticket.id}`;
  const created = formatDateTime(ticket.createdAt);
  const isAuthor = currentUserId !== null && ticket.authorId === currentUserId;
  const assigneeName = ticket.assignee ? getUserName(ticket.assignee) : "";
  const links = Array.isArray(ticket.links) ? ticket.links : [];

  const awaitingReview =
    ticket.bugStatus === "Fixed" && ticket.reviewStatus === "NotFixed";

  isTicketClosed = ticket.reviewStatus === "Fixed";

  if (ticket.assignee) {
    developerNames.set(ticket.assignee.id, assigneeName);
  }

  //заполняет заголовки, название, описание и шаги
  document.title = `Тикет ${number} - BugTracker`;
  headerTitle.textContent = `${number} ${ticket.title}`;
  breadcrumbTicket.textContent = `Тикет ${number}`;
  titleValue.textContent = ticket.title || "";
  descriptionInput.value = ticket.description || "";
  stepsValue.textContent = ticket.steps || "";

  ticketCreated.textContent = created
    ? `Создан ${created}${isAuthor ? " · вами" : ""}`
    : "";

  paramsCreated.textContent = created ? `Тикет создан ${created}` : "";

  //заполняет плашки статусов и приоритета
  setChip(metaBugStatus, ticket.bugStatus, BUG_STATUS_VIEW);
  setChip(metaReviewStatus, ticket.reviewStatus, REVIEW_STATUS_VIEW);
  setChip(metaPriority, ticket.priority, PRIORITY_VIEW);
  setChip(bugStatusChip, ticket.bugStatus, BUG_STATUS_VIEW);
  setChip(reviewStatusChip, ticket.reviewStatus, REVIEW_STATUS_VIEW);

  const statusBannerText = document.getElementById(
    "status-banner-text",
  );

  const statusBannerIcon = statusBanner.querySelector(".banner__icon");

  statusBanner.classList.remove("banner--info");
  statusBanner.classList.add("banner--warning");

  if (statusBannerIcon) {
    statusBannerIcon.src = "../assets/icons/info-warning.svg";
  }

  statusBannerTitle.textContent = ticket.bugStatus === "NotFixed"
    ? "Баг не исправлен"
    : assigneeName
      ? `Баг в разработке: ${assigneeName}`
      : "Баг в разработке";

  if (statusBannerText) {
    statusBannerText.textContent =
      "Проверка станет доступна, когда разработчик установит статус «Исправлен».";
  }

  statusBanner.hidden = false;

  saveButton.hidden = isTicketClosed;

  if (returnButton) {
    returnButton.hidden = !awaitingReview;
    returnButton.disabled = true;
  }

  if (confirmButton) {
    confirmButton.hidden = !awaitingReview;
    confirmButton.disabled = true;
  }

  descriptionInput.disabled = isTicketClosed;
  deadlineInput.disabled = isTicketClosed;
  fileInput.disabled = isTicketClosed || isUploadingFiles;
  addFileButton.hidden = isTicketClosed;

  customSelects.forEach((select) => {
    const trigger = select.querySelector(".custom-select__trigger");

    if (trigger) {
      trigger.disabled = isTicketClosed;
    }
  });

  //устанавливает выбранного ответственного
  if (ticket.assignee) {
    setSelectValue(
      assigneeSelect,
      assigneeInput,
      String(ticket.assignee.id),
      assigneeName,
    );
  } else {
    setSelectValue(assigneeSelect, assigneeInput, "", "Не назначен");
  }

  //устанавливает выбранный приоритет
  if (ticket.priority && PRIORITY_KEYS[ticket.priority]) {
    setSelectValue(
      prioritySelect,
      priorityInput,
      PRIORITY_KEYS[ticket.priority],
      PRIORITY_VIEW[ticket.priority].text,
    );
  } else {
    setSelectValue(prioritySelect, priorityInput, "", "Не выбран");
  }

  setDeadline(formatDateTime(ticket.deadline));

  //показывает релиз и ссылки исправления, если они есть
  releaseValue.textContent = ticket.release || "";
  renderLinks(links);
  fixSection.hidden = !ticket.release && links.length === 0;

  //формирует пояснение в окне возврата тикета
  returnSubtitle.textContent = assigneeName
    ? `Тикет ${number} вернётся к ответственному ${assigneeName}, статус бага сменится на «Не исправлен». Ему придёт уведомление.`
    : `Тикет ${number} вернётся к ответственному, статус бага сменится на «Не исправлен». Ему придёт уведомление.`;

  entries.forEach((entry) => {
    if (entry.isObjectUrl && entry.url) {
      URL.revokeObjectURL(entry.url);
    }
  });

  entries.length = 0;

  (ticket.attachments || []).forEach((attachment) => {
    entries.push(createAttachmentEntry(attachment));
  });

  renderFiles();
  updateFilesState();
  entries.filter((entry) => entry.isImage).forEach(loadPreview);
}

//возвращает текст ошибки загрузки по HTTP-статусу
function readLoadErrorText(status) {
  if (status === 403) {
    return FORBIDDEN_TEXT;
  }

  if (status === 404) {
    return NOT_FOUND_TEXT;
  }

  return SERVER_ERROR_TEXT;
}

//загружает тикет и связанные данные
async function loadTicket() {
  try {
    const response = await apiFetch(
      "/api/tickets/" + encodeURIComponent(ticketId),
    );

    if (response.status === 401) {
      logout();
      return;
    }

    if (!response.ok) {
      showLoadError(readLoadErrorText(response.status));
      return;
    }

    const ticket = await response.json();

    //перенаправляет исправленный или закрытый тикет на другой экран
    if (
      ticket.bugStatus === "Fixed" ||
      ticket.reviewStatus === "Fixed" ||
      ticket.closedAt
    ) {
      window.location.replace(
        "tester_ticket_view.html?id=" + encodeURIComponent(ticketId),
      );
      return;
    }

    if (
      ticket.bugStatus !== "InProgress" &&
      ticket.bugStatus !== "NotFixed"
    ) {
      showLoadError(
        "Тикет больше не находится в разработке. Откройте его из проекта.",
      );
      return;
    }

    projectId = ticket.projectId;

    //обновляет ссылки возврата к проекту
    if (backLink) {
      backLink.href = getProjectUrl();
    }

    if (breadcrumbProject) {
      breadcrumbProject.href = getProjectUrl();
    }

    fillTicket(ticket);
    loadProject();
    await loadDevelopers(ticket.assignee);
    loadHistory();
  } catch (error) {
    showLoadError(NETWORK_ERROR_TEXT);
  }
}

//проверяет наличие ID и запускает загрузку пользователя и тикета
async function init() {
  if (!ticketId) {
    showLoadError(NO_TICKET_TEXT);
    return;
  }

  await loadCurrentUser();
  loadTicket();
}

initNavigation();
renderFiles();
updateFilesState();

ticketForm.addEventListener("submit", (event) => event.preventDefault());
saveButton.addEventListener("click", handleSaveClick);

if (confirmButton) {
  confirmButton.addEventListener("click", handleConfirmClick);
}

customSelects.forEach(initSelect);

document.addEventListener("click", (event) => {
  if (!event.target.closest(".custom-select")) {
    closeSelects();
  }
});

//загружает выбранные файлы и очищает поле выбора
fileInput.addEventListener("change", () => {
  addFiles(fileInput.files);
  fileInput.value = "";
});

//настраивает кнопки просмотра изображений
viewerClose.addEventListener("click", closeViewer);
viewerPrev.addEventListener("click", () => stepViewer(-1));
viewerNext.addEventListener("click", () => stepViewer(1));

viewerDownload.addEventListener("click", () => {
  downloadEntry(getImages()[viewerIndex]);
});

//закрывает просмотр при нажатии на фон
viewerStage.addEventListener("click", (event) => {
  if (event.target === viewerStage) {
    closeViewer();
  }
});

//настраивает открытие и закрытие окна возврата
if (returnButton) {
  returnButton.addEventListener("click", openReturnModal);
}

returnCloseButtons.forEach((button) => {
  button.addEventListener("click", () => closeReturnModal());
});

returnOverlay.addEventListener("click", (event) => {
  if (event.target === returnOverlay) {
    closeReturnModal();
  }
});

//убирает ошибку причины возврата после ввода текста
returnReasonInput.addEventListener("input", () => {
  if (returnReasonInput.value.trim() !== "") {
    setFieldError(
      returnReasonField,
      returnReasonError,
      false,
      DEFAULT_RETURN_ERROR,
    );
  }
});

returnSubmitButton.addEventListener("click", handleReturnSubmit);

//настраивает закрытие окна удаления вложения
deleteCloseButtons.forEach((button) => {
  button.addEventListener("click", () => closeDeleteModal());
});

deleteOverlay.addEventListener("click", (event) => {
  if (event.target === deleteOverlay) {
    closeDeleteModal();
  }
});

deleteConfirmButton.addEventListener("click", handleDeleteConfirm);

//управляет окнами и просмотром изображений с клавиатуры
document.addEventListener("keydown", (event) => {
  if (viewer.classList.contains("is-open")) {
    if (event.key === "Escape") {
      closeViewer();
    } else if (event.key === "ArrowLeft") {
      stepViewer(-1);
    } else if (event.key === "ArrowRight") {
      stepViewer(1);
    }
    return;
  }

  if (event.key === "Escape" && returnOverlay.classList.contains("is-open")) {
    closeReturnModal();
    return;
  }

  if (event.key === "Escape" && deleteOverlay.classList.contains("is-open")) {
    closeDeleteModal();
  }
});

init();