const API_BASE_URL = "";

const TOKEN_KEY = "bugtracker_token";
const ROLE_KEY = "bugtracker_role";

const projectForm = document.getElementById("project-form");
const projectNameInput = document.getElementById("project-name");

const repositoryField = document.getElementById("repository-field");
const repositoryInput = document.getElementById("repository");
const repositoryError = document.getElementById("repository-error");

const selectedDevelopers = document.getElementById("selected-developers");

const saveButton = document.getElementById("save-project");
const publishButton = document.getElementById("publish-project");

const projectMessage = document.getElementById("project-message");
const profileName = document.getElementById("profile-name");
const logoutButton = document.getElementById("logout-button");

let token = localStorage.getItem(TOKEN_KEY);
let currentUserId = null;

let isBusy = false;
let repositoryTouched = false;


let pendingStorageKey = null;
let pending = null;

const developerSearch = document.getElementById("developer-search");
const developerOptions = document.getElementById("developer-options");

let selectedDeveloperMap = new Map();
let developerSearchVersion = 0;
let developerSearchTimer;

function developerName(user) {
  return [user.firstName, user.lastName].filter(Boolean).join(" ") || `Разработчик #${user.id}`;
}

//закрывает результаты поиска и делает предыдущие запросы неактуальными
function closeDeveloperOptions() {
  developerSearchVersion++;
  clearTimeout(developerSearchTimer);
  developerOptions.replaceChildren();
}

//загружает разработчиков по тексту из поля поиска
async function searchDevelopers() {
  if (!canChooseDevelopers()) 
    return;
  const version = ++developerSearchVersion;
  const query = new URLSearchParams({ q: developerSearch.value.trim() });

  try {
    const users = await apiRequest(`/api/users?${query}`);
    if (version !== developerSearchVersion || !canChooseDevelopers() || document.activeElement !== developerSearch) 
      return;
    if (!Array.isArray(users)) 
      throw new Error("Некорректный ответ поиска разработчиков.");

    developerOptions.replaceChildren();

    if (!users.length) {
      const item = document.createElement("div");
      item.className = "developer-option";
      item.textContent = "Разработчики не найдены";
      developerOptions.append(item);
    }

    for (const user of users) {
      const id = Number(user.id);
      if (!Number.isSafeInteger(id) || id <= 0) 
        continue;

      const label = document.createElement("label");
      label.className = "developer-option";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selectedDeveloperMap.has(id);
      checkbox.disabled = id === getAuthorId();

      checkbox.addEventListener("change", () => {
        if (!canChooseDevelopers()) 
          return;
        if (checkbox.checked) 
          selectedDeveloperMap.set(id, user);
        else if (id !== getAuthorId()) 
          selectedDeveloperMap.delete(id);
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

function getAuthorId() { 
  return currentUserId; 
}
function canChooseDevelopers() { 
  return Boolean(token) && !isBusy && !pending && Number.isSafeInteger(currentUserId); 
}
function onDevelopersChanged() 
{}

//перерисовывает список выбранных разработчиков
function renderSelectedDevelopers() {
  selectedDevelopers.replaceChildren();
  for (const [id, user] of selectedDeveloperMap) {
    const item = document.createElement("div");
    item.className = "selected-developer";
    const avatar = document.createElement("div");
    avatar.className = "selected-developer__avatar";
    avatar.textContent = [user.firstName, user.lastName].filter(Boolean).map(x => x.charAt(0).toUpperCase()).join("") || "?";
    const info = document.createElement("div");
    info.className = "selected-developer__info";
    const name = document.createElement("strong");
    name.textContent = developerName(user);
    const role = document.createElement("span");
    role.textContent = id === currentUserId ? "вы, автор проекта" : user.email || "";
    info.append(name, role);
    item.append(avatar, info);
    if (id !== currentUserId && canChooseDevelopers()) {
      const button = document.createElement("button");
      button.type = "button"; button.className = "remove-developer"; button.textContent = "×";
      button.setAttribute("aria-label", `Удалить ${developerName(user)}`);
      button.addEventListener("click", () => { if (!canChooseDevelopers()) 
        return; selectedDeveloperMap.delete(id); closeDeveloperOptions(); renderSelectedDevelopers(); });
      item.append(button);
    }
    selectedDevelopers.append(item);
  }
}
//заполняет список выбранных разработчиков и загружает их имена
async function renderAuthor() {
  const ids = pending?.body?.developerIds || [];
  selectedDeveloperMap = new Map([currentUserId, ...ids].map(id => [id, {id}]));
  renderSelectedDevelopers();
  try {
    const [me, users] = await Promise.all([apiRequest("/api/users/me"), apiRequest("/api/users")]);
    if (Array.isArray(users)) for (const user of users) if (selectedDeveloperMap.has(user.id)) 
      selectedDeveloperMap.set(user.id, user);
    selectedDeveloperMap.set(currentUserId, me);
    renderSelectedDevelopers();
  } catch (error) { showMessage(error.message || "Не удалось загрузить имена разработчиков."); }
}

//читает данные из JWT-токена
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

//получает ID из токена и проверяет, что текущая роль — разработчик
function initializeIdentity() {
  if (!token) {
    return false;
  }

  const payload = readJwtPayload(token);
  const userId = Number(payload?.sub);

  if (
    !Number.isSafeInteger(userId) ||
    userId <= 0 ||
    payload?.role !== "Developer"
  ) {
    return false;
  }

  currentUserId = userId;
  pendingStorageKey = `bugtracker_pending_project_${userId}`;

  return true;
}

function showMessage(text) {
  projectMessage.textContent = text;
}

//проверка ссылки на репо
function isValidRepository(value) {
  try {
    const url = new URL(value.trim());

    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      (url.hostname === "github.com" || url.hostname === "gitlab.com")
    );
  } catch {
    return false;
  }
}

function isFormValid() {
  const name = projectNameInput.value.trim();

  return (
    name.length > 0 &&
    name.length <= 100 &&
    isValidRepository(repositoryInput.value)
  );
}

//обновляет ошибки, доступность полей и тексты кнопок формы
function updateFormState() {
  const repositoryHasError =
    repositoryTouched &&
    !isValidRepository(repositoryInput.value);

  repositoryField.classList.toggle(
    "input-field--error",
    repositoryHasError,
  );

  repositoryError.hidden = !repositoryHasError;

  const locked = Boolean(pending);

  projectNameInput.disabled = isBusy || locked;
  repositoryInput.disabled = isBusy || locked;
  developerSearch.disabled = isBusy || locked || !token;
  if (developerSearch.disabled) closeDeveloperOptions();
  renderSelectedDevelopers();

  const canSubmit =
    !isBusy &&
    Boolean(token) &&
    (locked || isFormValid());

  saveButton.disabled = !canSubmit;
  publishButton.disabled = !canSubmit;

  if (pending?.projectId) {
    saveButton.textContent = "Открыть черновик";
    publishButton.textContent = "Повторить публикацию";
  } else if (pending) {
    saveButton.textContent = "Повторить сохранение";
    publishButton.textContent = "Повторить и опубликовать";
  } else {
    saveButton.textContent = "Сохранить проект";
    publishButton.textContent = "Опубликовать проект";
  }
}

//сохраняет данные незавершённого запроса в хранилище текущей вкладки
function savePending() {
  sessionStorage.setItem(
    pendingStorageKey,
    JSON.stringify(pending),
  );
}

function clearPending() {
  sessionStorage.removeItem(pendingStorageKey);
  pending = null;
}

//восстанавливает незавершенный запрос
function restorePending() {
  try {
    const saved = sessionStorage.getItem(pendingStorageKey);

    if (!saved) {
      return;
    }

    const data = JSON.parse(saved);

    if (
      typeof data.key !== "string" ||
      typeof data.body?.name !== "string" ||
      typeof data.body?.repositoryUrl !== "string"
    ) {
      return;
    }

    pending = data;

    projectNameInput.value = pending.body.name;
    repositoryInput.value = pending.body.repositoryUrl;

    showMessage(
      "Найден незавершённый запрос. Повторите сохранение или публикацию.",
    );
  } catch {
    showMessage(
      "Не удалось восстановить незавершённый запрос.",
    );
  }
}

async function readError(response) {
  if (response.status === 401) {
    return "Сессия истекла или недействительна. Войдите повторно.";
  }

  if (response.status === 403) {
    return "У вас нет доступа к этому действию.";
  }

  try {
    const data = await response.json();

    if (data.errors && typeof data.errors === "object") {
      const messages = Object.values(data.errors).flat();
      const first = messages.find(
        (message) => typeof message === "string",
      );

      if (first) {
        return first;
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
    token = null;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROLE_KEY);

    showMessage(
      "Сессия истекла. Войдите снова; затем вернитесь к созданию проекта в этой вкладке.",
    );

    return;
  }

  showMessage(
    error.message || "Не удалось выполнить запрос.",
  );
}

//создает проект
async function createProject() {
  if (!pending) {
    pending = {
      key: crypto.randomUUID(),
      body: {
        name: projectNameInput.value.trim(),
        repositoryUrl: repositoryInput.value.trim(),

        developerIds: Array.from(selectedDeveloperMap.keys()),
      },
      projectId: null,
    };

    savePending();
  }

  //повторный запрос на создание
  if (pending.projectId) {
    return pending.projectId;
  }

  const result = await apiRequest("/api/projects", {
    method: "POST",
    headers: {
      "Idempotency-Key": pending.key,
    },
    body: JSON.stringify(pending.body),
  });

  if (!Number.isSafeInteger(result.id) || result.id <= 0) {
    throw new Error(
      "Сервер вернул ответ без корректного ID проекта. Повторите запрос.",
    );
  }

  pending.projectId = result.id;
  savePending();

  return result.id;
}

//публикует проект
async function publishProject(projectId) {
  try {
    await apiRequest(`/api/projects/${projectId}/publish`, {
      method: "POST",
    });
  } catch (error) {

    if (error.status === 409) {
      const project = await apiRequest(
        `/api/projects/${projectId}`,
      );

      if (project.publishedAt) {
        return;
      }
    }

    throw error;
  }
}

//управляет полным процессом: проверкой, созданием и при необходимости публикацией 
async function submitProject(shouldPublish) {
  if (isBusy || !token) {
    return;
  }

  repositoryTouched = true;

  if (!pending && !isFormValid()) {
    updateFormState();

    showMessage(
      "Введите название и корректную ссылку на GitHub или GitLab.",
    );

    return;
  }

  isBusy = true;
  updateFormState();

  showMessage("Создание проекта…");

  try {
    const projectId = await createProject();

    if (shouldPublish) {
      showMessage("Публикация проекта…");
      await publishProject(projectId);
    }

    clearPending();

    //после успеха открывается страница проекта
    window.location.href =
      `project_view.html?id=${encodeURIComponent(projectId)}`;
  } catch (error) {
    handleError(error);

    if (pending && token) {
      projectMessage.textContent +=
        " Повторите действие: повторный запрос использует тот же ключ.";
    }
  } finally {
    isBusy = false;
    updateFormState();
  }
}

projectNameInput.addEventListener("input", updateFormState);

repositoryInput.addEventListener("input", () => {
  repositoryTouched = true;
  updateFormState();
});

//покидает 
repositoryInput.addEventListener("blur", () => {
  repositoryTouched = true;
  updateFormState();
});

projectForm.addEventListener("submit", (event) => {
  event.preventDefault();
  submitProject(false);
});

publishButton.addEventListener("click", () => {
  submitProject(true);
});

logoutButton.addEventListener("click", () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(ROLE_KEY);

  window.location.href = "login.html";
});

if (!token) {
  window.location.href = "login.html";
} else if (!initializeIdentity()) {
  showMessage(
    "Создавать проекты может только разработчик. Войдите с ролью разработчика.",
  );

  saveButton.disabled = true;
  publishButton.disabled = true;
} else {
  restorePending();
  renderAuthor();
  updateFormState();
}