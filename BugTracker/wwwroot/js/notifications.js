(function () {
  const button = document.querySelector(".notification-button");

  if (!button) {
    return;
  }

  const tokenKey = "bugtracker_token";
  const pageSize = 50;

  let page = 1;
  let hasMore = false;
  let items = [];
  let unreadCount = 0;
  let isLoading = false;
  let requestVersion = 0;

  button.hidden = false;
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "notifications-panel");

  let badge = button.querySelector(".notification-count");

  if (!badge) {
    badge = document.createElement("span");
    badge.className = "notification-count";
    button.append(badge);
  }

  badge.hidden = true;

  //создаёт общий контейнер и помещает в него кнопку уведомлений 
  const container = document.createElement("div");
  container.className = "notifications-container";

  button.parentNode.insertBefore(container, button);
  container.append(button);

  const panel = document.createElement("section");
  panel.className = "notifications-panel";
  panel.id = "notifications-panel";
  panel.setAttribute("aria-label", "Уведомления");
  panel.hidden = true;

  const header = document.createElement("div");
  header.className = "notifications-header";

  const heading = document.createElement("strong");
  heading.textContent = "Уведомления";

  const readAllButton = document.createElement("button");
  readAllButton.type = "button";
  readAllButton.className = "notifications-read-all";
  readAllButton.textContent = "Прочитать все";

  header.append(heading, readAllButton);

  //элемент для сообщений о загрузке, ошибках и пустом списке
  const message = document.createElement("p");
  message.className = "notifications-message";
  message.setAttribute("role", "status");
  message.hidden = true;

  const list = document.createElement("div");
  list.className = "notifications-list";

  const footer = document.createElement("div");
  footer.className = "notifications-footer";
  footer.hidden = true;

  const moreButton = document.createElement("button");
  moreButton.type = "button";
  moreButton.className = "notifications-more";
  moreButton.textContent = "Показать ещё";

  footer.append(moreButton);
  panel.append(header, message, list, footer);
  container.append(panel);

  function setMessage(text) {
    message.textContent = text;
    message.hidden = !text;
  }

  //обновляет счётчик непрочитанных уведомлений и доступность кнопки
  function updateBadge() {
    badge.hidden = unreadCount <= 0;
    badge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);

    button.setAttribute(
      "aria-label",
      unreadCount > 0
        ? `Уведомления: непрочитанных ${unreadCount}`
        : "Уведомления",
    );

    readAllButton.disabled = isLoading || unreadCount === 0;
  }

  function formatDate(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "";
    }

    return new Intl.DateTimeFormat("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .format(date)
      .replace(",", "");
  }

  //создание текста уведомления
  function notificationTitle(item) {
    const number = `#${item.ticketId}`;
    const title = item.ticketTitle ? ` «${item.ticketTitle}»` : "";

    switch (item.type) {
      case "TicketCreated":
        return `Новый тикет ${number}${title}`;

      case "TicketTaken":
        return `Тикет ${number} взят в работу`;

      case "TicketFixed":
        return `Тикет ${number} исправлен - требуется проверка`;

      case "TicketReturned":
        return `Тикет ${number} возвращён на доработку`;

      case "TicketConfirmed":
        return `Исправление тикета ${number} подтверждено`;

      default:
        return `Обновление тикета ${number}${title}`;
    }
  }

  //авторизованный запрос к апи
  async function request(path, options = {}) {
    const token = localStorage.getItem(tokenKey);

    if (!token) {
      throw new Error("Войдите в аккаунт, чтобы увидеть уведомления.");
    }

    const headers = new Headers(options.headers || {});
    headers.set("Authorization", `Bearer ${token}`);

    const response = await fetch(path, {
      ...options,
      headers,
    });

    if (!response.ok) {
      if (response.status === 401) {
        throw new Error("Сессия истекла. Войдите повторно.");
      }

      if (response.status === 403) {
        throw new Error("Нет доступа к уведомлениям.");
      }

      throw new Error("Не удалось загрузить уведомления.");
    }

    if (response.status === 204) {
      return null;
    }

    return response.json();
  }

  //перерисовывает список уведомлений
  function render() {
    list.replaceChildren();

    if (items.length === 0) {
      setMessage("Уведомлений пока нет.");
    } else {
      setMessage("");
    }

    //кнопка уведомления, которая отображает заголовок, дату и проект
    items.forEach((item) => {
      const itemButton = document.createElement("button");
      itemButton.type = "button";
      itemButton.className = item.isRead
        ? "notification-item"
        : "notification-item notification-item--unread";

      const title = document.createElement("span");
      title.className = "notification-item__title";
      title.textContent = notificationTitle(item);

      //дата уведомления и название проекта, если есть
      const meta = document.createElement("span");
      meta.className = "notification-item__meta";

      meta.textContent = [formatDate(item.createdAt), item.projectName]
        .filter(Boolean)
        .join(" · ");

      itemButton.append(title, meta);

      itemButton.addEventListener("click", async () => {
        if (item.isRead || isLoading) {
          return;
        }

        itemButton.disabled = true;

        try {
          await request(`/api/notifications/${item.id}/read`, {
            method: "POST",
          });

          item.isRead = true;
          unreadCount = Math.max(0, unreadCount - 1);

          render();
        } catch (error) {
          itemButton.disabled = false;
          setMessage(error.message);
        }
      });

      list.append(itemButton);
    });

    footer.hidden = !hasMore;
    moreButton.disabled = isLoading;
    updateBadge();
  }

  //загружает страницу уведомлений и обновляет список
  async function loadPage(nextPage, append = false) {
    if (isLoading) {
      return;
    }

    const version = ++requestVersion;
    isLoading = true;

    readAllButton.disabled = true;
    moreButton.disabled = true;
    setMessage("Загрузка уведомлений…");

    try {
      const data = await request(
        `/api/notifications?page=${nextPage}&pageSize=${pageSize}`,
      );

      if (!Array.isArray(data.items) || !Number.isInteger(data.unreadCount)) {
        throw new Error("Сервер вернул некорректный список уведомлений.");
      }

      if (version !== requestVersion) {
        return;
      }

      page = data.page;
      hasMore = data.hasMore;
      unreadCount = data.unreadCount;

      if (append) {
        //добавляет новые уведомления, исключая уже загруженные ID
        const existingIds = new Set(items.map((item) => item.id));

        items = [
          ...items,
          ...data.items.filter((item) => !existingIds.has(item.id)),
        ];
      } else {
        items = data.items;
      }

      render();
    } catch (error) {
      if (version === requestVersion) {
        setMessage(error.message);
      }
    } finally {
      if (version === requestVersion) {
        isLoading = false;
        moreButton.disabled = false;
        updateBadge();
      }
    }
  }

  button.addEventListener("click", () => {
    const willOpen = panel.hidden;

    panel.hidden = !willOpen;
    button.setAttribute("aria-expanded", String(willOpen));

    if (willOpen) {
      loadPage(1);
    }
  });

  //запрос на прочтение всех уведомлений
  readAllButton.addEventListener("click", async () => {
    if (isLoading || unreadCount === 0) {
      return;
    }

    isLoading = true;
    readAllButton.disabled = true;

    try {
      await request("/api/notifications/read-all", {
        method: "POST",
      });

      items = items.map((item) => ({
        ...item,
        isRead: true,
      }));

      unreadCount = 0;
      render();
    } catch (error) {
      setMessage(error.message);
    } finally {
      isLoading = false;
      updateBadge();
    }
  });

  moreButton.addEventListener("click", () => {
    if (hasMore && !isLoading) {
      loadPage(page + 1, true);
    }
  });

  //при нпжптии вне нее
  document.addEventListener("click", (event) => {
    if (!container.contains(event.target)) {
      panel.hidden = true;
      button.setAttribute("aria-expanded", "false");
    }
  });

  //по эскейп
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) {
      panel.hidden = true;
      button.setAttribute("aria-expanded", "false");
      button.focus();
    }
  });

  if (localStorage.getItem(tokenKey)) {
    loadPage(1);
  }
})();
