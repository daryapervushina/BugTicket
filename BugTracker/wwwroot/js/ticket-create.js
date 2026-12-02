const API_BASE_URL = "";
const ME_URL = API_BASE_URL + "/api/users/me";
const TOKEN_KEY = "bugtracker_token";
const ROLE_KEY = "bugtracker_role";
const EMAIL_KEY = "bugtracker_email";
const FIRST_NAME_KEY = "bugtracker_first_name";
const LAST_NAME_KEY = "bugtracker_last_name";
const MUST_CHANGE_KEY = "bugtracker_must_change_password";
const LOGIN_PAGE = "login.html";
const PROJECTS_PAGE = "tester_projects.html";
const PROJECT_PAGE = "tester_project_view.html";

const ROLE_LABELS = {
  Developer: "Разработчик",
  Tester: "Тестировщик",
  Admin: "Администратор",
};

const PRIORITY_VALUES = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ["png", "jpg", "jpeg", "txt"];
const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg"];
const DEFAULT_FILES_ERROR = "Приложите хотя бы один файл";
const SAVE_ERROR_TITLE = "Не удалось сохранить тикет";
const DEADLINE_PAST_TEXT =
  "Дедлайн не может быть в прошлом. Выберите другое время.";
const DEADLINE_FORMAT_TEXT = "Укажите дату и время в формате ДД.ММ.ГГГГ ЧЧ:ММ.";
const BAD_DATA_TEXT = "Проверьте введённые данные.";
const FORBIDDEN_TEXT = "Создавать тикеты может только тестировщик.";
const NOT_FOUND_TEXT = "Проект не найден или недоступен.";
const TOO_LARGE_TEXT = "Слишком большой объём файлов.";
const SERVER_ERROR_TEXT = "Не удалось сохранить тикет. Попробуйте позже.";
const NETWORK_ERROR_TEXT = "Ошибка сети. Проверьте подключение к серверу.";
const NO_PROJECT_TEXT =
  "Не указан проект. Откройте создание тикета со страницы проекта.";

const FIELD_ERROR_TEXTS = {
  title:
    "Проверьте название тикета: оно обязательно и не длиннее 100 символов.",
  description: "Проверьте описание тикета.",
  steps: "Заполните шаги воспроизведения.",
  files:
    "Приложите хотя бы один файл. Имя файла не должно быть длиннее 255 символов.",
  assigneeid: "Проверьте выбранного ответственного.",
  priority: "Проверьте выбранный приоритет.",
  deadline: "Проверьте дедлайн.",
};

const urlParams = new URLSearchParams(window.location.search);
const projectId = urlParams.get("projectId") || urlParams.get("id");

const brandLink = document.querySelector(".brand");
const navProjectsLink = document.querySelector(".sidebar__nav .nav-item");
const backLink = document.querySelector(".back-link");
const cancelButton = document.querySelector(
  ".ticket-header__actions .button--secondary",
);
const breadcrumbProject = document.querySelector(
  ".breadcrumbs span:nth-of-type(3)",
);
const avatarElement = document.getElementById("profile-avatar");
const nameElement = document.getElementById("profile-name");
const emailElement = document.getElementById("profile-email");
const roleElement = document.getElementById("profile-role");
const logoutButton = document.getElementById("logout-btn");
const saveButton = document.getElementById("save-ticket-btn");
const ticketForm = document.querySelector(".ticket-form");
const ticketBanner = document.getElementById("ticket-banner");
const bannerTitle = ticketBanner.querySelector(".banner__title");
const bannerText = ticketBanner.querySelector(".banner__text");
const titleField = document.getElementById("title-field");
const titleInput = document.getElementById("ticket-title");
const titleError = document.getElementById("title-error");
const descriptionInput = document.getElementById("ticket-description");
const stepsField = document.getElementById("steps-field");
const stepsInput = document.getElementById("ticket-steps");
const stepsError = document.getElementById("steps-error");
const assigneeInput = document.getElementById("ticket-assignee");
const priorityInput = document.getElementById("ticket-priority");
const deadlineField = document.getElementById("deadline-field");
const deadlineInput = document.getElementById("ticket-deadline");
const deadlineError = document.getElementById("deadline-error");
const customSelects = document.querySelectorAll(".custom-select");
const assigneeDropdown = document.querySelector(
  "#assignee-select .custom-select__dropdown",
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

const defaultBannerTitle = bannerTitle.textContent;
const defaultBannerText = bannerText.textContent;

const entries = [];
let rejectedMessage = "";
let viewerIndex = 0;
let saving = false;
let lastDeadlineError = "";

function redirectToLogin() {
  window.location.href = LOGIN_PAGE;
}

function getProjectUrl() {
  if (!projectId) {
    return PROJECTS_PAGE;
  }

  return PROJECT_PAGE + "?id=" + encodeURIComponent(projectId);
}

function initNavigation() {
  if (brandLink) {
    brandLink.href = PROJECTS_PAGE;
  }

  if (navProjectsLink) {
    navProjectsLink.href = PROJECTS_PAGE;
  }

  if (backLink) {
    backLink.href = getProjectUrl();
  }

  if (cancelButton) {
    cancelButton.addEventListener("click", () => {
      window.location.href = getProjectUrl();
    });
  }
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

async function loadProject() {
  if (!projectId || !breadcrumbProject) {
    return;
  }

  const token = localStorage.getItem(TOKEN_KEY);

  try {
    const response = await fetch(
      API_BASE_URL + "/api/projects/" + encodeURIComponent(projectId),
      {
        headers: {
          Authorization: "Bearer " + token,
        },
      },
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

    if (projectName) {
      breadcrumbProject.textContent = projectName;
    }
  } catch (error) {
    return;
  }
}

function createAssigneeOption(developer) {
  const option = document.createElement("div");
  option.className = "custom-select__option";
  option.dataset.value = String(developer.id);
  option.textContent = `${developer.firstName} ${developer.lastName}`.trim();
  return option;
}

async function loadDevelopers() {
  if (!projectId) {
    return;
  }

  const token = localStorage.getItem(TOKEN_KEY);

  try {
    const response = await fetch(
      API_BASE_URL +
        "/api/projects/" +
        encodeURIComponent(projectId) +
        "/developers",
      {
        headers: {
          Authorization: "Bearer " + token,
        },
      },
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

    developers.forEach((developer) => {
      assigneeDropdown.appendChild(createAssigneeOption(developer));
    });
  } catch (error) {
    return;
  }
}

function setFieldError(field, errorElement, hasError) {
  field.classList.toggle("input-field--error", hasError);
  errorElement.hidden = !hasError;
}

function parseDeadline(value) {
  const match = value
    .trim()
    .match(/^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/);

  if (!match) {
    return null;
  }

  const day = Number(match[1]);
  const month = Number(match[2]) - 1;
  const year = Number(match[3]);
  const hours = Number(match[4]);
  const minutes = Number(match[5]);

  const date = new Date(year, month, day, hours, minutes);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day ||
    date.getHours() !== hours ||
    date.getMinutes() !== minutes
  ) {
    return null;
  }

  return date;
}

function getDeadlineError() {
  const raw = deadlineInput.value.trim();

  if (raw === "") {
    return "";
  }

  const date = parseDeadline(raw);

  if (!date) {
    return DEADLINE_FORMAT_TEXT;
  }

  if (date.getTime() <= Date.now()) {
    return DEADLINE_PAST_TEXT;
  }

  return "";
}

function getDeadlineValue() {
  const date = parseDeadline(deadlineInput.value);
  return date ? date.toISOString() : "";
}

function areRequiredFieldsValid() {
  return (
    titleInput.value.trim() !== "" &&
    stepsInput.value.trim() !== "" &&
    entries.length > 0
  );
}

function isFormValid() {
  return areRequiredFieldsValid() && getDeadlineError() === "";
}

function resetBanner() {
  bannerTitle.textContent = defaultBannerTitle;
  bannerText.textContent = defaultBannerText;
}

function showSaveError(message) {
  bannerTitle.textContent = SAVE_ERROR_TITLE;
  bannerText.textContent = message;
  ticketBanner.hidden = false;
}

function updateFormState() {
  const requiredValid = areRequiredFieldsValid();
  const valid = requiredValid && getDeadlineError() === "";

  resetBanner();
  ticketBanner.hidden = requiredValid;
  saveButton.disabled = !valid || saving;
}

function updateTitleState() {
  setFieldError(titleField, titleError, titleInput.value.trim() === "");
  updateFormState();
}

function updateStepsState() {
  setFieldError(stepsField, stepsError, stepsInput.value.trim() === "");
  updateFormState();
}

function updateDeadlineState() {
  const errorText = getDeadlineError();
  lastDeadlineError = errorText;
  deadlineError.textContent = errorText;
  setFieldError(deadlineField, deadlineError, errorText !== "");
  updateFormState();
}

function closeSelects() {
  customSelects.forEach((select) => select.classList.remove("is-open"));
}

function initSelect(select) {
  const trigger = select.querySelector(".custom-select__trigger");
  const text = select.querySelector(".custom-select__text");
  const hidden = select.querySelector('input[type="hidden"]');
  const dropdown = select.querySelector(".custom-select__dropdown");

  trigger.addEventListener("click", () => {
    const isOpen = select.classList.contains("is-open");
    closeSelects();
    select.classList.toggle("is-open", !isOpen);
  });

  dropdown.addEventListener("click", (event) => {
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

function getExtension(file) {
  return file.name.split(".").pop().toLowerCase();
}

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  }

  return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
}

function getImages() {
  return entries.filter((entry) => entry.isImage);
}

function downloadEntry(entry) {
  if (!entry) {
    return;
  }

  const link = document.createElement("a");
  link.href = entry.url;
  link.download = entry.file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function updateFilesState() {
  const hasFiles = entries.length > 0;
  addFileButton.classList.toggle("add-file--error", !hasFiles);

  if (rejectedMessage) {
    filesError.textContent = rejectedMessage;
    filesError.hidden = false;
  } else {
    filesError.textContent = DEFAULT_FILES_ERROR;
    filesError.hidden = hasFiles;
  }

  updateFormState();
}

function renderViewer() {
  const images = getImages();
  const entry = images[viewerIndex];

  if (!entry) {
    closeViewer();
    return;
  }

  viewerImage.src = entry.url;
  viewerImage.alt = entry.file.name;
  viewerInfo.textContent = `${entry.file.name} · ${viewerIndex + 1} из ${images.length} · ${formatSize(entry.file.size)}`;
  viewerPrev.hidden = images.length < 2;
  viewerNext.hidden = images.length < 2;
}

function openViewer(entry) {
  viewerIndex = getImages().indexOf(entry);
  renderViewer();
  viewer.classList.add("is-open");
}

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

function removeEntry(entry) {
  const index = entries.indexOf(entry);
  if (index === -1) {
    return;
  }

  entries.splice(index, 1);
  URL.revokeObjectURL(entry.url);
  rejectedMessage = "";
  renderFiles();
  updateFilesState();
}

function createTile(entry) {
  const tile = document.createElement("div");
  tile.className = "ticket-file";

  const openButton = document.createElement("button");
  openButton.type = "button";
  openButton.className = "ticket-file__open";
  openButton.title = entry.file.name;

  const fileName = document.createElement("span");
  fileName.className = "ticket-file__name";
  fileName.textContent = entry.file.name;
  openButton.appendChild(fileName);

  openButton.addEventListener("click", () => {
    if (entry.isImage) {
      openViewer(entry);
    } else {
      downloadEntry(entry);
    }
  });

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "ticket-file__remove";
  removeButton.setAttribute("aria-label", "Удалить файл");
  removeButton.innerHTML = '<img src="../assets/icons/close.svg" alt="" />';
  removeButton.addEventListener("click", () => removeEntry(entry));

  tile.append(openButton, removeButton);
  return tile;
}

function renderFiles() {
  filesList.querySelectorAll(".ticket-file").forEach((tile) => tile.remove());

  entries.forEach((entry) => {
    filesList.appendChild(createTile(entry));
  });
}

function addFiles(files) {
  const rejected = [];

  Array.from(files).forEach((file) => {
    const extension = getExtension(file);

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      rejected.push(`${file.name} (формат)`);
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      rejected.push(`${file.name} (больше 10 МБ)`);
      return;
    }

    entries.push({
      file,
      url: URL.createObjectURL(file),
      isImage: IMAGE_EXTENSIONS.includes(extension),
    });
  });

  rejectedMessage = rejected.length
    ? `Не добавлено: ${rejected.join(", ")}`
    : "";
  renderFiles();
  updateFilesState();
}

function buildTicketFormData() {
  const formData = new FormData();

  formData.append("Title", titleInput.value.trim());
  formData.append("Description", descriptionInput.value.trim());
  formData.append("Steps", stepsInput.value.trim());

  if (assigneeInput.value !== "") {
    formData.append("AssigneeId", assigneeInput.value);
  }

  if (PRIORITY_VALUES[priorityInput.value]) {
    formData.append("Priority", PRIORITY_VALUES[priorityInput.value]);
  }

  const deadline = getDeadlineValue();

  if (deadline) {
    formData.append("Deadline", deadline);
  }

  entries.forEach((entry) => {
    formData.append("Files", entry.file);
  });

  return formData;
}

async function getFieldErrorText(response) {
  try {
    const data = await response.json();

    if (!data.errors) {
      return BAD_DATA_TEXT;
    }

    const field = Object.keys(data.errors)[0] || "";
    const name = field.split(".").pop().toLowerCase();

    return FIELD_ERROR_TEXTS[name] || BAD_DATA_TEXT;
  } catch (error) {
    return BAD_DATA_TEXT;
  }
}

async function readSaveError(response) {
  if (response.status === 403) {
    return FORBIDDEN_TEXT;
  }

  if (response.status === 404) {
    return NOT_FOUND_TEXT;
  }

  if (response.status === 413) {
    return TOO_LARGE_TEXT;
  }

  if (response.status === 400) {
    return getFieldErrorText(response);
  }

  if (response.status === 422) {
    return BAD_DATA_TEXT;
  }

  return SERVER_ERROR_TEXT;
}

async function saveTicket() {
  if (getDeadlineError()) {
    updateDeadlineState();
    deadlineInput.focus();
    return;
  }

  if (saving || !isFormValid()) {
    return;
  }

  if (!projectId) {
    showSaveError(NO_PROJECT_TEXT);
    return;
  }

  const token = localStorage.getItem(TOKEN_KEY);
  let succeeded = false;

  saving = true;
  updateFormState();

  try {
    const response = await fetch(
      API_BASE_URL +
        "/api/projects/" +
        encodeURIComponent(projectId) +
        "/tickets",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
        },
        body: buildTicketFormData(),
      },
    );

    if (response.status === 401) {
      logout();
      return;
    }

    if (!response.ok) {
      showSaveError(await readSaveError(response));
      return;
    }

    succeeded = true;
    window.location.href = getProjectUrl();
  } catch (error) {
    showSaveError(NETWORK_ERROR_TEXT);
  } finally {
    if (!succeeded) {
      saving = false;
      saveButton.disabled = !isFormValid();
    }
  }
}

if (!localStorage.getItem(TOKEN_KEY)) {
  redirectToLogin();
} else {
  initNavigation();
  fillProfile();
  loadCurrentUser();
  loadProject();
  loadDevelopers();
  logoutButton.addEventListener("click", logout);
  ticketForm.addEventListener("submit", (event) => event.preventDefault());
  saveButton.addEventListener("click", saveTicket);
  titleInput.addEventListener("input", updateTitleState);
  stepsInput.addEventListener("input", updateStepsState);
  deadlineInput.addEventListener("input", updateDeadlineState);
  deadlineInput.addEventListener("change", updateDeadlineState);

  setInterval(() => {
    if (deadlineInput.value.trim() === "") {
      return;
    }

    const currentError = getDeadlineError();
    if (currentError !== lastDeadlineError) {
      updateDeadlineState();
    }
  }, 15000);

  customSelects.forEach(initSelect);
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".custom-select")) {
      closeSelects();
    }
  });

  fileInput.addEventListener("change", () => {
    addFiles(fileInput.files);
    fileInput.value = "";
  });

  viewerClose.addEventListener("click", closeViewer);
  viewerPrev.addEventListener("click", () => stepViewer(-1));
  viewerNext.addEventListener("click", () => stepViewer(1));
  viewerDownload.addEventListener("click", () => {
    downloadEntry(getImages()[viewerIndex]);
  });

  viewerStage.addEventListener("click", (event) => {
    if (event.target === viewerStage) {
      closeViewer();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (!viewer.classList.contains("is-open")) {
      return;
    }

    if (event.key === "Escape") {
      closeViewer();
    } else if (event.key === "ArrowLeft") {
      stepViewer(-1);
    } else if (event.key === "ArrowRight") {
      stepViewer(1);
    }
  });
}
