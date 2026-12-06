(function () {
  const WEEKDAYS = [
    "Воскресенье",
    "Понедельник",
    "Вторник",
    "Среда",
    "Четверг",
    "Пятница",
    "Суббота",
  ];
  const MONTHS = [
    "Январь",
    "Февраль",
    "Март",
    "Апрель",
    "Май",
    "Июнь",
    "Июль",
    "Август",
    "Сентябрь",
    "Октябрь",
    "Ноябрь",
    "Декабрь",
  ];
  const MONTHS_GENITIVE = [
    "января",
    "февраля",
    "марта",
    "апреля",
    "мая",
    "июня",
    "июля",
    "августа",
    "сентября",
    "октября",
    "ноября",
    "декабря",
  ];
  const DEFAULT_HOURS = 18;
  const DEFAULT_MINUTES = 0;
  const DEADLINE_PAST_TEXT = "Дедлайн должен быть в будущем.";

  const deadlineInput = document.getElementById("ticket-deadline");
  const deadlineField = document.getElementById("deadline-field");
  const deadlineError = document.getElementById("deadline-error");
  const dateInputWrap = deadlineInput.closest(".date-input");
  const clearButton = dateInputWrap
    ? dateInputWrap.querySelector("[data-clear-deadline]")
    : null;
  const dateOverlay = document.getElementById("deadline-date-overlay");
  const timeOverlay = document.getElementById("deadline-time-overlay");
  const monthTitle = document.getElementById("calendar-month");
  const calendarGrid = document.getElementById("calendar-grid");
  const prevButton = document.getElementById("calendar-prev");
  const nextButton = document.getElementById("calendar-next");
  const dateOkButton = document.getElementById("deadline-date-ok");
  const timeOkButton = document.getElementById("deadline-time-ok");
  const timeDate = document.getElementById("time-date");
  const timeHours = document.getElementById("time-hours");
  const timeMinutes = document.getElementById("time-minutes");
  const timeSummary = document.getElementById("time-summary");

  function startOfToday() {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date;
  }

  let today = startOfToday();
  let viewYear = today.getFullYear();
  let viewMonth = today.getMonth();
  let selectedDate = null;
  let hours = DEFAULT_HOURS;
  let minutes = DEFAULT_MINUTES;

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function isSameDay(first, second) {
    return first.getTime() === second.getTime();
  }

  function formatDate(date) {
    return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
  }

  function formatDeadline() {
    return `${formatDate(selectedDate)} ${pad(hours)}:${pad(minutes)}`;
  }

  function syncClearButton() {
    const hasValue = deadlineInput.value.trim() !== "";

    if (dateInputWrap) {
      dateInputWrap.classList.toggle("has-value", hasValue);
    }

    if (clearButton) {
      clearButton.hidden = !hasValue;
    }
  }

  function getDeadlineTime() {
    const match = deadlineInput.value.match(
      /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/,
    );

    if (!match) {
      return null;
    }

    return new Date(
      Number(match[3]),
      Number(match[2]) - 1,
      Number(match[1]),
      Number(match[4]),
      Number(match[5]),
    ).getTime();
  }

  function updateDeadlineError() {
    if (!deadlineField || !deadlineError) {
      return;
    }

    const time = getDeadlineTime();
    const changed =
      deadlineInput.value !== (deadlineInput.dataset.original || "");
    const hasError =
      !deadlineInput.disabled && changed && time !== null && time <= Date.now();

    deadlineField.classList.toggle("input-field--error", hasError);
    deadlineError.textContent = DEADLINE_PAST_TEXT;
    deadlineError.hidden = !hasError;
  }

  function notifyDeadlineChange() {
    syncClearButton();
    deadlineInput.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function getMinTime() {
    if (!selectedDate || !isSameDay(selectedDate, startOfToday())) {
      return null;
    }

    const nextMinute = new Date(Date.now() + 60 * 1000);
    const nextMinuteDay = new Date(
      nextMinute.getFullYear(),
      nextMinute.getMonth(),
      nextMinute.getDate(),
    );

    if (!isSameDay(selectedDate, nextMinuteDay)) {
      return { hours: 23, minutes: 59, expiredToday: true };
    }

    return {
      hours: nextMinute.getHours(),
      minutes: nextMinute.getMinutes(),
      expiredToday: false,
    };
  }

  function clampTime() {
    const min = getMinTime();

    if (!min) {
      return false;
    }

    if (hours * 60 + minutes < min.hours * 60 + min.minutes) {
      hours = min.hours;
      minutes = min.minutes;
      return true;
    }

    return false;
  }

  function renderCalendar() {
    monthTitle.textContent = `${MONTHS[viewMonth]} ${viewYear}`;
    calendarGrid.innerHTML = "";

    const firstDay = new Date(viewYear, viewMonth, 1);
    const offset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    for (let index = 0; index < offset; index += 1) {
      const empty = document.createElement("span");
      empty.className = "picker-calendar__empty";
      calendarGrid.appendChild(empty);
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = new Date(viewYear, viewMonth, day);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "picker-day";
      button.textContent = day;

      if (date < today) {
        button.disabled = true;
      }

      if (isSameDay(date, today)) {
        button.classList.add("is-today");
      }

      if (selectedDate && isSameDay(date, selectedDate)) {
        button.classList.add("is-selected");
      }

      button.addEventListener("click", () => {
        selectedDate = date;
        dateOkButton.disabled = false;
        renderCalendar();
      });

      calendarGrid.appendChild(button);
    }
  }

  function renderTime() {
    const min = getMinTime();
    timeDate.textContent = `${WEEKDAYS[selectedDate.getDay()]}, ${selectedDate.getDate()} ${MONTHS_GENITIVE[selectedDate.getMonth()]} ${selectedDate.getFullYear()}`;
    timeHours.textContent = pad(hours);
    timeMinutes.textContent = pad(minutes);
    timeSummary.textContent = `Дедлайн: ${formatDeadline()}`;
    timeOkButton.disabled = Boolean(min && min.expiredToday);
  }

  function parseDeadline(value) {
    const match = value.match(/^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/);

    if (!match) {
      return false;
    }

    const date = new Date(
      Number(match[3]),
      Number(match[2]) - 1,
      Number(match[1]),
    );

    if (date < today) {
      return false;
    }

    selectedDate = date;
    hours = Number(match[4]);
    minutes = Number(match[5]);
    viewYear = selectedDate.getFullYear();
    viewMonth = selectedDate.getMonth();

    return true;
  }

  function closeAll() {
    dateOverlay.classList.remove("is-open");
    timeOverlay.classList.remove("is-open");
  }

  function openDate() {
    today = startOfToday();
    selectedDate = null;
    hours = DEFAULT_HOURS;
    minutes = DEFAULT_MINUTES;
    viewYear = today.getFullYear();
    viewMonth = today.getMonth();

    parseDeadline(deadlineInput.value);

    dateOkButton.disabled = !selectedDate;
    renderCalendar();
    dateOverlay.classList.add("is-open");
  }

  function shiftMonth(delta) {
    const date = new Date(viewYear, viewMonth + delta, 1);
    viewYear = date.getFullYear();
    viewMonth = date.getMonth();
    renderCalendar();
  }

  function stepTime(unit, delta) {
    if (unit === "hours") {
      hours = (hours + delta + 24) % 24;
    } else {
      minutes = (minutes + delta + 60) % 60;
    }

    clampTime();
    renderTime();
  }

  deadlineInput.addEventListener("click", openDate);
  deadlineInput.addEventListener("change", updateDeadlineError);
  prevButton.addEventListener("click", () => shiftMonth(-1));
  nextButton.addEventListener("click", () => shiftMonth(1));

  dateOkButton.addEventListener("click", () => {
    if (!selectedDate) {
      return;
    }

    clampTime();
    dateOverlay.classList.remove("is-open");
    renderTime();
    timeOverlay.classList.add("is-open");
  });

  timeOkButton.addEventListener("click", () => {
    const min = getMinTime();

    if (min && min.expiredToday) {
      return;
    }

    if (clampTime()) {
      renderTime();
      return;
    }

    deadlineInput.value = formatDeadline();
    notifyDeadlineChange();
    closeAll();
  });

  document.querySelectorAll("[data-close-deadline]").forEach((element) => {
    element.addEventListener("click", closeAll);
  });

  document.querySelectorAll("[data-clear-deadline]").forEach((element) => {
    element.addEventListener("click", () => {
      selectedDate = null;
      deadlineInput.value = "";
      notifyDeadlineChange();
      closeAll();
    });
  });

  document.querySelectorAll("[data-unit]").forEach((element) => {
    element.addEventListener("click", () => {
      stepTime(element.dataset.unit, Number(element.dataset.delta));
    });
  });

  [dateOverlay, timeOverlay].forEach((overlay) => {
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        closeAll();
      }
    });
  });

  syncClearButton();
  updateDeadlineError();
  setInterval(updateDeadlineError, 1000);
})();
