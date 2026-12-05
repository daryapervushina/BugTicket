(function () {
  const TOKEN_KEY = "bugtracker_token";
  const ROLE_KEY = "bugtracker_role";

  const token = localStorage.getItem(TOKEN_KEY);

  const idValue = new URLSearchParams(
    window.location.search,
  ).get("id");

  const ticketId = /^\d+$/.test(idValue || "")
    ? Number(idValue)
    : null;

  const $ = (id) => document.getElementById(id);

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

  let ticket = null;
  let currentUserId = null;
  let developersLoaded = false;
  let busy = false;

  let originalDeadlineValue = "";
  let objectUrls = [];
  let viewerFile = null;
  let attachmentVersion = 0;

  function showMessage(message) {
    $("ticket-message").textContent = message;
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

  function initializeIdentity() {
    const payload = token ? readJwtPayload(token) : null;
    const userId = Number(payload?.sub);

    if (
      payload?.role !== "Tester" ||
      !Number.isSafeInteger(userId) ||
      userId <= 0
    ) {
      return false;
    }

    currentUserId = userId;
    return true;
  }

  async function readError(response) {
    if (response.status === 401) {
      return "Сессия истекла. Войдите повторно.";
    }

    try {
      const data = await response.json();

      if (data.errors && typeof data.errors === "object") {
        const firstError = Object.values(data.errors)
          .flat()
          .find((value) => typeof value === "string");

        if (firstError) {
          return firstError;
        }
      }

      if (typeof data.detail === "string" && data.detail) {
        return data.detail;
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
      return "Данные изменились. Обновите страницу и попробуйте снова.";
    }

    return "Не удалось выполнить запрос.";
  }

  async function apiRequest(path, options = {}) {
    const headers = new Headers(options.headers || {});

    headers.set("Authorization", `Bearer ${token}`);

    if (options.body && !(options.body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }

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

  function toLocalInputValue(value) {
    if (!value) {
      return "";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "";
    }

    const pad = (number) => String(number).padStart(2, "0");

    return (
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
      `T${pad(date.getHours())}:${pad(date.getMinutes())}`
    );
  }

  function setChip(element, text, className) {
    element.className = `chip ${className}`;
    element.textContent = text;
  }

  function canEdit() {
    return Boolean(
      ticket &&
      ticket.bugStatus === "InProgress" &&
      ticket.reviewStatus !== "Fixed" &&
      !ticket.closedAt,
    );
  }

  function hasChanges() {
    if (!ticket || !developersLoaded) {
      return false;
    }

    const currentAssignee = $("assignee").value
      ? Number($("assignee").value)
      : null;

    return (
      $("description").value.trim() !==
        (ticket.description || "").trim() ||
      currentAssignee !== (ticket.assignee?.id ?? null) ||
      ($("priority").value || null) !== (ticket.priority || null) ||
      $("deadline").value !== originalDeadlineValue
    );
  }

  function updateControls() {
    const editable = canEdit() && !busy;

    $("description").disabled = !editable;
    $("priority").disabled = !editable;
    $("deadline").disabled = !editable;
    $("attachment-input").disabled = !editable;

    $("assignee").disabled = !editable || !developersLoaded;

    $("save-ticket").disabled =
      !editable ||
      !developersLoaded ||
      !hasChanges();

    document
      .querySelectorAll(".attachment-remove")
      .forEach((button) => {
        button.disabled = !editable;
      });
  }

  function updateDeadlineWarning() {
    const value = $("deadline").value;

    if (!value) {
      $("deadline-warning").hidden = true;
      return;
    }

    const date = new Date(value);

    $("deadline-warning").hidden =
      Number.isNaN(date.getTime()) ||
      date.getTime() >= Date.now();
  }

  function renderLinks(values) {
    const container = $("ticket-links");

    container.replaceChildren();

    if (!Array.isArray(values) || values.length === 0) {
      container.textContent = "—";
      return;
    }

    values.forEach((value) => {
      try {
        const url = new URL(value);

        if (
          url.protocol !== "http:" &&
          url.protocol !== "https:"
        ) {
          return;
        }

        const link = document.createElement("a");

        link.href = url.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = value;

        container.append(link);
      } catch {
      }
    });

    if (!container.children.length) {
      container.textContent = "—";
    }
  }

  function closeViewer() {
    $("file-viewer").hidden = true;
    $("viewer-image").removeAttribute("src");
    $("viewer-image").hidden = true;
    $("viewer-text").textContent = "";
    $("viewer-text").hidden = true;
    viewerFile = null;
  }

  function revokeObjectUrls() {
    objectUrls.forEach((url) => URL.revokeObjectURL(url));
    objectUrls = [];
  }

  async function downloadAttachment(attachment) {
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

  async function openViewer(attachment, blob, url) {
    viewerFile = {
      name: attachment.fileName || "attachment",
      url,
    };

    $("viewer-name").textContent = viewerFile.name;
    $("viewer-image").hidden = true;
    $("viewer-text").hidden = true;
    $("viewer-image").removeAttribute("src");
    $("viewer-text").textContent = "";

    const type = (
      attachment.contentType ||
      blob.type ||
      ""
    ).toLowerCase();

    if (type.startsWith("image/")) {
      $("viewer-image").src = url;
      $("viewer-image").alt = viewerFile.name;
      $("viewer-image").hidden = false;
    } else if (type.startsWith("text/")) {
      $("viewer-text").textContent = await blob.text();
      $("viewer-text").hidden = false;
    } else {
      $("viewer-text").textContent =
        "Предпросмотр этого типа файла недоступен. Вы можете скачать файл.";

      $("viewer-text").hidden = false;
    }

    $("file-viewer").hidden = false;
    $("viewer-close").focus();
  }

  function renderAttachments() {
    const container = $("attachment-list");

    const version = ++attachmentVersion;

    closeViewer();
    revokeObjectUrls();
    container.replaceChildren();

    const attachments = Array.isArray(ticket?.attachments)
      ? ticket.attachments
      : [];

    attachments.forEach(async (attachment) => {
      const card = document.createElement("div");
      card.className = "attachment-card";

      const openButton = document.createElement("button");
      openButton.type = "button";
      openButton.className = "attachment-open";
      openButton.disabled = true;
      openButton.textContent = "Загрузка…";

      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.className = "attachment-remove";
      removeButton.textContent = "×";
      removeButton.setAttribute(
        "aria-label",
        `Удалить ${attachment.fileName || "вложение"}`,
      );

      removeButton.disabled = busy || !canEdit();

      const name = document.createElement("span");
      name.className = "attachment-name";
      name.textContent = attachment.fileName || "Вложение";
      name.title = name.textContent;

      card.append(openButton, removeButton, name);
      container.append(card);

      removeButton.addEventListener("click", async () => {
        if (busy || !canEdit()) {
          return;
        }

        if (ticket.attachments.length <= 1) {
          showMessage("Нельзя удалить последнее вложение.");
          return;
        }

        busy = true;
        updateControls();
        showMessage("Удаление вложения…");

        try {
          await apiRequest(
            `/api/tickets/${ticketId}/attachments/${attachment.id}`,
            {
              method: "DELETE",
            },
          );

          ticket.attachments = ticket.attachments.filter(
            (item) => item.id !== attachment.id,
          );

          renderAttachments();
          showMessage("Вложение удалено.");
        } catch (error) {
          showMessage(error.message);
        } finally {
          busy = false;
          updateControls();
        }
      });

      try {
        const blob = await downloadAttachment(attachment);

        if (version !== attachmentVersion) {
          return;
        }

        const url = URL.createObjectURL(blob);
        objectUrls.push(url);

        const type = (
          attachment.contentType ||
          blob.type ||
          ""
        ).toLowerCase();

        openButton.replaceChildren();

        if (type.startsWith("image/")) {
          const image = document.createElement("img");
          image.src = url;
          image.alt = "";

          openButton.append(image);
        } else {
          openButton.textContent = type.startsWith("text/")
            ? "TXT"
            : "Файл";
        }

        openButton.disabled = false;

        openButton.addEventListener("click", async () => {
          try {
            await openViewer(attachment, blob, url);
          } catch {
            showMessage("Не удалось открыть вложение.");
          }
        });
      } catch {
        if (version === attachmentVersion) {
          openButton.textContent = "Ошибка";
        }
      }
    });
  }

  async function loadDevelopers(projectId, assignee) {
    const select = $("assignee");

    developersLoaded = false;
    select.replaceChildren();

    const emptyOption = document.createElement("option");
    emptyOption.value = "";
    emptyOption.textContent = "Не назначен";
    select.append(emptyOption);

    const users = await apiRequest(
      `/api/projects/${projectId}/developers`,
    );

    if (!Array.isArray(users)) {
      throw new Error("Не удалось загрузить разработчиков проекта.");
    }

    users.forEach((user) => {
      const option = document.createElement("option");

      option.value = String(user.id);
      option.textContent = [
        user.firstName,
        user.lastName,
      ]
        .filter(Boolean)
        .join(" ") || `Разработчик #${user.id}`;

      select.append(option);
    });

    if (
      assignee &&
      !users.some((user) => user.id === assignee.id)
    ) {
      const option = document.createElement("option");

      option.value = String(assignee.id);
      option.textContent = [
        assignee.firstName,
        assignee.lastName,
      ]
        .filter(Boolean)
        .join(" ") || `Разработчик #${assignee.id}`;

      select.append(option);
    }

    select.value = assignee ? String(assignee.id) : "";
    developersLoaded = true;
  }

  function renderTicket(data, history) {
    ticket = data;

    const creation = history.find(
      (item) =>
        item.type === "Created" &&
        item.actorId === ticket.authorId,
    );

    const authorName = creation
      ? [creation.actorFirstName, creation.actorLastName]
          .filter(Boolean)
          .join(" ")
      : "";

    $("ticket-title").textContent =
      `#${ticket.id} ${ticket.title}`;

    $("ticket-name").textContent = ticket.title || "—";
    $("breadcrumb-ticket").textContent = `Тикет #${ticket.id}`;

    $("ticket-meta").textContent = [
      `Создан ${formatDate(ticket.createdAt)}`,
      ticket.authorId === currentUserId
        ? "вами"
        : authorName,
    ]
      .filter(Boolean)
      .join(" · ");

    document.title = `Тикет #${ticket.id} — BugTracker`;

    setChip(
      $("header-bug"),
      bugLabels[ticket.bugStatus] || "—",
      chipClasses[ticket.bugStatus] || "chip--neutral",
    );

    setChip(
      $("bug-status"),
      bugLabels[ticket.bugStatus] || "—",
      chipClasses[ticket.bugStatus] || "chip--neutral",
    );

    setChip(
      $("header-review"),
      bugLabels[ticket.reviewStatus] || "—",
      ticket.reviewStatus === "Fixed"
        ? "chip--success-outline"
        : "chip--outline",
    );

    setChip(
      $("review-status"),
      bugLabels[ticket.reviewStatus] || "—",
      ticket.reviewStatus === "Fixed"
        ? "chip--success-outline"
        : "chip--outline",
    );

    setChip(
      $("header-priority"),
      priorityLabels[ticket.priority] || "—",
      chipClasses[ticket.priority] || "chip--neutral",
    );

    $("description").value = ticket.description || "";
    $("steps").textContent = ticket.steps || "—";
    $("priority").value = ticket.priority || "";

    originalDeadlineValue = toLocalInputValue(ticket.deadline);
    $("deadline").value = originalDeadlineValue;

    $("release").textContent = ticket.release || "—";

    $("ticket-created").textContent =
      `Тикет создан ${formatDate(ticket.createdAt)}`;

    $("work-banner").hidden = ticket.bugStatus !== "InProgress";

    const assigneeName = ticket.assignee
      ? [
          ticket.assignee.firstName,
          ticket.assignee.lastName,
        ]
          .filter(Boolean)
          .join(" ")
      : "";

    $("work-banner-title").textContent = assigneeName
      ? `Баг в разработке у ${assigneeName}`
      : "Баг в разработке";

    const projectUrl =
      `tester_project_view.html?id=${encodeURIComponent(ticket.projectId)}`;

    $("breadcrumb-project").href = projectUrl;
    $("back-to-project").href = projectUrl;

    renderLinks(ticket.links);
    renderAttachments();
    updateDeadlineWarning();
  }

  async function loadTicket() {
    busy = true;
    updateControls();
    showMessage("Загрузка тикета…");

    try {
      const data = await apiRequest(`/api/tickets/${ticketId}`);

      let history = [];

      try {
        const result = await apiRequest(
          `/api/tickets/${ticketId}/history`,
        );

        history = Array.isArray(result) ? result : [];
      } catch {
        history = [];
      }

      renderTicket(data, history);

      try {
        await loadDevelopers(data.projectId, data.assignee);

        if (!canEdit()) {
          showMessage(
            "Состояние тикета изменилось. Этот экран доступен только для просмотра.",
          );
        } else {
          showMessage("");
        }
      } catch (error) {
        developersLoaded = false;

        showMessage(
          "Не удалось загрузить разработчиков. Сохранение полей отключено; обновите страницу.",
        );
      }

      apiRequest(`/api/projects/${data.projectId}`)
        .then((project) => {
          $("breadcrumb-project").textContent =
            project.name || "Проект";
        })
        .catch(() => {
          $("breadcrumb-project").textContent = "Проект";
        });
    } catch (error) {
      $("ticket-title").textContent = "Не удалось загрузить тикет";
      showMessage(error.message);
    } finally {
      busy = false;
      updateControls();
    }
  }

  $("ticket-form").addEventListener("submit", async (event) => {
    event.preventDefault();

    if (busy || !canEdit() || !developersLoaded || !hasChanges()) {
      return;
    }

    const deadlineValue = $("deadline").value;

    let deadline = null;

    if (deadlineValue === originalDeadlineValue) {
      deadline = ticket.deadline;
    } else if (deadlineValue) {
      const date = new Date(deadlineValue);

      if (
        Number.isNaN(date.getTime()) ||
        date.getTime() <= Date.now()
      ) {
        showMessage("Новый дедлайн должен быть в будущем.");
        return;
      }

      deadline = date.toISOString();
    }

    const assigneeId = $("assignee").value
      ? Number($("assignee").value)
      : null;

    busy = true;
    updateControls();
    showMessage("Сохранение тикета…");

    try {
      await apiRequest(`/api/tickets/${ticketId}`, {
        method: "PUT",
        body: JSON.stringify({
          description: $("description").value.trim(),
          priority: $("priority").value || null,
          deadline,
          assigneeId,
        }),
      });

      await loadTicket();

      if (ticket && canEdit()) {
        showMessage("Тикет сохранён.");
      }
    } catch (error) {
      showMessage(error.message);
    } finally {
      busy = false;
      updateControls();
    }
  });

  $("attachment-input").addEventListener("change", async (event) => {
    const files = Array.from(event.target.files || []);

    event.target.value = "";

    if (!files.length || busy || !canEdit()) {
      return;
    }

    const formData = new FormData();

    files.forEach((file) => {
      formData.append("files", file);
    });

    busy = true;
    updateControls();
    showMessage("Загрузка вложений…");

    try {
      const added = await apiRequest(
        `/api/tickets/${ticketId}/attachments`,
        {
          method: "POST",
          body: formData,
        },
      );

      if (!Array.isArray(added)) {
        throw new Error(
          "Сервер вернул некорректный ответ. Обновите страницу.",
        );
      }

      ticket.attachments = [
        ...(ticket.attachments || []),
        ...added,
      ];

      renderAttachments();
      showMessage("Вложения добавлены.");
    } catch (error) {
      showMessage(error.message);
    } finally {
      busy = false;
      updateControls();
    }
  });

  ["description", "assignee", "priority", "deadline"].forEach((id) => {
    $(id).addEventListener("input", updateControls);
    $(id).addEventListener("change", updateControls);
  });

  $("deadline").addEventListener("input", updateDeadlineWarning);

  $("viewer-close").addEventListener("click", closeViewer);

  $("viewer-download").addEventListener("click", () => {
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
    if (event.key === "Escape" && !$("file-viewer").hidden) {
      closeViewer();
    }
  });

  window.addEventListener("pagehide", revokeObjectUrls);

  $("logout-button").addEventListener("click", () => {
    [
      TOKEN_KEY,
      ROLE_KEY,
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
    $("ticket-title").textContent = "Нет доступа к странице";
    showMessage("Войдите с ролью тестировщика.");
  } else if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
    $("ticket-title").textContent = "Тикет не выбран";
    showMessage("Откройте тикет из проекта.");
  } else {
    loadTicket();
  }
})();