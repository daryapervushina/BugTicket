(function () {
  const tokenKey = "bugtracker_token";
  const roleKey = "bugtracker_role";

  const token = localStorage.getItem(tokenKey);

  const idValue = new URLSearchParams(
    window.location.search,
  ).get("id");

  const ticketId = /^\d+$/.test(idValue || "")
    ? Number(idValue)
    : null;

  const elements = {
    title: document.getElementById("ticket-title"),
    meta: document.getElementById("ticket-meta"),
    message: document.getElementById("ticket-message"),

    breadcrumbTicket: document.getElementById("breadcrumb-ticket"),
    breadcrumbProject: document.getElementById("breadcrumb-project"),
    breadcrumbProjects: document.getElementById("breadcrumb-projects"),
    backToProject: document.getElementById("back-to-project"),

    brandLink: document.getElementById("brand-link"),
    projectsLink: document.getElementById("projects-link"),
    projectsLabel: document.getElementById("projects-label"),
    changeRoleLink: document.getElementById("change-role-link"),

    headerBug: document.getElementById("header-bug"),
    headerReview: document.getElementById("header-review"),
    headerPriority: document.getElementById("header-priority"),

    banner: document.getElementById("closed-banner"),
    closedTitle: document.getElementById("closed-title"),
    closedDescription: document.getElementById("closed-description"),

    description: document.getElementById("ticket-description"),
    steps: document.getElementById("ticket-steps"),
    attachments: document.getElementById("attachments"),

    bug: document.getElementById("parameter-bug"),
    review: document.getElementById("parameter-review"),
    assignee: document.getElementById("parameter-assignee"),
    priority: document.getElementById("parameter-priority"),
    deadline: document.getElementById("parameter-deadline"),
    release: document.getElementById("parameter-release"),
    links: document.getElementById("parameter-links"),
    created: document.getElementById("ticket-created"),

    viewer: document.getElementById("attachment-viewer"),
    viewerInfo: document.getElementById("viewer-info"),
    viewerImage: document.getElementById("viewer-image"),
    viewerText: document.getElementById("viewer-text"),
    viewerDownload: document.getElementById("viewer-download"),
    viewerClose: document.getElementById("viewer-close"),

    logout: document.getElementById("logout-button"),
  };

  const bugLabels = {
    NotFixed: "Не исправлен",
    InProgress: "В разработке",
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

  let currentRole = null;
  let currentUserId = null;
  let objectUrls = [];
  let viewerFile = null;

  function showMessage(text) {
    elements.message.textContent = text;
  }

  //декодирует содержимое JWT-токена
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

  function initializeIdentity() {
    const payload = token ? readJwtPayload(token) : null;
    const userId = Number(payload?.sub);

    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      !["Developer", "Tester"].includes(payload?.role)
    ) {
      return false;
    }

    currentUserId = userId;
    currentRole = payload.role;

    return true;
  }

  //текст ошибки в зависимости от ответа сервера
  async function readError(response) {
    if (response.status === 401) {
      return "Сессия истекла. Войдите повторно.";
    }

    try {
      const data = await response.json();

      if (typeof data.detail === "string" && data.detail) {
        return data.detail;
      }
    } catch {
    }

    if (response.status === 403) {
      return "У вас нет доступа к этому тикету.";
    }

    if (response.status === 404) {
      return "Тикет или файл не найден.";
    }

    return "Не удалось выполнить запрос.";
  }

  async function apiRequest(path) {
    const response = await fetch(path, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const error = new Error(await readError(response));
      error.status = response.status;
      throw error;
    }

    return response.json();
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
    })
      .format(date)
      .replace(",", "");
  }

  //устанавливает текст и цветовой класс плашки
  function setChip(element, text, className) {
    element.className = `chip ${className}`;
    element.textContent = text;
  }

  //настраивает ссылки на список проектов и проект в зависимости от роли
  function configureNavigation(projectId) {
    const listPage =
      currentRole === "Tester"
        ? "tester_projects.html"
        : "dev_projects.html";

    const projectPage =
      currentRole === "Tester"
        ? "tester_project_view.html"
        : "project_view.html";

    const projectUrl =
      `${projectPage}?id=${encodeURIComponent(projectId)}`;

    elements.brandLink.href = listPage;
    elements.projectsLink.href = listPage;
    elements.breadcrumbProjects.href = listPage;
    elements.changeRoleLink.href = listPage;

    elements.projectsLabel.textContent =
      currentRole === "Tester"
        ? "Список проектов"
        : "Мои проекты";

    elements.backToProject.href = projectUrl;
    elements.breadcrumbProject.href = projectUrl;
  }

  //имя и фамилия автора события в истории
  function getActorName(item) {
    if (!item) {
      return "";
    }

    return [
      item.actorFirstName,
      item.actorLastName,
    ]
      .filter(Boolean)
      .join(" ");
  }

  function formatCommitLink(value) {
  try {
    const url = new URL(value);
    const parts = url.pathname.split("/").filter(Boolean);

    const commitIndex = parts.indexOf("commit");

    const requestIndex = parts.findIndex(
      (part) => part === "pull" || part === "merge_requests",
    );

    const actionIndex =
      commitIndex !== -1
        ? commitIndex
        : requestIndex;

    const repositoryParts = actionIndex !== -1
      ? parts.slice(0, actionIndex).filter((part) => part !== "-")
      : parts.slice(0, 2);

    const repository = repositoryParts.join("/");

    if (commitIndex !== -1 && parts[commitIndex + 1]) {
      const hash = parts[commitIndex + 1].slice(0, 7);

      return `Commit ${hash} · ${repository}`;
    }

    if (requestIndex !== -1 && parts[requestIndex + 1]) {
      const number = parts[requestIndex + 1];

      return `Merge Request #${number} · ${repository}`;
    }

    return `${url.host}${url.pathname}`;
  } catch {
    return value;
  }
}

//создает ссылки на коммиты и merge request
  function renderLinks(links) {
  elements.links.replaceChildren();

  if (!Array.isArray(links) || links.length === 0) {
    elements.links.textContent = "—";
    return;
  }

  links.forEach((value) => {
    try {
      const url = new URL(value);

      if (
        url.protocol !== "http:" &&
        url.protocol !== "https:"
      ) {
        return;
      }

      const link = document.createElement("a");

      link.className = "closed-ticket-link";
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.title = value;

      const icon = document.createElement("img");

      icon.className = "closed-ticket-link__icon";
      icon.src = "../assets/icons/blueArrow.svg";
      icon.alt = "";

      const text = document.createElement("span");

      text.className = "closed-ticket-link__text";
      text.textContent = formatCommitLink(value);

      link.append(icon, text);
      elements.links.append(link);
    } catch {
    }
  });

  if (!elements.links.children.length) {
    elements.links.textContent = "—";
  }
}
  //закрытие просмотра вложения
  function closeViewer() {
    elements.viewer.hidden = true;
    elements.viewerImage.removeAttribute("src");
    elements.viewerImage.alt = "";
    elements.viewerImage.hidden = true;
    elements.viewerText.textContent = "";
    elements.viewerText.hidden = true;

    viewerFile = null;
  }

  function revokeObjectUrls() {
    objectUrls.forEach((url) => URL.revokeObjectURL(url));
    objectUrls = [];
  }

  //загрузка вложений
  async function fetchAttachment(attachment) {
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

  //просмотр изображения/тхт
  async function openViewer(attachment, blob, url) {
    viewerFile = {
      name: attachment.fileName || "attachment",
      url,
    };

    elements.viewerInfo.textContent = viewerFile.name;

    elements.viewerImage.hidden = true;
    elements.viewerText.hidden = true;
    elements.viewerImage.removeAttribute("src");
    elements.viewerText.textContent = "";

    const contentType = (
      attachment.contentType ||
      blob.type ||
      ""
    ).toLowerCase();

    if (contentType.startsWith("image/")) {
      elements.viewerImage.src = url;
      elements.viewerImage.alt = viewerFile.name;
      elements.viewerImage.hidden = false;
    } else if (contentType.startsWith("text/")) {
      elements.viewerText.textContent = await blob.text();
      elements.viewerText.hidden = false;
    } else {
      elements.viewerText.textContent =
        "Предпросмотр этого типа файла недоступен. Вы можете скачать файл.";

      elements.viewerText.hidden = false;
    }

    elements.viewer.hidden = false;
    elements.viewerClose.focus();
  }

  //плитки вложений
  function renderAttachments(attachments) {
    elements.attachments.replaceChildren();

    closeViewer();
    revokeObjectUrls();

    if (!Array.isArray(attachments) || attachments.length === 0) {
      elements.attachments.textContent = "Вложений нет";
      return;
    }

    //создание плиток для каждого вложения
    attachments.forEach(async (attachment) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "attachment-tile";
      button.disabled = true;

      const preview = document.createElement("span");
      preview.className = "attachment-tile__preview";
      preview.textContent = "Загрузка…";

      const name = document.createElement("span");
      name.className = "attachment-tile__name";
      name.textContent = attachment.fileName || "Вложение";
      name.title = attachment.fileName || "Вложение";

      button.append(preview, name);
      elements.attachments.append(button);

      try {
        //загрузка файла и создание URL для просмотра
        const blob = await fetchAttachment(attachment);
        const url = URL.createObjectURL(blob);

        objectUrls.push(url);

        const contentType = (
          attachment.contentType ||
          blob.type ||
          ""
        ).toLowerCase();

        preview.replaceChildren();

        if (contentType.startsWith("image/")) {
          const image = document.createElement("img");
          image.src = url;
          image.alt = "";
          preview.append(image);
        } else {
          preview.textContent = contentType.startsWith("text/")
            ? "TXT"
            : "Файл";
        }

        button.disabled = false;

        button.addEventListener("click", async () => {
          try {
            await openViewer(attachment, blob, url);
          } catch {
            showMessage("Не удалось открыть вложение.");
          }
        });
      } catch (error) {
        preview.textContent = "Ошибка";
        name.title = error.message;
      }
    });
  }

  //заполнение страницы данными тикета
  function renderTicket(ticket, history) {
    const creation = history.find(
      (item) =>
        item.type === "Created" &&
        item.actorId === ticket.authorId,
    );

    const confirmation = history.find(
      (item) => item.type === "Confirmed",
    );

    const authorName = getActorName(creation);
    const confirmerName = getActorName(confirmation);

    elements.title.textContent = `#${ticket.id} ${ticket.title}`;
    elements.breadcrumbTicket.textContent = `Тикет #${ticket.id}`;
    document.title = `Тикет #${ticket.id} — BugTracker`;

    elements.meta.textContent = [
      `Создан ${formatDate(ticket.createdAt)}`,
      authorName,
    ]
      .filter(Boolean)
      .join(" · ");

    setChip(
      elements.headerBug,
      bugLabels[ticket.bugStatus] || "—",
      chipClasses[ticket.bugStatus] || "chip--neutral",
    );

    setChip(
      elements.headerReview,
      bugLabels[ticket.reviewStatus] || "—",
      ticket.reviewStatus === "Fixed"
        ? "chip--success-outline"
        : "chip--outline",
    );

    setChip(
      elements.headerPriority,
      priorityLabels[ticket.priority] || "—",
      chipClasses[ticket.priority] || "chip--neutral",
    );

    setChip(
      elements.bug,
      bugLabels[ticket.bugStatus] || "—",
      chipClasses[ticket.bugStatus] || "chip--neutral",
    );

    setChip(
      elements.review,
      bugLabels[ticket.reviewStatus] || "—",
      ticket.reviewStatus === "Fixed"
        ? "chip--success-outline"
        : "chip--outline",
    );

    setChip(
      elements.priority,
      priorityLabels[ticket.priority] || "—",
      chipClasses[ticket.priority] || "chip--neutral",
    );

    elements.description.textContent = ticket.description || "—";
    elements.steps.textContent = ticket.steps || "—";

    if (ticket.assignee) {
      const assigneeName = [
        ticket.assignee.firstName,
        ticket.assignee.lastName,
      ]
        .filter(Boolean)
        .join(" ");

      elements.assignee.textContent =
        `${assigneeName || `Разработчик #${ticket.assignee.id}`}` +
        `${ticket.assignee.id === currentUserId ? " (вы)" : ""}`;
    } else {
      elements.assignee.textContent = "Не назначен";
    }

    elements.deadline.textContent = ticket.deadline
      ? formatDate(ticket.deadline)
      : "Не установлен";

    elements.release.textContent = ticket.release || "—";

    renderLinks(ticket.links);
    renderAttachments(ticket.attachments);

    elements.created.textContent =
      `Тикет создан ${formatDate(ticket.createdAt)} · ` +
      `Автор: ${authorName || `#${ticket.authorId}`}`;

    const isClosed =
      Boolean(ticket.closedAt) ||
      ticket.reviewStatus === "Fixed";

    elements.banner.hidden = !isClosed;

    if (isClosed) {
      elements.closedTitle.textContent = ticket.closedAt
        ? `Тикет закрыт · ${formatDate(ticket.closedAt)}`
        : "Тикет закрыт";

      elements.closedDescription.textContent = confirmerName
        ? `${confirmerName} подтвердил(а) исправление${
            ticket.release ? ` в релизе ${ticket.release}` : ""
          }.`
        : "Исправление подтверждено.";
    } else {
      showMessage(
        "Этот тикет ещё не закрыт. Откройте его из списка проекта.",
      );
    }

    configureNavigation(ticket.projectId);
  }

  //название для навигационной цепочки
  async function loadProjectName(projectId) {
    try {
      const project = await apiRequest(`/api/projects/${projectId}`);
      elements.breadcrumbProject.textContent = project.name || "Проект";
    } catch {
      elements.breadcrumbProject.textContent = "Проект";
    }
  }

  //загрузка тикета пооотом его истории
  async function loadTicket() {
    showMessage("Загрузка тикета…");

    try {
      const ticket = await apiRequest(`/api/tickets/${ticketId}`);

      let history = [];

      try {
        const result = await apiRequest(
          `/api/tickets/${ticketId}/history`,
        );

        history = Array.isArray(result) ? result : [];
      } catch {
        history = [];
      }

      showMessage("");
      renderTicket(ticket, history);
      loadProjectName(ticket.projectId);
    } catch (error) {
      elements.title.textContent = "Не удалось загрузить тикет";
      showMessage(error.message);
    }
  }

  elements.viewerClose.addEventListener("click", closeViewer);

  elements.viewerDownload.addEventListener("click", () => {
    if (!viewerFile) {
      return;
    }

    const link = document.createElement("a");

    link.href = viewerFile.url;
    link.download = viewerFile.name;

    document.body.append(link);
    link.click();
    link.remove();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !elements.viewer.hidden) {
      closeViewer();
    }
  });

  window.addEventListener("pagehide", revokeObjectUrls);

  elements.logout.addEventListener("click", () => {
    [
      tokenKey,
      roleKey,
      "bugtracker_email",
      "bugtracker_first_name",
      "bugtracker_last_name",
      "bugtracker_must_change_password",
    ].forEach((key) => localStorage.removeItem(key));

    window.location.href = "login.html";
  });

  if (!token) {
    window.location.href = "login.html";
  } else if (!initializeIdentity()) {
    elements.title.textContent = "Нет доступа к странице";
    showMessage("Войдите с ролью разработчика или тестировщика.");
  } else if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
    elements.title.textContent = "Тикет не выбран";
    showMessage("Откройте тикет из списка проекта.");
  } else {
    loadTicket();
  }
})();