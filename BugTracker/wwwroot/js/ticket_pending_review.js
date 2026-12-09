(function () {
  const heading = document.querySelector(".ticket-heading");
  const headerStatus = document.getElementById("header-status");
  const headerReview = document.getElementById("header-review");
  const abandonButton = document.getElementById("abandon");
  const statusSelect = document.getElementById("status-select");

  if (
    !heading ||
    !headerStatus ||
    !headerReview ||
    !abandonButton ||
    !statusSelect
  ) {
    return;
  }

  //создаёт скрытую информационную плашку
  const banner = document.createElement("section");

  banner.className = "info-banner";
  banner.hidden = true;

  const icon = document.createElement("img");

  icon.className = "info-banner__icon";
  icon.src = "../assets/icons/i.svg";
  icon.alt = "";

  const content = document.createElement("div");
  content.className = "info-banner__content";

  const title = document.createElement("strong");
  title.textContent = "Ожидает проверки тестировщиком";

  const text = document.createElement("span");
  text.textContent =
    "После проверки тикет будет закрыт или возвращён на доработку.";

  content.append(title, text);
  banner.append(icon, content);

  const message = document.getElementById("message");

  if (message) {
    message.insertAdjacentElement("afterend", banner);
  } else {
    heading.insertAdjacentElement("afterend", banner);
  }

  const notFixedButton = statusSelect.querySelector(
    '.status-option[data-value="NotFixed"]',
  );

  if (notFixedButton) {
    notFixedButton.remove();
  }

  const notFixedOption = statusSelect.querySelector(
    'option[value="NotFixed"]',
  );

  if (notFixedOption) {
    notFixedOption.remove();
  }

  //определяет по тексту плашек, ожидает ли тикет проверки
  function updatePendingState() {
    const bugStatus = headerStatus.textContent.trim();
    const reviewStatus = headerReview.textContent.trim();

    const isPending =
      bugStatus === "Исправлен" &&
      reviewStatus === "Не исправлен";

    banner.hidden = !isPending;

    abandonButton.style.display = isPending ? "none" : "";
  }

  const observer = new MutationObserver(updatePendingState);

  observer.observe(headerStatus, {
    childList: true,
    characterData: true,
    subtree: true,
  });

  observer.observe(headerReview, {
    childList: true,
    characterData: true,
    subtree: true,
  });

  window.addEventListener(
    "pagehide",
    () => observer.disconnect(),
    { once: true },
  );

  updatePendingState();
})();