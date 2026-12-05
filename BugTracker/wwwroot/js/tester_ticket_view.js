const API_BASE_URL = "";
const TOKEN_KEY = "bugtracker_token";
const PROJECTS_PAGE = "tester_projects.html";
const PROJECT_PAGE = "tester_project_view.html";

const MAX_FILES = 10;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ["png", "jpg", "jpeg", "txt"];
const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg"];
const DEFAULT_FILES_ERROR = "Приложите хотя бы один файл";

const urlParams = new URLSearchParams(window.location.search);
const projectId = urlParams.get("projectId");

const backLink = document.querySelector(".back-link");
const saveButton = document.getElementById("save-ticket-btn");
const returnButton = document.getElementById("return-ticket-btn");
const confirmButton = document.getElementById("confirm-ticket-btn");
const ticketForm = document.querySelector(".ticket-form");
const ticketBanner = document.getElementById("ticket-banner");
const bannerTitle = ticketBanner.querySelector(".banner__title");
const bannerText = ticketBanner.querySelector(".banner__text");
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
const returnOverlay = document.getElementById("return-ticket-overlay");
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

const entries = [
  {
    name: "console_log.txt",
    size: 0,
    url: "",
    isImage: false,
    isObjectUrl: false,
    file: null,
  },
];

let rejectedMessage = "";
let viewerIndex = 0;
let submitAttempted = false;
let pendingDeleteEntry = null;

function logout() {
  window.BugTracker.logout();
}

function getProjectUrl() {
  if (!projectId) {
    return PROJECTS_PAGE;
  }

  return PROJECT_PAGE + "?id=" + encodeURIComponent(projectId);
}

function initNavigation() {
  if (backLink) {
    backLink.href = getProjectUrl();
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
  return entries.length > 0;
}

function resetBanner() {
  bannerTitle.textContent = defaultBannerTitle;
  bannerText.textContent = defaultBannerText;
}

function updateFormState() {
  if (!submitAttempted) {
    return;
  }

  const valid = isFormValid();
  resetBanner();
  ticketBanner.hidden = valid;
  saveButton.disabled = !valid;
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

function getExtension(name) {
  return name.split(".").pop().toLowerCase();
}

function formatSize(bytes) {
  if (!bytes) {
    return "";
  }

  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  }

  return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
}

function getImages() {
  return entries.filter((entry) => entry.isImage);
}

function downloadEntry(entry) {
  if (!entry || !entry.url) {
    return;
  }

  const link = document.createElement("a");
  link.href = entry.url;
  link.download = entry.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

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

function renderViewer() {
  const images = getImages();
  const entry = images[viewerIndex];

  if (!entry) {
    closeViewer();
    return;
  }

  const sizeText = formatSize(entry.size);
  const parts = [entry.name, `${viewerIndex + 1} из ${images.length}`];

  if (sizeText) {
    parts.push(sizeText);
  }

  viewerImage.src = entry.url;
  viewerImage.alt = entry.name;
  viewerInfo.textContent = parts.join(" · ");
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

function openDeleteModal(entry) {
  pendingDeleteEntry = entry;
  deleteText.textContent = `Файл ${entry.name} будет удалён без возможности восстановления.`;
  deleteOverlay.classList.add("is-open");
}

function closeDeleteModal() {
  deleteOverlay.classList.remove("is-open");
  pendingDeleteEntry = null;
}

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

function handleDeleteConfirm() {
  if (!pendingDeleteEntry) {
    return;
  }

  const entryToDelete = pendingDeleteEntry;
  closeDeleteModal();
  removeEntry(entryToDelete);
}

function createTile(entry) {
  const tile = document.createElement("div");
  tile.className = entry.isImage
    ? "ticket-file"
    : "ticket-file ticket-file--text";

  const openButton = document.createElement("button");
  openButton.type = "button";
  openButton.className = "ticket-file__open";
  openButton.title = entry.name;

  if (entry.isImage) {
    const preview = document.createElement("img");
    preview.className = "ticket-file__preview";
    preview.src = entry.url;
    preview.alt = "";
    openButton.appendChild(preview);
  } else {
    const icon = document.createElement("span");
    icon.className = "ticket-file__icon";
    icon.setAttribute("aria-hidden", "true");

    const type = document.createElement("span");
    type.className = "ticket-file__type";
    type.textContent = getExtension(entry.name).toUpperCase();

    openButton.append(icon, type);
  }

  openButton.addEventListener("click", () => {
    if (entry.isImage) {
      openViewer(entry);
    } else {
      downloadEntry(entry);
    }
  });

  const removeIcon = document.createElement("img");
  removeIcon.src = "../assets/icons/close.svg";
  removeIcon.alt = "";

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "ticket-file__remove";
  removeButton.setAttribute("aria-label", "Удалить файл");
  removeButton.appendChild(removeIcon);
  removeButton.addEventListener("click", () => openDeleteModal(entry));

  const fileName = document.createElement("span");
  fileName.className = "ticket-file__name";
  fileName.textContent = entry.name;
  fileName.title = entry.name;

  tile.append(openButton, removeButton, fileName);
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
    const extension = getExtension(file.name);

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      rejected.push(`${file.name} (формат)`);
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      rejected.push(`${file.name} (больше 10 МБ)`);
      return;
    }

    if (entries.length >= MAX_FILES) {
      rejected.push(`${file.name} (максимум ${MAX_FILES} файлов)`);
      return;
    }

    entries.push({
      name: file.name,
      size: file.size,
      url: URL.createObjectURL(file),
      isImage: IMAGE_EXTENSIONS.includes(extension),
      isObjectUrl: true,
      file,
    });
  });

  rejectedMessage = rejected.length
    ? `Не добавлено: ${rejected.join(", ")}`
    : "";
  renderFiles();
  updateFilesState();
}

function openReturnModal() {
  setFieldError(returnReasonField, returnReasonError, false);
  returnOverlay.classList.add("is-open");
  returnReasonInput.focus();
}

function closeReturnModal() {
  returnOverlay.classList.remove("is-open");
  setFieldError(returnReasonField, returnReasonError, false);
}

function handleReturnSubmit() {
  if (returnReasonInput.value.trim() === "") {
    setFieldError(returnReasonField, returnReasonError, true);
    returnReasonInput.focus();
    return;
  }

  closeReturnModal();
}

function handleSaveClick() {
  if (!isFormValid()) {
    showValidationErrors();
    return;
  }
}

initNavigation();
loadDevelopers();
renderFiles();
updateFilesState();
ticketForm.addEventListener("submit", (event) => event.preventDefault());
saveButton.addEventListener("click", handleSaveClick);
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

if (returnButton) {
  returnButton.addEventListener("click", openReturnModal);
}

returnCloseButtons.forEach((button) => {
  button.addEventListener("click", closeReturnModal);
});

returnOverlay.addEventListener("click", (event) => {
  if (event.target === returnOverlay) {
    closeReturnModal();
  }
});

returnReasonInput.addEventListener("input", () => {
  if (returnReasonInput.value.trim() !== "") {
    setFieldError(returnReasonField, returnReasonError, false);
  }
});

returnSubmitButton.addEventListener("click", handleReturnSubmit);

deleteCloseButtons.forEach((button) => {
  button.addEventListener("click", closeDeleteModal);
});

deleteOverlay.addEventListener("click", (event) => {
  if (event.target === deleteOverlay) {
    closeDeleteModal();
  }
});

deleteConfirmButton.addEventListener("click", handleDeleteConfirm);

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
