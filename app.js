
let exhibitions = [];
let selectedCategory = "all";

let currentMonth = new Date();
currentMonth.setDate(1);

const $ = id => document.getElementById(id);

const FONT_DEFAULT = 16;
const FONT_MIN = 13;
const FONT_MAX = 22;

async function loadData() {
  try {
    const response = await fetch("data/exhibitions.json");

    if (!response.ok) throw new Error("資料載入失敗");

    const data = await response.json();

    exhibitions = data.exhibitions || [];

    $("updated").textContent =
      "最後更新：" +
      (data.updated_at
        ? new Date(data.updated_at).toLocaleString("zh-TW")
        : "尚無更新紀錄");

    $("totalCount").textContent = exhibitions.length;
    $("domesticCount").textContent =
      exhibitions.filter(x => x.region === "國內").length;
    $("foreignCount").textContent =
      exhibitions.filter(x => x.region === "國外").length;

    populateFilters();
    bindEvents();
    initFontControls();
    render();

  } catch (error) {
    $("cards").textContent = "暫時無法載入展覽資料，請稍後再試。";
    console.error(error);
  }
}

function populateFilters() {
  const countries = [...new Set(
    exhibitions.map(x => x.country).filter(Boolean)
  )].sort();

  const years = [...new Set(
    exhibitions.map(x => String(x.year)).filter(x => x !== "")
  )].sort().reverse();

  countries.forEach(country => {
    $("country").add(new Option(country, country));
  });

  years.forEach(year => {
    $("year").add(new Option(year, year));
  });
}

function bindEvents() {
  document.querySelectorAll("[data-category]").forEach(button => {
    button.addEventListener("click", () => {
      selectedCategory = button.dataset.category;

      document.querySelectorAll("[data-category]").forEach(b =>
        b.classList.toggle("active", b === button)
      );

      render();
    });
  });

  ["region", "country", "year", "keyword"].forEach(id => {
    $(id).addEventListener("input", render);
  });

  $("reset").addEventListener("click", () => {
    ["region", "country", "year", "keyword"].forEach(id => {
      $(id).value = "";
    });

    selectedCategory = "all";

    document.querySelectorAll("[data-category]").forEach(b =>
      b.classList.toggle("active", b.dataset.category === "all")
    );

    render();
  });

  $("prevMonth").onclick = () => {
    currentMonth.setMonth(currentMonth.getMonth() - 1);
    renderCalendar();
  };

  $("nextMonth").onclick = () => {
    currentMonth.setMonth(currentMonth.getMonth() + 1);
    renderCalendar();
  };
}

function initFontControls() {
  let size = Number(localStorage.getItem("exhibitionFontSize"));

  if (!Number.isFinite(size) || size < FONT_MIN || size > FONT_MAX) {
    size = FONT_DEFAULT;
  }

  function applyFont() {
    document.documentElement.style.setProperty(
      "--font-size",
      size + "px"
    );

    $("fontDown").disabled = size <= FONT_MIN;
    $("fontUp").disabled = size >= FONT_MAX;
    $("fontReset").disabled = size === FONT_DEFAULT;

    localStorage.setItem("exhibitionFontSize", size);
  }

  $("fontDown").onclick = () => {
    size = Math.max(FONT_MIN, size - 1);
    applyFont();
  };

  $("fontUp").onclick = () => {
    size = Math.min(FONT_MAX, size + 1);
    applyFont();
  };

  $("fontReset").onclick = () => {
    size = FONT_DEFAULT;
    applyFont();
  };

  applyFont();
}

function getFiltered() {
  const region = $("region").value;
  const country = $("country").value;
  const year = $("year").value;
  const keyword = $("keyword").value.toLowerCase().trim();

  return exhibitions.filter(x => {
    const text = [
      x.title,
      x.title_zh,
      x.country,
      x.city,
      x.venue,
      x.category_label
    ].join(" ").toLowerCase();

    return (!region || x.region === region) &&
      (!country || x.country === country) &&
      (!year || String(x.year) === year) &&
      (selectedCategory === "all" ||
        x.category === selectedCategory) &&
      (!keyword || text.includes(keyword));
  });
}

function render() {
  const items = getFiltered();

  $("resultCount").textContent = `找到 ${items.length} 筆展覽`;

  $("cards").innerHTML = items.length
    ? items.map(createCard).join("")
    : "<p>目前沒有符合條件的展覽。</p>";

  renderCalendar();
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function createCard(x) {
  const link = x.official_url
    ? `<a href="${escapeHTML(x.official_url)}"
         target="_blank" rel="noopener noreferrer">
         官方網站 ↗
       </a>`
    : "<span>官方網址待確認</span>";

  return `
    <article class="card">
      <span class="tag">${escapeHTML(x.category_label)}</span>

      <h3>${escapeHTML(x.title_zh || x.title)}</h3>

      ${x.title_zh && x.title_zh !== x.title
        ? `<p>${escapeHTML(x.title)}</p>` : ""}

      <p>國家：${escapeHTML(x.country || "待確認")}</p>
      <p>城市：${escapeHTML(x.city || "待確認")}</p>
      <p>日期：${escapeHTML(x.start_date || "待確認")}
        ${x.end_date ? " 至 " + escapeHTML(x.end_date) : ""}
      </p>
      <p>場館：${escapeHTML(x.venue || "待確認")}</p>
      <p>地區：${escapeHTML(x.region || "")}</p>

      ${link}
    </article>
  `;
}

function renderCalendar() {
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();

  $("monthLabel").textContent = `${year} 年 ${month + 1} 月`;

  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());

  const names = ["日", "一", "二", "三", "四", "五", "六"];

  let html = names.map(x =>
    `<div class="day-name">${x}</div>`
  ).join("");

  for (let i = 0; i < 42; i++) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);

    const iso = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")
    ].join("-");

    const events = getFiltered().filter(x =>
      x.start_date && x.end_date &&
      x.start_date <= iso && x.end_date >= iso
    );

    html += `
      <div class="day">
        <strong>${date.getDate()}</strong>
        ${events.slice(0, 2).map(x =>
          `<span class="event">
            ${escapeHTML(x.title_zh || x.title)}
          </span>`
        ).join("")}
      </div>
    `;
  }

  $("calendar").innerHTML = html;
}

loadData();
