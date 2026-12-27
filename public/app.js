const tg = window.Telegram && window.Telegram.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
}

const state = {
  drinks: [],
  categories: [],
  brands: [],
  selectedCategory: null,
  search: "",
  currentUser: null,
  rating: 0
};

function $(selector) {
  return document.querySelector(selector);
}

function esc(value) {
  return String(value || "").replace(/[&<>"']/g, function (c) {
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
  });
}

function initData() {
  return tg ? tg.initData : "";
}

async function api(action, extra) {
  const body = Object.assign({action: action}, extra || {});
  const response = await fetch("/api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": initData()
    },
    body: JSON.stringify(body)
  });

  const data = await response.json().catch(function () {
    return {error: "Ошибка сервера"};
  });

  if (!response.ok) {
    throw new Error(data.error || "Ошибка запроса");
  }

  return data;
}

function toast(message) {
  const element = $("#toast");
  if (!element) return;
  element.textContent = message;
  element.classList.add("show");
  setTimeout(function () {
    element.classList.remove("show");
  }, 2200);
}

function averageRating(drink) {
  if (!drink.ratings || drink.ratings.length === 0) return null;
  let total = 0;
  drink.ratings.forEach(function (item) {
    total += item.rating;
  });
  return total / drink.ratings.length;
}

function renderCategories() {
  const element = $("#categoryChips");
  if (!element) return;

  let html = '<button type="button" class="chip ' +
    (state.selectedCategory === null ? "active" : "") +
    '" data-cat="">Все</button>';

  state.categories.forEach(function (category) {
    html += '<button type="button" class="chip ' +
      (state.selectedCategory === category.id ? "active" : "") +
      '" data-cat="' + category.id + '">' +
      esc(category.name) +
      "</button>";
  });

  element.innerHTML = html;

  element.querySelectorAll(".chip").forEach(function (button) {
    button.addEventListener("click", function () {
      state.selectedCategory = button.dataset.cat
        ? Number(button.dataset.cat)
        : null;
      renderAll();
    });
  });
}

function filteredDrinks() {
  const query = state.search.trim().toLowerCase();

  return state.drinks.filter(function (drink) {
    const categoryOk =
      state.selectedCategory === null ||
      drink.category_id === state.selectedCategory;

    const searchOk =
      !query ||
      drink.name.toLowerCase().includes(query) ||
      (drink.description || "").toLowerCase().includes(query);

    return categoryOk && searchOk;
  });
}

function renderDrinks() {
  const grid = $("#drinkGrid");
  if (!grid) return;

  const drinks = filteredDrinks();

  if (drinks.length === 0) {
    grid.innerHTML = '<div class="loading">Здесь пока нет напитков</div>';
    return;
  }

  let html = "";

  drinks.forEach(function (drink) {
    const average = averageRating(drink);

    let image = '<div class="drink-photo placeholder">🥤</div>';
    if (drink.image_url) {
      image = '<img class="drink-photo" src="' +
        esc(drink.image_url) +
        '" alt="">';
    }

    html +=
      '<article class="drink-card" data-id="' + drink.id + '">' +
        image +
        '<div class="drink-info">' +
          '<div class="drink-name">' + esc(drink.name) + "</div>" +
          '<div class="drink-meta">' +
            '<span>' + esc(drink.category_name || "Без категории") + "</span>" +
            '<span class="rating">' +
              (average === null ? "—" : "⭐ " + average.toFixed(1)) +
            "</span>" +
          "</div>" +
        "</div>" +
      "</article>";
  });

  grid.innerHTML = html;

  grid.querySelectorAll(".drink-card").forEach(function (card) {
    card.addEventListener("click", function () {
      openDrink(Number(card.dataset.id));
    });
  });
}

function renderTop(personId) {
  const grid = $("#drinkGrid");
  const chips = $("#categoryChips");
  if (!grid || !chips) return;

  const users = [];
  state.drinks.forEach(function (drink) {
    (drink.ratings || []).forEach(function (rating) {
      if (!users.some(function (u) { return Number(u.id) === Number(rating.user_id); })) {
        users.push({
          id: rating.user_id,
          name: rating.first_name || rating.username || "Пользователь"
        });
      }
    });
  });

  if (!personId && state.currentUser) {
    personId = state.currentUser.id;
  }

  let switchHtml = '<div class="top-switch">';

  users.forEach(function (user) {
    switchHtml +=
      '<button type="button" class="' +
      (Number(personId) === Number(user.id) ? "active" : "") +
      '" data-top-user="' + user.id + '">' +
      esc(user.name) +
      "</button>";
  });

  switchHtml += "</div>";
  chips.innerHTML = switchHtml;

  chips.querySelectorAll("[data-top-user]").forEach(function (button) {
    button.addEventListener("click", function () {
      renderTop(Number(button.dataset.topUser));
    });
  });

  const ranked = state.drinks.map(function (drink) {
    const rating = (drink.ratings || []).find(function (item) {
      return Number(item.user_id) === Number(personId);
    });

    return {
      drink: drink,
      rating: rating ? rating.rating : null
    };
  }).filter(function (item) {
    return item.rating !== null;
  }).sort(function (a, b) {
    return b.rating - a.rating;
  });

  if (ranked.length === 0) {
    grid.innerHTML = '<div class="loading">У этого пользователя пока нет оценок</div>';
    return;
  }

  let html = '<div class="top-list">';

  ranked.forEach(function (item, index) {
    const drink = item.drink;

    html +=
      '<div class="top-row" data-id="' + drink.id + '">' +
        '<div class="top-place">' + (index + 1) + '.</div>' +
        '<div class="top-drink-name">' + esc(drink.name) + '</div>' +
        '<div class="top-rating">⭐ ' + item.rating + '/10</div>' +
      '</div>';
  });

  html += "</div>";
  grid.innerHTML = html;

  grid.querySelectorAll(".top-row").forEach(function (row) {
    row.addEventListener("click", function () {
      openDrink(Number(row.dataset.id));
    });
  });
}

window.openTop = function () {
  closeSheet();
  renderTop();
};

function renderAll() {
  renderCategories();
  renderDrinks();
}

function openSheet(html) {
  const sheet = $("#sheet");
  const backdrop = $("#sheetBackdrop");

  if (!sheet || !backdrop) return;

  $("#sheetContent").innerHTML =
    '<button type="button" class="sheet-close" id="sheetCloseBtn" aria-label="Закрыть">×</button>' +
    html;
  backdrop.classList.remove("hidden");
  const closeButton = $("#sheetCloseBtn");
  if (closeButton) closeButton.addEventListener("click", closeSheet);

  requestAnimationFrame(function () {
    sheet.classList.add("open");
  });
}

function closeSheet() {
  const sheet = $("#sheet");
  const backdrop = $("#sheetBackdrop");

  if (!sheet || !backdrop) return;

  sheet.classList.remove("open");

  setTimeout(function () {
    backdrop.classList.add("hidden");
  }, 220);
}

function openDrink(id) {
  const drink = state.drinks.find(function (item) {
    return item.id === id;
  });

  if (!drink) return;

  const average = averageRating(drink);
  const mine = (drink.ratings || []).find(function (rating) {
    return rating.user_id === state.currentUser.id;
  });

  let html = "";

  if (drink.image_url) {
    html += '<img class="sheet-img" src="' + esc(drink.image_url) + '" alt="">';
  }

  html +=
    "<h2>" + esc(drink.name) + "</h2>" +
    '<div class="detail-desc">' +
      esc(drink.description || "Описание не добавлено.") +
    "</div>" +
    '<div class="detail-row"><span>Категория</span><strong>' +
      esc(drink.category_name || "Без категории") +
    "</strong></div>";

  (drink.ratings || []).forEach(function (rating) {
    html +=
      '<div class="detail-row">' +
        "<span>👤 " +
          esc(rating.first_name || rating.username || "Пользователь") +
        "</span>" +
        '<strong class="rating">⭐ ' + rating.rating + "/10</strong>" +
      "</div>";
  });

  html +=
    '<div class="detail-row"><span>Средняя оценка</span><strong class="rating">' +
      (average === null ? "—" : "⭐ " + average.toFixed(1) + "/10") +
    "</strong></div>" +
    '<button type="button" class="btn" id="rateBtn">' +
      (mine ? "Изменить мою оценку (" + mine.rating + "/10)" : "Поставить мою оценку") +
    "</button>";

  if (state.currentUser.id === drink.created_by) {
    html +=
      '<button type="button" class="btn secondary" id="editBtn">Редактировать</button>' +
      '<button type="button" class="btn danger" id="deleteBtn">Удалить напиток</button>';
  }

  openSheet(html);

  $("#rateBtn").addEventListener("click", function () {
    openRating(drink.id, mine ? mine.rating : 0);
  });

  const editButton = $("#editBtn");
  if (editButton) {
    editButton.addEventListener("click", function () {
      openDrinkForm(drink);
    });
  }

  const deleteButton = $("#deleteBtn");
  if (deleteButton) {
    deleteButton.addEventListener("click", async function () {
      if (!confirm("Удалить напиток?")) return;

      try {
        await api("delete_drink", {id: drink.id});
        closeSheet();
        await load();
        toast("Напиток удалён");
      } catch (error) {
        toast(error.message);
      }
    });
  }
}

function openRating(drinkId, currentRating) {
  state.rating = currentRating || 0;

  let stars = "";
  for (let i = 1; i <= 10; i++) {
    stars +=
      '<button type="button" class="star-btn ' +
      (i <= state.rating ? "selected" : "") +
      '" data-rating="' + i + '">' + i + "</button>";
  }

  openSheet(
    "<h2>Моя оценка</h2>" +
    "<p>Поставьте оценку от 1 до 10.</p>" +
    '<div class="stars">' + stars + "</div>" +
    '<button type="button" class="btn" id="saveRating">Сохранить</button>'
  );

  $("#sheetContent").querySelectorAll(".star-btn").forEach(function (button) {
    button.addEventListener("click", function () {
      state.rating = Number(button.dataset.rating);

      $("#sheetContent").querySelectorAll(".star-btn").forEach(function (item) {
        item.classList.toggle(
          "selected",
          Number(item.dataset.rating) <= state.rating
        );
      });
    });
  });

  $("#saveRating").addEventListener("click", async function () {
    if (!state.rating) {
      toast("Выберите оценку");
      return;
    }

    try {
      await api("rate", {
        drink_id: drinkId,
        rating: state.rating
      });

      closeSheet();
      await load();
      toast("Оценка сохранена");
    } catch (error) {
      toast(error.message);
    }
  });
}

async function upload(file) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("/api/upload", {
    method: "POST",
    headers: {
      "X-Telegram-Init-Data": initData()
    },
    body: formData
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Не удалось загрузить фото");
  }

  return data.url;
}

function brandOptions(categoryId, selectedBrandId) {
  let html = '<option value="">Без бренда</option>';
  if (!categoryId) return html;

  state.brands
    .filter(function (brand) {
      return !brand.category_id || Number(brand.category_id) === Number(categoryId);
    })
    .forEach(function (brand) {
      html += '<option value="' + brand.id + '"' +
        (selectedBrandId && Number(selectedBrandId) === Number(brand.id) ? " selected" : "") +
        ">" + esc(brand.name) + "</option>";
    });

  return html;
}

function openDrinkForm(existing) {
  state.rating = 0;

  if (existing && existing.ratings) {
    const mine = existing.ratings.find(function (item) {
      return item.user_id === state.currentUser.id;
    });
    if (mine) state.rating = mine.rating;
  }

  let options = '<option value="">Без категории</option>';

  state.categories.forEach(function (category) {
    options +=
      '<option value="' + category.id + '"' +
      (existing && existing.category_id === category.id ? " selected" : "") +
      ">" + esc(category.name) + "</option>";
  });

  let stars = "";
  for (let i = 1; i <= 10; i++) {
    stars +=
      '<button type="button" class="star-btn ' +
      (i <= state.rating ? "selected" : "") +
      '" data-rating="' + i + '">' + i + "</button>";
  }

  openSheet(
    "<h2>" + (existing ? "Редактировать" : "Добавить") + " напиток</h2>" +
    '<form class="form" id="drinkForm">' +
      "<label>Фотография" +
        '<input id="photo" type="file" accept="image/*"' +
        (existing && existing.image_url ? "" : " required") +
        ">" +
      "</label>" +
      "<label>Категория" +
        '<select id="category">' + options + "</select>" +
      "</label>" +
      "<label>Бренд" +
        '<select id="brand" ' + (!existing || !existing.category_id ? "disabled" : "") + '>' +
        brandOptions(existing ? existing.category_id : null, existing ? existing.brand_id : null) +
        "</select>" +
      "</label>" +
      '<button type="button" class="btn secondary" id="manageBrandsBtn">🏷️ Управление брендами</button>' +
      "<label>Название" +
        '<input id="name" required value="' +
        esc(existing ? existing.name : "") + '">' +
      "</label>" +
      "<label>Описание" +
        '<textarea id="description">' +
        esc(existing ? existing.description : "") +
        "</textarea>" +
      "</label>" +
      "<label>Моя оценка</label>" +
      '<div class="stars">' + stars + "</div>" +
      '<button type="submit" class="btn">' +
        (existing ? "Сохранить" : "Добавить напиток") +
      "</button>" +
    "</form>"
  );

  $("#manageBrandsBtn").addEventListener("click", function () {
    openBrands();
  });

  $("#category").addEventListener("change", function () {
    const categoryId = $("#category").value;
    const brandSelect = $("#brand");
    const previousBrand = brandSelect.value;

    brandSelect.innerHTML = brandOptions(categoryId, previousBrand);
    brandSelect.disabled = !categoryId;

    if (!categoryId) {
      brandSelect.value = "";
    }
  });

  $("#brand").addEventListener("change", function () {
    const selected = state.brands.find(function (brand) {
      return Number(brand.id) === Number($("#brand").value);
    });
    const nameInput = $("#name");
    if (!selected || !nameInput) return;

    const oldBrand = existing && existing.brand_id
      ? state.brands.find(function (brand) {
          return Number(brand.id) === Number(existing.brand_id);
        })
      : null;

    let currentName = nameInput.value.trim();
    if (oldBrand) {
      const oldPrefix = oldBrand.name.trim();
      if (currentName.toLowerCase().startsWith(oldPrefix.toLowerCase())) {
        currentName = currentName.slice(oldPrefix.length).trim();
      }
    }

    const newPrefix = selected.name.trim();
    if (!currentName || currentName.toLowerCase() === newPrefix.toLowerCase()) {
      nameInput.value = newPrefix + " ";
    } else {
      nameInput.value = newPrefix + " " + currentName;
    }

    nameInput.focus();
    nameInput.setSelectionRange(nameInput.value.length, nameInput.value.length);
  });

  $("#drinkForm").querySelectorAll(".star-btn").forEach(function (button) {
    button.addEventListener("click", function () {
      state.rating = Number(button.dataset.rating);

      $("#drinkForm").querySelectorAll(".star-btn").forEach(function (item) {
        item.classList.toggle(
          "selected",
          Number(item.dataset.rating) <= state.rating
        );
      });
    });
  });

  $("#drinkForm").addEventListener("submit", async function (event) {
    event.preventDefault();

    const submitButton = $("#drinkForm button[type=\"submit\"]");
    if (submitButton.disabled) return;
    submitButton.disabled = true;
    submitButton.textContent = existing ? "Сохранение..." : "Добавление...";

    try {
      let imageUrl = existing ? existing.image_url : null;
      const file = $("#photo").files[0];

      if (file) {
        imageUrl = await upload(file);
      }

      const payload = {
        id: existing ? existing.id : undefined,
        name: $("#name").value.trim(),
        description: $("#description").value.trim(),
        category_id: $("#category").value
          ? Number($("#category").value)
          : null,
        brand_id: $("#brand").value
          ? Number($("#brand").value)
          : null,
        image_url: imageUrl
      };

      const drink = await api(
        existing ? "update_drink" : "create_drink",
        payload
      );

      if (state.rating) {
        await api("rate", {
          drink_id: drink.id,
          rating: state.rating
        });
      }

      closeSheet();
      await load();
      toast(existing ? "Изменения сохранены" : "Напиток добавлен");
    } catch (error) {
      toast(error.message);
      submitButton.disabled = false;
      submitButton.textContent = existing ? "Сохранить" : "Добавить напиток";
    }
  });
}

function openBrands() {
  let html = "<h2>Бренды</h2>";
  html += '<button type="button" class="btn" id="addBrandBtn">＋ Добавить бренд</button>';

  state.categories.forEach(function (category) {
    const brands = state.brands.filter(function (brand) {
      return Number(brand.category_id) === Number(category.id);
    });

    html += '<div class="brand-group"><div class="brand-group-title">' +
      esc(category.name) + '</div>';

    if (brands.length === 0) {
      html += '<div class="detail-desc">Брендов пока нет</div>';
    } else {
      brands.forEach(function (brand) {
        html += '<div class="cat-row"><span>🏷️ ' + esc(brand.name) + '</span>' +
          '<div class="cat-actions">' +
          '<button type="button" class="small-btn" data-brand-edit="' + brand.id + '">Изм.</button>' +
          '<button type="button" class="small-btn" data-brand-delete="' + brand.id + '">Удал.</button>' +
          "</div></div>";
      });
    }
    html += "</div>";
  });

  const uncategorized = state.brands.filter(function (brand) {
    return !brand.category_id;
  });

  if (uncategorized.length) {
    html += '<div class="brand-group"><div class="brand-group-title">Без категории</div>';
    uncategorized.forEach(function (brand) {
      html += '<div class="cat-row"><span>🏷️ ' + esc(brand.name) + '</span>' +
        '<div class="cat-actions">' +
        '<button type="button" class="small-btn" data-brand-edit="' + brand.id + '">Изм.</button>' +
        '<button type="button" class="small-btn" data-brand-delete="' + brand.id + '">Удал.</button>' +
        "</div></div>";
    });
    html += "</div>";
  }

  openSheet(html);

  $("#addBrandBtn").addEventListener("click", function () {
    brandForm(null);
  });

  $("#sheetContent").querySelectorAll("[data-brand-edit]").forEach(function (button) {
    button.addEventListener("click", function () {
      const brand = state.brands.find(function (item) {
        return item.id === Number(button.dataset.brandEdit);
      });
      brandForm(brand);
    });
  });

  $("#sheetContent").querySelectorAll("[data-brand-delete]").forEach(function (button) {
    button.addEventListener("click", async function () {
      if (!confirm("Удалить бренд? Напитки останутся, но будут без бренда.")) return;
      try {
        await api("delete_brand", {id: Number(button.dataset.brandDelete)});
        await load();
        openBrands();
        toast("Бренд удалён");
      } catch (error) {
        toast(error.message);
      }
    });
  });
}

function brandForm(existing) {
  let options = '<option value="">Без категории</option>';
  state.categories.forEach(function (category) {
    options += '<option value="' + category.id + '"' +
      (existing && Number(existing.category_id) === Number(category.id) ? " selected" : "") +
      ">" + esc(category.name) + "</option>";
  });

  openSheet(
    "<h2>" + (existing ? "Изменить" : "Новый") + " бренд</h2>" +
    '<form class="form" id="brandForm">' +
      "<label>Категория" +
        '<select id="brandCategory" required>' + options + "</select>" +
      "</label>" +
      "<label>Название" +
      '<input id="brandName" required value="' + esc(existing ? existing.name : "") + '">' +
      "</label>" +
      '<button type="submit" class="btn">' +
        (existing ? "Сохранить" : "Создать") +
      "</button>" +
    "</form>"
  );

  $("#brandForm").addEventListener("submit", async function (event) {
    event.preventDefault();
    try {
      await api(existing ? "update_brand" : "create_brand", {
        id: existing ? existing.id : undefined,
        name: $("#brandName").value.trim(),
        category_id: $("#brandCategory").value ? Number($("#brandCategory").value) : null
      });
      await load();
      openBrands();
      toast("Готово");
    } catch (error) {
      toast(error.message);
    }
  });
}

function openCategories() {
  let html = "<h2>Категории</h2>";

  if (state.categories.length === 0) {
    html += '<p class="detail-desc">Категорий пока нет.</p>';
  }

  state.categories.forEach(function (category) {
    html +=
      '<div class="cat-row">' +
        "<span>🏷️ " + esc(category.name) + "</span>" +
        '<div class="cat-actions">' +
          '<button type="button" class="small-btn" data-edit="' +
            category.id + '">Изм.</button>' +
          '<button type="button" class="small-btn" data-delete="' +
            category.id + '">Удал.</button>' +
        "</div>" +
      "</div>";
  });

  html +=
    '<button type="button" class="btn" id="addCategoryBtn">' +
      "＋ Добавить категорию" +
    "</button>";

  openSheet(html);

  $("#addCategoryBtn").addEventListener("click", function () {
    categoryForm(null);
  });

  $("#sheetContent").querySelectorAll("[data-edit]").forEach(function (button) {
    button.addEventListener("click", function () {
      const category = state.categories.find(function (item) {
        return item.id === Number(button.dataset.edit);
      });
      categoryForm(category);
    });
  });

  $("#sheetContent").querySelectorAll("[data-delete]").forEach(function (button) {
    button.addEventListener("click", async function () {
      if (!confirm("Удалить категорию?")) return;

      try {
        await api("delete_category", {
          id: Number(button.dataset.delete)
        });

        await load();
        openCategories();
        toast("Категория удалена");
      } catch (error) {
        toast(error.message);
      }
    });
  });
}

function categoryForm(existing) {
  openSheet(
    "<h2>" + (existing ? "Изменить" : "Новая") + " категория</h2>" +
    '<form class="form" id="categoryForm">' +
      "<label>Название" +
        '<input id="categoryName" required value="' +
        esc(existing ? existing.name : "") + '">' +
      "</label>" +
      '<button type="submit" class="btn">' +
        (existing ? "Сохранить" : "Создать") +
      "</button>" +
    "</form>"
  );

  $("#categoryForm").addEventListener("submit", async function (event) {
    event.preventDefault();

    try {
      await api(
        existing ? "update_category" : "create_category",
        {
          id: existing ? existing.id : undefined,
          name: $("#categoryName").value.trim()
        }
      );

      await load();
      openCategories();
      toast("Готово");
    } catch (error) {
      toast(error.message);
    }
  });
}

window.openCategories = openCategories;
window.openBrands = openBrands;
window.openDrinkForm = openDrinkForm;
window.closeSheet = closeSheet;

function setupNavigation() {
  document.querySelectorAll(".nav-btn").forEach(function (button) {
    button.addEventListener("click", function () {
      document.querySelectorAll(".nav-btn").forEach(function (item) {
        item.classList.remove("active");
      });

      button.classList.add("active");

      if (button.dataset.tab === "top") {
        closeSheet();
        renderTop();
      } else if (button.dataset.tab === "brands") {
        openBrands();
      } else if (button.dataset.tab === "categories") {
        openCategories();
      } else if (button.dataset.tab === "add") {
        openDrinkForm(null);
      } else {
        closeSheet();
        renderAll();
      }
    });
  });

  const search = $("#searchInput");
  if (search) {
    search.addEventListener("input", function () {
      state.search = search.value;
      renderDrinks();
    });
  }

  const refresh = $("#refreshBtn");
  if (refresh) {
    refresh.addEventListener("click", load);
  }

  const backdrop = $("#sheetBackdrop");
  if (backdrop) {
    backdrop.addEventListener("click", closeSheet);
  }
}

async function load() {
  const grid = $("#drinkGrid");
  if (grid) {
    grid.innerHTML = '<div class="loading">Загрузка...</div>';
  }

  try {
    const data = await api("bootstrap");

    state.currentUser = data.user;
    state.categories = data.categories || [];
    state.brands = data.brands || [];
    state.drinks = data.drinks || [];

    renderAll();
  } catch (error) {
    let details = "";
    try {
      const debugResponse = await fetch("/debug", {
        headers: {"X-Telegram-Init-Data": initData()}
      });
      const debug = await debugResponse.json();
      details =
        "<br><br><small>" +
        "initData: " + (debug.has_init_data ? "есть" : "НЕТ") + "<br>" +
        "hash: " + (debug.has_hash ? "есть" : "НЕТ") + "<br>" +
        "signature: " + (debug.has_signature ? "есть" : "нет") + "<br>" +
        "user ID: " + (debug.user_id || "нет") + "<br>" +
        "проверка с signature: " + (debug.valid_with_signature ? "OK" : "нет") + "<br>" +
        "проверка без signature: " + (debug.valid_without_signature ? "OK" : "нет") +
        "</small>";
    } catch (debugError) {}
    if (grid) {
      grid.innerHTML =
        '<div class="loading">Ошибка: ' +
        esc(error.message) + details +
        "</div>";
    }
  }
}

setupNavigation();
load();
