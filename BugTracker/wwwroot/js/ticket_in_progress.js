(() => {
  const $ = (id) => document.getElementById(id);

  //получает токен и ID тикета из адреса страницы
  const token = localStorage.getItem('bugtracker_token');
  const rawId = new URLSearchParams(location.search).get('id');
  const id = /^\d+$/.test(rawId || '') ? Number(rawId) : null;

  let ticket = null, history = [], links = [], busy = false, urls = [], viewerFile = null, version = 0;

  const statuses = {
    NotFixed: 'Не исправлен',
    InProgress: 'В разработке',
    Fixed: 'Исправлен',
  };

  const priorities = {
    Low: 'Низкий',
    Medium: 'Средний',
    High: 'Высокий',
  };

  const colors = {
    NotFixed: 'chip--danger',
    InProgress: 'chip--warning',
    Fixed: 'chip--success',
    Low: 'chip--neutral',
    Medium: 'chip--warning',
    High: 'chip--danger',
  };

  const actions = {
    Created: 'создал(а) тикет',
    Updated: 'обновил(а) тикет',
    Taken: 'взял(а) тикет в работу',
    Abandoned: 'отказался(-ась) от тикета',
    StatusChanged: 'изменил(а) статус',
    Returned: 'вернул(а) тикет на доработку',
    Confirmed: 'подтвердил(а) исправление',
  };

  function payload(jwt) {
    try {
      const part = jwt
        .split('.')[1]
        .replace(/-/g, '+')
        .replace(/_/g, '/');

      return JSON.parse(
        new TextDecoder().decode(
          Uint8Array.from(
            atob(part.padEnd(Math.ceil(part.length / 4) * 4, '=')),
            c => c.charCodeAt(0),
          ),
        ),
      );
    } catch {
      return null;
    }
  }

  const user = token ? payload(token) : null;
  const userId = Number(user?.sub);

  function message(s) {
    $('message').textContent = s;
  }

  //форматирует дату и время
  function format(v) {
    const d = new Date(v);

    return v && !Number.isNaN(d.getTime())
      ? new Intl.DateTimeFormat('ru-RU', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
          .format(d)
          .replace(',', '')
      : '—';
  }

  async function request(path, options = {}) {
    const headers = new Headers(options.headers || {});

    headers.set('Authorization', `Bearer ${token}`);

    if (options.body) {
      headers.set('Content-Type', 'application/json');
    }

    const response = await fetch(path, { ...options, headers });

    if (!response.ok) {
      let msg =
        ({
          401: 'Сессия истекла. Войдите повторно.',
          403: 'Нет доступа к этому действию.',
          404: 'Тикет не найден.',
          409: 'Тикет изменился. Обновите страницу.',
        })[response.status] || 'Не удалось выполнить запрос.';

      try {
        const data = await response.json();

        const first =
          data.errors &&
          Object.values(data.errors)
            .flat()
            .find(x => typeof x === 'string');

        msg = first || data.detail || msg;
      } catch {
      }

      const e = new Error(msg);
      e.status = response.status;
      throw e;
    }

    return response.status === 204 ? null : response.json();
  }

  function canEdit() {
    return Boolean(
      ticket &&
      !ticket.closedAt &&
      ticket.reviewStatus !== 'Fixed' &&
      ticket.assignee?.id === userId &&
      ticket.bugStatus !== 'NotFixed'
    );
  }

  //сравнивает текущие поля с загруженными данными тикета
  function hasChanges() {
    if (!ticket) return false;

    return (
      $('status').value !== ticket.bugStatus ||
      $('release').value.trim() !== (ticket.release || '').trim() ||
      JSON.stringify(links) !== JSON.stringify(ticket.links || [])
    );
  }

  //включает сохранение только при наличии изменений
  function updateSaveButton() {
    $('save').disabled = busy || !canEdit() || !hasChanges();
  }

  //обновляет доступность полей и кнопок.
  function controls() {
    const enabled = canEdit() && !busy;

    $('status').disabled = !enabled;
    $('status-trigger').disabled = !enabled;

    if (!enabled) {
      $('status-select').classList.remove('is-open');
      $('status-trigger').setAttribute('aria-expanded', 'false');
    }

    $('release').disabled = !enabled;
    $('link-input').disabled = !enabled;
    $('add-link').disabled = !enabled;

    updateSaveButton();

    $('abandon').disabled = !enabled || ticket?.bugStatus === 'Fixed';

    renderLinks();
  }

  //устанавливает текст и цветовой класс плашки
  function chip(id, text, color) {
    $(id).className = `chip ${color}`;
    $(id).textContent = text;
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

  //рисует добавленные ссылки с иконкой и кнопкой удаления
  function renderLinks() {
    $("links-list").replaceChildren();

    links.forEach((value, index) => {
      const item = document.createElement("div");
      item.className = "merge-request-chip";

      const link = document.createElement("a");
      link.href = value;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "merge-request-chip__link";
      link.title = value;

      const icon = document.createElement("img");
      icon.className = "merge-request-chip__icon";
      icon.src = "../assets/icons/blueArrow.svg";
      icon.alt = "";

      const text = document.createElement("span");
      text.className = "merge-request-chip__text";
      text.textContent = formatCommitLink(value);

      link.append(icon, text);

      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.className = "merge-request-chip__remove";
      removeButton.textContent = "×";
      removeButton.setAttribute("aria-label", "Удалить ссылку");

      removeButton.disabled = busy || !canEdit();

      removeButton.addEventListener("click", () => {
        if (busy || !canEdit()) {
          return;
        }

        links.splice(index, 1);
        renderLinks();
        updateSaveButton();
      });

      item.append(link, removeButton);
      $("links-list").append(item);
    });
  }

  function safeLink(value) {
    try {
      const u = new URL(value);

      return (
        ['http:', 'https:'].includes(u.protocol) &&
        ['github.com', 'gitlab.com'].includes(u.hostname)
      );
    } catch {
      return false;
    }
  }
    //показывает историю изменений тикета
  function renderHistory() {
    const list = $('history');
    list.replaceChildren();

    if (!history.length) {
      const li = document.createElement('li');
      li.textContent = 'История пуста';
      list.append(li);
      return;
    }

    //создаёт строку для каждого события истории
    for (const h of history) {
      const li = document.createElement('li');

      const dot = document.createElement('span');
      dot.className = 'history-list__dot';

      const date = document.createElement('span');
      date.className = 'history-list__date';
      date.textContent = format(h.createdAt);

      const text = document.createElement('span');

      text.textContent =
        `${[h.actorFirstName, h.actorLastName].filter(Boolean).join(' ') || `Пользователь #${h.actorId}`} ` +
        `${actions[h.type] || 'изменил(а) тикет'}` +
        `${h.details ? ` · ${h.details}` : ''}`;

      li.append(dot, date, text);
      list.append(li);
    }
  }

  //освобождает временные ссылки на загруженные файлы
  function revoke() {
    urls.forEach(URL.revokeObjectURL);
    urls = [];
  }

  function closeViewer() {
    $('viewer').hidden = true;
    $('viewer-image').removeAttribute('src');
    $('viewer-text').textContent = '';
    viewerFile = null;
  }

  //загружает вложения и создаёт для них плитки
  function renderAttachments(items) {
    closeViewer();
    revoke();

    const v = ++version;

    const area = $('attachments');
    area.replaceChildren();

    if (!items?.length) {
      area.textContent = 'Вложений нет';
      return;
    }

    items.forEach(async file => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'attachment-tile';
      button.disabled = true;

      const preview = document.createElement('span');
      preview.className = 'attachment-tile__preview';
      preview.textContent = 'Загрузка…';

      const name = document.createElement('span');
      name.className = 'attachment-tile__name';
      name.textContent = file.fileName;

      button.append(preview, name);
      area.append(button);

      try {
        const response = await fetch(
          `/api/tickets/${id}/attachments/${file.id}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );

        if (!response.ok) {
          throw new Error('Не удалось загрузить файл.');
        }

        const blob = await response.blob();

        if (v !== version) return;

        const url = URL.createObjectURL(blob);
        urls.push(url);

        const type = (file.contentType || blob.type || '').toLowerCase();

        preview.replaceChildren();

        if (type.startsWith('image/')) {
          const img = document.createElement('img');
          img.src = url;
          img.alt = '';
          preview.append(img);
        } else {
          preview.textContent = type.startsWith('text/') ? 'TXT' : 'Файл';
        }

        button.disabled = false;

        button.onclick = async () => {
          viewerFile = {
            url,
            name: file.fileName,
          };

          $('viewer-info').textContent = file.fileName;
          $('viewer-image').hidden = true;
          $('viewer-text').hidden = true;

          if (type.startsWith('image/')) {
            $('viewer-image').src = url;
            $('viewer-image').alt = file.fileName;
            $('viewer-image').hidden = false;
          } else {
            $('viewer-text').textContent = type.startsWith('text/')
              ? await blob.text()
              : 'Предпросмотр недоступен. Скачайте файл.';

            $('viewer-text').hidden = false;
          }

          $('viewer').hidden = false;
          $('viewer-close').focus();
        };
      } catch {
        preview.textContent = 'Ошибка загрузки';
      }
    });
  }

  //заполняет страницу данными загруженного тикета
  function render() {
    document.title = `Тикет #${ticket.id} — BugTracker`;
    $('title').textContent = `#${ticket.id} ${ticket.title}`;
    $('breadcrumb-ticket').textContent = `Тикет #${ticket.id}`;
    $('back-link').href = `project_view.html?id=${ticket.projectId}`;
    $('project-link').href = $('back-link').href;

    $('description').textContent = ticket.description || '—';
    $('steps').textContent = ticket.steps || '—';

    const author = history.find(
      h => h.type === 'Created' && h.actorId === ticket.authorId,
    );

    const authorName = author
      ? [author.actorFirstName, author.actorLastName]
          .filter(Boolean)
          .join(' ')
      : '';

    $('meta').textContent =
      `Создан ${format(ticket.createdAt)}` +
      `${authorName ? ` · ${authorName}` : ''}`;

    $('created').textContent =
      `Тикет создан ${format(ticket.createdAt)} · ` +
      `Автор: ${authorName || `#${ticket.authorId}`}`;

    chip(
      'header-status',
      statuses[ticket.bugStatus] || '—',
      colors[ticket.bugStatus] || 'chip--neutral',
    );

    chip(
      'header-review',
      statuses[ticket.reviewStatus] || '—',
      ticket.reviewStatus === 'Fixed'
        ? 'chip--success-outline'
        : 'chip--outline',
    );

    chip(
      'header-priority',
      priorities[ticket.priority] || '—',
      colors[ticket.priority] || 'chip--neutral',
    );

    chip(
      'review',
      statuses[ticket.reviewStatus] || '—',
      ticket.reviewStatus === 'Fixed'
        ? 'chip--success-outline'
        : 'chip--outline',
    );

    chip(
      'priority',
      priorities[ticket.priority] || '—',
      colors[ticket.priority] || 'chip--neutral',
    );

    $('status').value = ticket.bugStatus;
    $('status-text').textContent = statuses[ticket.bugStatus] || '—';

    $('assignee').textContent = ticket.assignee
      ? `${[ticket.assignee.firstName, ticket.assignee.lastName]
          .filter(Boolean)
          .join(' ')}${ticket.assignee.id === userId ? ' (вы)' : ''}`
      : 'Не назначен';

    //проверяет, просрочен ли незакрытый тикет
    const deadlineTime = ticket.deadline
      ? new Date(ticket.deadline).getTime()
      : NaN;

    const isOverdue =
      !ticket.closedAt &&
      ticket.reviewStatus !== 'Fixed' &&
      Number.isFinite(deadlineTime) &&
      deadlineTime < Date.now();

    $('deadline').textContent =
      format(ticket.deadline) + (isOverdue ? ' · просрочен' : '');

    $('deadline').classList.toggle(
      'ticket-parameter__value--overdue',
      isOverdue,
    );

    $('release').value = ticket.release || '';
    links = Array.isArray(ticket.links) ? [...ticket.links] : [];

    const lastReturn = history
      .filter(item => item.type === 'Returned')
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];

    const returnAuthor = lastReturn
      ? [lastReturn.actorFirstName, lastReturn.actorLastName]
          .filter(Boolean)
          .join(' ')
      : '';

    const returnDetails = [
      lastReturn?.createdAt ? format(lastReturn.createdAt) : '',
      returnAuthor,
    ].filter(Boolean);

    $('warning').hidden = !(
      ticket.returnReason &&
      ticket.bugStatus === 'InProgress'
    );

    $('return-title').textContent = [
      'Возвращён на доработку',
      ...returnDetails,
    ].join(' · ');

    $('return-reason').textContent = ticket.returnReason || '';

    renderHistory();
    renderAttachments(ticket.attachments);
    controls();
  }

  //загружает тикет, историю и название проекта
  async function load() {
    busy = true;
    controls();
    message('Загрузка тикета…');

    try {
      ticket = await request(`/api/tickets/${id}`);

      try {
        history = await request(`/api/tickets/${id}/history`);
      } catch {
        history = [];
      }

      render();
      message(canEdit() ? '' : 'Тикет доступен только для просмотра.');

      request(`/api/projects/${ticket.projectId}`)
        .then(p => {
          $('project-link').textContent = p.name;
        })
        .catch(() => {
        });
    } catch (e) {
      $('title').textContent = 'Не удалось загрузить тикет';
      message(e.message);
    } finally {
      busy = false;
      controls();
    }
  }

  $('status-trigger').onclick = () => {
    const open = $('status-select').classList.toggle('is-open');
    $('status-trigger').setAttribute('aria-expanded', String(open));
  };

  document.querySelectorAll('.status-option').forEach(option => {
    option.onclick = () => {
      if (!canEdit() || busy) return;

      $('status').value = option.dataset.value;
      updateSaveButton();

      $('status-text').textContent = statuses[option.dataset.value];
      $('status-select').classList.remove('is-open');
      $('status-trigger').setAttribute('aria-expanded', 'false');
    };
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('#status-select')) {
      $('status-select').classList.remove('is-open');
      $('status-trigger').setAttribute('aria-expanded', 'false');
    }
  });

  $('release').addEventListener('input', updateSaveButton);

  $('add-link').onclick = () => {
    const v = $('link-input').value.trim();

    if (!safeLink(v)) {
      $('validation').textContent = 'Введите ссылку на GitHub или GitLab.';
      $('validation').hidden = false;
      return;
    }

    if (!links.includes(v)) {
      links.push(v);
    }

    $('link-input').value = '';
    $('validation').hidden = true;

    renderLinks();
    updateSaveButton();
  };

  //сохраняет изменённый статус, релиз и ссылки
  $('save').onclick = async () => {
    if (busy || !canEdit() || !hasChanges()) return;

    const status = $('status').value;
    const release = $('release').value.trim() || null;
    const input = $('link-input').value.trim();

    //требует добавить введённую ссылку кнопкой «+»
    if (input) {
      $('validation').textContent = 'Добавьте введённую ссылку кнопкой +.';
      $('validation').hidden = false;
      return;
    }

    if (status === 'Fixed' && (!release || !links.length)) {
      $('validation').textContent =
        'Для статуса «Исправлен» заполните релиз и добавьте ссылку.';

      $('validation').hidden = false;
      return;
    }

    $('validation').hidden = true;
    busy = true;
    controls();

    try {
      await request(`/api/tickets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ bugStatus: status, release, links }),
      });

      if (
        status === 'Fixed' &&
        !location.pathname.endsWith('/ticket_pending_review.html')
      ) {
        location.href =
          `ticket_pending_review.html?id=${encodeURIComponent(id)}`;

        return;
      }

      busy = false;
      await load();
      message('Тикет сохранён.');
    } catch (e) {
      message(e.message);
    } finally {
      busy = false;
      controls();
    }
  };

  //позволяет ответственному отказаться от тикета
  $('abandon').onclick = async () => {
    if (busy || !canEdit() || ticket.bugStatus === 'Fixed') return;

    busy = true;
    controls();

    try {
      await request(`/api/tickets/${id}/abandon`, {
        method: 'POST',
      });

      location.href = `ticket_view_noInCharge.html?id=${id}`;
    } catch (e) {
      message(e.message);
      busy = false;
      controls();
    }
  };

  //закрывает окно просмотра вложения
  $('viewer-close').onclick = closeViewer;

  $('viewer-download').onclick = () => {
    if (!viewerFile) return;

    const a = document.createElement('a');
    a.href = viewerFile.url;
    a.download = viewerFile.name || 'attachment';

    document.body.append(a);
    a.click();
    a.remove();
  };

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeViewer();
  });

  window.addEventListener('pagehide', revoke);

  $('logout').onclick = () => {
    [
      'bugtracker_token',
      'bugtracker_role',
      'bugtracker_email',
      'bugtracker_first_name',
      'bugtracker_last_name',
      'bugtracker_must_change_password',
    ].forEach(k => localStorage.removeItem(k));

    location.href = 'login.html';
  };

  //проверяет токен, роль и ID тикета перед загрузкой
  if (!token) {
    location.href = 'login.html';
  } else if (
    user?.role !== 'Developer' ||
    !Number.isSafeInteger(userId) ||
    userId <= 0
  ) {
    message('Страница доступна разработчику.');
  } else if (!Number.isSafeInteger(id) || id <= 0) {
    message('Откройте тикет из проекта.');
  } else {
    load();
  }
})();