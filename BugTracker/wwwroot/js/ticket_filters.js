(function () {
  const filterIds = ["status-filter", "priority-filter"];

  //закрывает все пользовательские списки
  function closeAll(except = null) {
    document.querySelectorAll(".ticket-custom-select").forEach((item) => {
      if (item !== except) {
        item.classList.remove("is-open");

        const trigger = item.querySelector(".custom-select__trigger");

        if (trigger) {
          trigger.setAttribute("aria-expanded", "false");
        }
      }
    });
  }

  //пользовательский выпаадающий список на основе селект
  function initFilter(select) {
    if (!select) {
      return;
    }

    const wrapper = document.createElement("div");
    wrapper.className = "custom-select ticket-custom-select";

    //кнопка открытия списка
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className =
      "filter-control custom-select__trigger ticket-custom-select__trigger";

    trigger.setAttribute("aria-expanded", "false");

    const text = document.createElement("span");
    text.className = "custom-select__text has-value";

    const arrow = document.createElement("img");
    arrow.src = "../assets/icons/down.svg";
    arrow.alt = "";

    trigger.append(text, arrow);

    //контейнер вариантов списка
    const dropdown = document.createElement("div");
    dropdown.className = "custom-select__dropdown";

    select.insertAdjacentElement("afterend", wrapper);

    wrapper.append(trigger, dropdown, select);

    select.hidden = true;
    select.tabIndex = -1;

    //обновления текста кнопки при выборе варианта
    function updateText() {
      const selectedOption = select.selectedOptions[0];

      text.textContent = selectedOption
        ? selectedOption.textContent.trim()
        : "";
    }

    //создание пользовательских кнопок
    function renderOptions() {
      dropdown.replaceChildren();

      Array.from(select.options).forEach((option) => {
        const optionButton = document.createElement("button");

        optionButton.type = "button";
        optionButton.className =
          "custom-select__option ticket-custom-select__option";

        optionButton.textContent = option.textContent.trim();

        //при выборе - значение в исходный селект
        optionButton.addEventListener("click", () => {
          select.value = option.value;

          select.dispatchEvent(
            new Event("change", { bubbles: true }),
          );

          updateText();
          closeAll();
          trigger.focus();
        });

        dropdown.append(optionButton);
      });
    }

    //открытиеи закрытие списка при нажатии на кнопку
    trigger.addEventListener("click", () => {
      const isOpen = wrapper.classList.contains("is-open");

      closeAll();

      if (!isOpen) {
        wrapper.classList.add("is-open");
        trigger.setAttribute("aria-expanded", "true");
      }
    });

    select.addEventListener("change", updateText);

    renderOptions();
    updateText();
  }

  //инициализация обоих фильторв
  filterIds.forEach((id) => {
    initFilter(document.getElementById(id));
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".ticket-custom-select")) {
      closeAll();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      const openSelect = document.querySelector(
        ".ticket-custom-select.is-open",
      );

      if (openSelect) {
        const trigger = openSelect.querySelector(
          ".custom-select__trigger",
        );

        closeAll();

        if (trigger) {
          trigger.focus();
        }
      }
    }
  });
})();