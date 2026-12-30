const DATA_URL = "data/exhibitions.json";

let exhibitions = [];

const elements = {
  region: document.getElementById("regionFilter"),
  country: document.getElementById("countryFilter"),
  year: document.getElementById("yearFilter"),
  category: document.getElementById("categoryFilter"),
  keyword: document.getElementById("keywordFilter"),
  list: document.getElementById("exhibitionList"),
  resultCount: document.getElementById("resultCount"),
  totalCount: document.getElementById("totalCount"),
  domesticCount: document.getElementById("domesticCount"),
  internationalCount: document.getElementById("internationalCount"),
  countryCount: document.getElementById("countryCount"),
  status: document.getElementById("dataStatus"),
  calendar: document.getElementById("annualCalendar"),
  calendarYear: document.getElementById("calendarYear")
};

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function validDate(value) {
  if (!value) return null;

  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getYear(item) {
  const date = validDate(item.start_date);
  return date ? String(date.getFullYear()) : "";
}

function formatDate(item) {
  if (!item.start_date) return "日期待確認";

  const start = item.start_date;
  const end = item.end_date;

  if (end && end !== start) {
    return `${start} ～ ${end}`;
  }

  return start;
}

function getLocation(item) {
  return [
    item.city || "城市待確認",
    item.venue || "場館待確認"
  ].join("｜");
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") {
      return url.href;
    }
  } catch {
    return "";
  }

  return "";
}

function populateFilters() {
  const countries = [...new Set(
    exhibitions.map(item => item.country).filter(Boolean)
  )].sort((a, b) => a.localeCompare(b, "zh-Hant"));

  const years = [...new Set(
    exhibitions.map(getYear).filter(Boolean)
  )].sort((a, b) => Number(b) - Number(a));

  elements.country.innerHTML =
    '<option value="">全部國家／地區</option>' +
    countries.map(country =>
      `<option value="${escapeHTML(country)}">${escapeHTML(country)}</option>`
    ).join("");

  elements.year.innerHTML =
    '<option value="">全部年份</option>' +
    years.map(year =>
      `<option value="${escapeHTML(year)}">${escapeHTML(year)}</option>`
    ).join("");

  elements.calendarYear.innerHTML =
    years.map(year =>
      `<option value="${escapeHTML(year)}">${escapeHTML(year)} 年</option>`
    ).join("");

  if (years.length) {
    const currentYear = String(new Date().getFullYear());
    elements.calendarYear.value = years.includes(currentYear)
      ? currentYear
      : years[0];
  }
}

function updateStats() {
  elements.totalCount.textContent = exhibitions.length;

  elements.domesticCount.textContent = exhibitions.filter(
    item => item.region === "國內"
  ).length;

  elements.internationalCount.textContent = exhibitions.filter(
    item => item.region === "國外"
  ).length;

  elements.countryCount.textContent = new Set(
    exhibitions.map(item => item.country).filter(Boolean)
  ).size;
}

function getFilteredExhibitions() {
  const region = elements.region.value;
  const country = elements.country.value;
  const year = elements.year.value;
  const category = elements.category.value;
  const keyword = elements.keyword.value.trim().toLowerCase();

  return exhibitions.filter(item => {
    if (region && item.region !== region) return false;
    if (country && item.country !== country) return false;
    if (year && getYear(item) !== year) return false;
    if (category && item.category !== category) return false;

    if (keyword) {
      const text = [
        item.name,
        item.name_zh,
        item.country,
        item.city,
        item.venue,
        item.category
      ].join(" ").toLowerCase();

      if (!text.includes(keyword)) return false;
    }

    return true;
  }).sort((a, b) => {
    return (a.start_date || "9999-12-31")
      .localeCompare(b.start_date || "9999-12-31");
  });
}

function renderExhibitions() {
  const filtered = getFilteredExhibitions();

  elements.resultCount.textContent = `目前顯示 ${filtered.length} 筆展覽`;

  if (!filtered.length) {
    elements.list.innerHTML =
      '<p class="empty-state">找不到符合條件的展覽資料。可以更改篩選條件，或等待下一次資料更新。</p>';
    return;
  }

  elements.list.innerHTML = filtered.map(item => {
    const officialUrl = safeUrl(item.official_url);
    const sourceUrl = safeUrl(item.source_url);
    const linkUrl = officialUrl || sourceUrl;

    const linkText = officialUrl
      ? "官方網站 ↗"
      : sourceUrl
        ? "查看資料來源 ↗"
        : "官方網址待確認";

    const title = item.name_zh || item.name || "展覽名稱待確認";
    const originalName = item.name && item.name !== title
      ? `<small>${escapeHTML(item.name)}</small>`
      : "";

    const verification = item.country_source === "文字辨識"
      ? "國家：文字辨識"
      : "國家：依搜尋地區推定";

    return `
      <article class="exhibition-card">
        <div class="card-top">
          <span class="tag">${escapeHTML(item.category || "其他")}</span>
          <span class="tag ${item.region === "國外" ? "foreign" : ""}">
            ${escapeHTML(item.region || "地區待確認")}
          </span>
        </div>

        <h3>
          ${escapeHTML(title)}
          ${originalName}
        </h3>

        <div class="card-details">
          <div><strong>日期：</strong>${escapeHTML(formatDate(item))}</div>
          <div><strong>國家／地區：</strong>${escapeHTML(item.country || "待確認")}</div>
          <div><strong>城市：</strong>${escapeHTML(item.city || "待確認")}</div>
          <div><strong>展覽場館：</strong>${escapeHTML(item.venue || "待確認")}</div>
        </div>

        ${
          linkUrl
            ? `<a class="card-link" href="${escapeHTML(linkUrl)}"
                target="_blank" rel="noopener noreferrer">
                ${linkText}
              </a>`
            : `<span class="card-link">官方網址待確認</span>`
        }

        <div class="source-note">
          ${escapeHTML(verification)}
        </div>
      </article>
    `;
  }).join("");
}

function renderCalendar() {
  const year = elements.calendarYear.value;

  if (!year) {
    elements.calendar.innerHTML =
      '<p class="empty-state">目前沒有可顯示的年份。</p>';
    return;
  }

  const items = exhibitions
    .filter(item => getYear(item) === year)
    .sort((a, b) => a.start_date.localeCompare(b.start_date));

  if (!items.length) {
    elements.calendar.innerHTML =
      '<p class="empty-state">這個年份目前沒有已整理的展覽日期。</p>';
    return;
  }

  const months = {};

  items.forEach(item => {
    const date = validDate(item.start_date);
    if (!date) return;

    const month = date.getMonth() + 1;

    if (!months[month]) months[month] = [];
    months[month].push(item);
  });

  elements.calendar.innerHTML = Object.keys(months)
    .sort((a, b) => Number(a) - Number(b))
    .map(month => {
      const rows = months[month].map(item => {
        const url = safeUrl(item.official_url) || safeUrl(item.source_url);
        const title = item.name_zh || item.name || "展覽名稱待確認";

        return `
          <div class="calendar-item">
            <span class="calendar-date">${escapeHTML(formatDate(item))}</span>
            ${
              url
                ? `<a href="${escapeHTML(url)}" target="_blank"
                    rel="noopener noreferrer">${escapeHTML(title)}</a>`
                : escapeHTML(title)
            }
            <span>｜${escapeHTML(item.country || "國家待確認")}・${escapeHTML(item.city || "城市待確認")}</span>
          </div>
        `;
      }).join("");

      return `
        <section class="month-group">
          <h3>${month} 月</h3>
          ${rows}
        </section>
      `;
    }).join("");
}

function resetFilters() {
  elements.region.value = "";
  elements.country.value = "";
  elements.year.value = "";
  elements.category.value = "";
  elements.keyword.value = "";
  renderExhibitions();
}

function setupFontControls() {
  const root = document.documentElement;
  const savedSize = Number(localStorage.getItem("exhibitionFontSize"));

  let fontSize = Number.isFinite(savedSize) && savedSize >= 13 && savedSize <= 22
    ? savedSize
    : 16;

  function applyFontSize() {
    root.style.setProperty("--font-size", `${fontSize}px`);
    localStorage.setItem("exhibitionFontSize", String(fontSize));
  }

  document.getElementById("fontDown").addEventListener("click", () => {
    fontSize = Math.max(13, fontSize - 1);
    applyFontSize();
  });

  document.getElementById("fontReset").addEventListener("click", () => {
    fontSize = 16;
    applyFontSize();
  });

  document.getElementById("fontUp").addEventListener("click", () => {
    fontSize = Math.min(22, fontSize + 1);
    applyFontSize();
  });

  applyFontSize();
}

async function loadExhibitions() {
  try {
    const response = await fetch(`${DATA_URL}?v=${Date.now()}`);

    if (!response.ok) {
      throw new Error(`資料讀取失敗：HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error("展覽資料格式錯誤，預期應為陣列。");
    }

    exhibitions = data;

    populateFilters();
    updateStats();
    renderExhibitions();
    renderCalendar();

    elements.status.textContent = `資料載入完成，共 ${exhibitions.length} 筆`;
  } catch (error) {
    console.error(error);
    elements.status.textContent = "資料載入失敗，請稍後再試。";
    elements.list.innerHTML =
      '<p class="empty-state">無法讀取展覽資料。請確認 data/exhibitions.json 是否存在，以及 JSON 格式是否正確。</p>';
  }
}

[
  elements.region,
  elements.country,
  elements.year,
  elements.category
].forEach(element => {
  element.addEventListener("change", renderExhibitions);
});

elements.keyword.addEventListener("input", renderExhibitions);
elements.calendarYear.addEventListener("change", renderCalendar);

document.getElementById("resetFilters")
  .addEventListener("click", resetFilters);

setupFontControls();
loadExhibitions();
