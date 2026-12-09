window.createDeveloperPicker = function ({
  searchInput,
  optionsContainer,
  listContainer,
  getToken,
  getAuthorId,
  getCurrentUserId,
  canEdit,
  renderItem,
  onError,
}) {
  const selected = new Map();

  let searchTimer = null;
  let requestVersion = 0;

  //собирает имя и фамилию
  function fullName(user) {
    const name = [user.firstName, user.lastName]
      .filter(Boolean)
      .join(" ")
      .trim();

    return name || `Разработчик #${user.id}`;
  }

  //отправляет запрос к API для поиска разработчиков
  async function searchUsers(query) {
    const params = new URLSearchParams();

    if (query.trim()) {
      params.set("q", query.trim());
    }

    const response = await fetch(
      `/api/users?${params.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${getToken()}`,
        },
      },
    );

    if (!response.ok) {
      throw new Error(
        response.status === 401
          ? "Сессия истекла. Войдите повторно."
          : "Не удалось загрузить разработчиков.",
      );
    }

    const users = await response.json();

    if (!Array.isArray(users)) {
      throw new Error("Сервер вернул некорректный список разработчиков.");
    }

    return users;
  }

  //отображает выбранных разработчиков
  function renderSelected() {
    listContainer.replaceChildren();

    selected.forEach((user, id) => {
      const isAuthor = id === getAuthorId();
      const isCurrentUser = id === getCurrentUserId();

      const item = renderItem({
        user,
        name: fullName(user),
        isAuthor,
        isCurrentUser,
        removable: canEdit() && !isAuthor,
        remove() {
          if (!canEdit() || isAuthor) {
            return;
          }

          selected.delete(id);
          renderSelected();
          optionsContainer.replaceChildren();
        },
      });

      listContainer.append(item);
    });
  }

  //показывает результаты поиска с флажками выбора
  function renderOptions(users) {
    optionsContainer.replaceChildren();

    if (!users.length) {
      const message = document.createElement("div");
      message.className = "developer-option";
      message.textContent = "Разработчики не найдены";
      optionsContainer.append(message);
      return;
    }

    users.forEach((user) => {
      const id = Number(user.id);

      if (!Number.isSafeInteger(id) || id <= 0) {
        return;
      }

      const option = document.createElement("label");
      option.className = "developer-option";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selected.has(id);
      checkbox.disabled = !canEdit() || id === getAuthorId();

      checkbox.addEventListener("change", () => {
        if (!canEdit()) {
          return;
        }

        if (checkbox.checked) {
          selected.set(id, user);
        } else if (id !== getAuthorId()) {
          selected.delete(id);
        }

        renderSelected();
      });

      option.append(
        checkbox,
        document.createTextNode(` ${fullName(user)}`),
      );

      optionsContainer.append(option);
    });
  }

  //запускает поиск разработчиков и отображает результаты
  async function runSearch() {
    if (!canEdit() || !getToken()) {
      return;
    }

    const version = ++requestVersion;
    const query = searchInput.value;

    try {
      const users = await searchUsers(query);

      if (
        version !== requestVersion ||
        !canEdit() ||
        document.activeElement !== searchInput
      ) {
        return;
      }

      renderOptions(users);
    } catch (error) {
      if (version === requestVersion) {
        optionsContainer.replaceChildren();
        onError(error);
      }
    }
  }

  searchInput.addEventListener("focus", runSearch);

  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);

    requestVersion += 1;

    searchTimer = setTimeout(runSearch, 250);
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".developer-picker")) {
      requestVersion += 1;
      optionsContainer.replaceChildren();
    }
  });

  //возвращает функции для управления компонентом снаружи
  return {
    //заменяет список выбранных разработчиков переданными пользователями
    setUsers(users) {
      selected.clear();

      users.forEach((user) => {
        const id = Number(user.id);

        if (Number.isSafeInteger(id) && id > 0) {
          selected.set(id, { ...user, id });
        }
      });

      renderSelected();
    },

    //возвращает массив ID выбранных разработчиков
    getIds() {
      return Array.from(selected.keys());
    },

    render() {
      renderSelected();
    },

    close() {
      requestVersion += 1;
      optionsContainer.replaceChildren();
    },

    //прямой доступ к функции поиска
    searchUsers,
  };
};