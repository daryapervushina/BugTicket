const API_BASE_URL = "";
const ME_URL = API_BASE_URL + "/api/users/me";
const TOKEN_KEY = "bugtracker_token";
const ROLE_KEY = "bugtracker_role";
const EMAIL_KEY = "bugtracker_email";
const FIRST_NAME_KEY = "bugtracker_first_name";
const LAST_NAME_KEY = "bugtracker_last_name";
const MUST_CHANGE_KEY = "bugtracker_must_change_password";
const LOGIN_PAGE = "login.html";

const ROLE_LABELS = {
  Developer: "Разработчик",
  Tester: "Тестировщик",
  Admin: "Администратор",
};

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ["png", "jpg", "jpeg", "txt"];
const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg"];
const DEFAULT_FILES_ERROR = "Приложите хотя бы один файл";

const projectId = new URLSearchParams(window.location.search).get("projectId");

const avatarElement = document.getElementById("profile-avatar");
const nameElement = document.getElementById("profile-name");
const emailElement = document.getElementById("profile-email");
const roleElement = document.getElementById("profile-role");
const logoutButton = document.getElementById("logout-btn");
const saveButton = document.getElementById("save-ticket-btn");
const ticketBanner = document.getElementById("ticket-banner");
const titleField = document.getElementById("title-field");
const titleInput = document.getElementById("ticket-title");
const titleError = document.getElementById("title-error");
const stepsField = document.getElementById("steps-field");
const stepsInput = document.getElementById("ticket-steps");
const stepsError = document.getElementById("steps-error");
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

const entries = [];
let rejectedMessage = "";
let viewerIndex = 0;

function redirectToLogin() {
  window.location.href = LOGIN_PAGE;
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

function isFormValid() {
  return (
    titleInput.value.trim() !== "" &&
    stepsInput.value.trim() !== "" &&
    entries.length > 0
  );
}

function updateFormState() {
  const valid = isFormValid();
  ticketBanner.hidden = valid;
  saveButton.disabled = !valid;
}

function updateTitleState() {
  setFieldError(titleField, titleError, titleInput.value.trim() === "");
  updateFormState();
}

function updateStepsState() {
  setFieldError(stepsField, stepsError, stepsInput.value.trim() === "");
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

if (!localStorage.getItem(TOKEN_KEY)) {
  redirectToLogin();
} else {
  fillProfile();
  loadCurrentUser();
  loadDevelopers();
  logoutButton.addEventListener("click", logout);
  titleInput.addEventListener("input", updateTitleState);
  stepsInput.addEventListener("input", updateStepsState);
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
