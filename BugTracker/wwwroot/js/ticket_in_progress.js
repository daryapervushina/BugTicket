(() => {
  const $ = (id) => document.getElementById(id);
  const token = localStorage.getItem('bugtracker_token');
  const rawId = new URLSearchParams(location.search).get('id');
  const id = /^\d+$/.test(rawId || '') ? Number(rawId) : null;
  let ticket = null, history = [], links = [], busy = false, urls = [], viewerFile = null, version = 0;
  const statuses = { NotFixed: 'Не исправлен', InProgress: 'В разработке', Fixed: 'Исправлен' };
  const priorities = { Low: 'Низкий', Medium: 'Средний', High: 'Высокий' };
  const colors = { NotFixed: 'chip--danger', InProgress: 'chip--warning', Fixed: 'chip--success', Low: 'chip--neutral', Medium: 'chip--warning', High: 'chip--danger' };
  const actions = { Created: 'создал(а) тикет', Updated: 'обновил(а) тикет', Taken: 'взял(а) тикет в работу', Abandoned: 'отказался(-ась) от тикета', StatusChanged: 'изменил(а) статус', Returned: 'вернул(а) тикет на доработку', Confirmed: 'подтвердил(а) исправление' };
  function payload(jwt) {
    try {
      const part = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '=')), c => c.charCodeAt(0))));
    } catch {
      return null;    }
  }
  const user = token ? payload(token) : null;
  const userId = Number(user?.sub);
  function message(s) {
    $('message').textContent = s;
  }
  function format(v) {
    const d = new Date(v);
    return v && !Number.isNaN(d.getTime()) ? new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d).replace(',', '') : '—';
  }
  async function request(path, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set('Authorization', `Bearer ${token}`);
    if (options.body) headers.set('Content-Type', 'application/json');
    const response = await fetch(path, { ...options, headers });
    if (!response.ok) {
      let msg = ({ 401: 'Сессия истекла. Войдите повторно.', 403: 'Нет доступа к этому действию.', 404: 'Тикет не найден.', 409: 'Тикет изменился. Обновите страницу.' })[response.status] || 'Не удалось выполнить запрос.';
      try {
        const data = await response.json();
        const first = data.errors && Object.values(data.errors).flat().find(x => typeof x === 'string');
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
    return Boolean(ticket && !ticket.closedAt && ticket.reviewStatus !== 'Fixed' && ticket.assignee?.id === userId && ticket.bugStatus !== 'NotFixed');
  }
  function hasChanges() {
    if (!ticket) return false;
    return $('status').value !== ticket.bugStatus ||
      $('release').value.trim() !== (ticket.release || '').trim() ||
      JSON.stringify(links) !== JSON.stringify(ticket.links || []);
  }
  function updateSaveButton() {
    $('save').disabled = busy || !canEdit() || !hasChanges();
  }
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
  function chip(id, text, color) {
    $(id).className = `chip ${color}`;
    $(id).textContent = text;
  }
  function renderLinks() {
    $('links-list').replaceChildren();
    links.forEach((value, i) => {
      const box = document.createElement('div');
      box.className = 'merge-request-chip';
      const a = document.createElement('a');
      a.href = value;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = value;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Удалить ссылку');
      remove.disabled = busy || !canEdit();
      remove.onclick = () => {
        links.splice(i, 1);
        renderLinks();
        updateSaveButton();
      };
      box.append(a, remove);
      $('links-list').append(box);
    });
  }
  function safeLink(value) {
    try {
      const u = new URL(value);
      return ['http:', 'https:'].includes(u.protocol) && ['github.com', 'gitlab.com'].includes(u.hostname);
    } catch {
      return false;
    }
  }
  function renderHistory() {
    const list = $('history');
    list.replaceChildren();
    if (!history.length) {
      const li = document.createElement('li');
      li.textContent = 'История пуста';
      list.append(li);
      return;
    }
    for (const h of history) {
      const li = document.createElement('li');
      const dot = document.createElement('span');
      dot.className = 'history-list__dot';
      const date = document.createElement('span');
      date.className = 'history-list__date';
      date.textContent = format(h.createdAt);
      const text = document.createElement('span');
      text.textContent = `${[h.actorFirstName, h.actorLastName].filter(Boolean).join(' ') || `Пользователь #${h.actorId}`} ${actions[h.type] || 'изменил(а) тикет'}${h.details ? ` · ${h.details}` : ''}`;
      li.append(dot, date, text);
      list.append(li);
    }
  }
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
        const response = await fetch(`/api/tickets/${id}/attachments/${file.id}`, { headers: { Authorization: `Bearer ${token}` } });
        if (!response.ok) throw new Error('Не удалось загрузить файл.');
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
        } else preview.textContent = type.startsWith('text/') ? 'TXT' : 'Файл';
        button.disabled = false;
        button.onclick = async () => {
          viewerFile = { url, name: file.fileName };
          $('viewer-info').textContent = file.fileName;
          $('viewer-image').hidden = true;
          $('viewer-text').hidden = true;
          if (type.startsWith('image/')) {
            $('viewer-image').src = url;
            $('viewer-image').alt = file.fileName;
            $('viewer-image').hidden = false;
          } else {
            $('viewer-text').textContent = type.startsWith('text/') ? await blob.text() : 'Предпросмотр недоступен. Скачайте файл.';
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
  function render() {
    document.title = `Тикет #${ticket.id} — BugTracker`;
    $('title').textContent = `#${ticket.id} ${ticket.title}`;
    $('breadcrumb-ticket').textContent = `Тикет #${ticket.id}`;
    $('back-link').href = `project_view.html?id=${ticket.projectId}`;
    $('project-link').href = $('back-link').href;
    $('description').textContent = ticket.description || '—';
    $('steps').textContent = ticket.steps || '—';
    const author = history.find(h => h.type === 'Created' && h.actorId === ticket.authorId);
    const authorName = author ? [author.actorFirstName, author.actorLastName].filter(Boolean).join(' ') : '';
    $('meta').textContent = `Создан ${format(ticket.createdAt)}${authorName ? ` · ${authorName}` : ''}`;
    $('created').textContent = `Тикет создан ${format(ticket.createdAt)} · Автор: ${authorName || `#${ticket.authorId}`}`;
    chip('header-status', statuses[ticket.bugStatus] || '—', colors[ticket.bugStatus] || 'chip--neutral');
    chip('header-review', statuses[ticket.reviewStatus] || '—', ticket.reviewStatus === 'Fixed' ? 'chip--success-outline' : 'chip--outline');
    chip('header-priority', priorities[ticket.priority] || '—', colors[ticket.priority] || 'chip--neutral');
    chip('review', statuses[ticket.reviewStatus] || '—', ticket.reviewStatus === 'Fixed' ? 'chip--success-outline' : 'chip--outline');
    chip('priority', priorities[ticket.priority] || '—', colors[ticket.priority] || 'chip--neutral');
    $('status').value = ticket.bugStatus;
    $('status-text').textContent = statuses[ticket.bugStatus] || '—';
    $('assignee').textContent = ticket.assignee ? `${[ticket.assignee.firstName, ticket.assignee.lastName].filter(Boolean).join(' ')}${ticket.assignee.id === userId ? ' (вы)' : ''}` : 'Не назначен';
    $('deadline').textContent = format(ticket.deadline);
    $('release').value = ticket.release || '';
    links = Array.isArray(ticket.links) ? [...ticket.links] : [];
    $('warning').hidden = !(ticket.returnReason && ticket.bugStatus === 'InProgress');
    $('return-reason').textContent = ticket.returnReason || '';
    renderHistory();
    renderAttachments(ticket.attachments);
    controls();
  }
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
      request(`/api/projects/${ticket.projectId}`).then(p => {
        $('project-link').textContent = p.name;
      }
      ).catch(() => {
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
  document.querySelectorAll('.status-option').forEach(option => option.onclick = () => {
    if (!canEdit() || busy) return;
    $('status').value = option.dataset.value;
    updateSaveButton();
    $('status-text').textContent = statuses[option.dataset.value];
    $('status-select').classList.remove('is-open');
    $('status-trigger').setAttribute('aria-expanded', 'false');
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
    if (!links.includes(v)) links.push(v);
    $('link-input').value = '';
    $('validation').hidden = true;
    renderLinks();
    updateSaveButton();
  };
  $('save').onclick = async () => {
    if (busy || !canEdit() || !hasChanges()) return;
    const status = $('status').value, release = $('release').value.trim() || null, input = $('link-input').value.trim();
    if (input) {
      $('validation').textContent = 'Добавьте введённую ссылку кнопкой +.';
      $('validation').hidden = false;
      return;
    }
    if (status === 'Fixed' && (!release || !links.length)) {
      $('validation').textContent = 'Для статуса «Исправлен» заполните релиз и добавьте ссылку.';
      $('validation').hidden = false;
      return;
    }
    $('validation').hidden = true;
    busy = true;
    controls();
    try {
      await request(`/api/tickets/${id}`, { method: 'PATCH', body: JSON.stringify({ bugStatus: status, release, links }) });
      if (status === 'Fixed' && !location.pathname.endsWith('/ticket_pending_review.html')) {
        location.href = `ticket_pending_review.html?id=${encodeURIComponent(id)}`;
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
  $('abandon').onclick = async () => {
    if (busy || !canEdit() || ticket.bugStatus === 'Fixed') return;
    busy = true;
    controls();
    try {
      await request(`/api/tickets/${id}/abandon`, { method: 'POST' });
      location.href = `ticket_view_noInCharge.html?id=${id}`;
    } catch (e) {
      message(e.message);
      busy = false;
      controls();
    }
  };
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
    ['bugtracker_token', 'bugtracker_role', 'bugtracker_email', 'bugtracker_first_name', 'bugtracker_last_name', 'bugtracker_must_change_password'].forEach(k => localStorage.removeItem(k));
    location.href = 'login.html';
  };
  if (!token) location.href = 'login.html';
  else if (user?.role !== 'Developer' || !Number.isSafeInteger(userId) || userId <= 0) message('Страница доступна разработчику.');
  else if (!Number.isSafeInteger(id) || id <= 0) message('Откройте тикет из проекта.');
  else load();
})();
