// ==========================================
// 1. Адреса API и стартовые города
// ==========================================
const FORECAST_API = "https://api.open-meteo.com/v1/forecast";
const GEOCODING_API = "https://geocoding-api.open-meteo.com/v1/search";
const REVERSE_GEO_API = "https://api.bigdatacloud.net/data/reverse-geocode-client";

const DEFAULT_CITY = {
  name: "Бишкек",
  country: "Кыргызстан",
  lat: 42.8746,
  lon: 74.5698
};

const DEFAULT_FAVORITES = [
  { name: "Бишкек", country: "Кыргызстан", lat: 42.8746, lon: 74.5698 },
  { name: "Алматы", country: "Казахстан", lat: 43.2389, lon: 76.8897 },
  { name: "Стамбул", country: "Турция", lat: 41.0082, lon: 28.9784 }
];

// ==========================================
// 2. DOM-элементы
// ==========================================
const searchForm = document.getElementById("searchForm");
const citySearchInput = document.getElementById("citySearchInput");
const suggestionsDropdown = document.getElementById("suggestionsDropdown");
const locateBtn = document.getElementById("locateBtn");
const statusBanner = document.getElementById("statusBanner");

const favoritesList = document.getElementById("favoritesList");
const favToggleBtn = document.getElementById("favToggleBtn");
const favBtnText = document.getElementById("favBtnText");

const cityNameEl = document.getElementById("cityName");
const cityCountryEl = document.getElementById("cityCountry");
const weatherConditionBadge = document.getElementById("weatherConditionBadge");
const heroWeatherIcon = document.getElementById("heroWeatherIcon");
const currentTempEl = document.getElementById("currentTemp");
const feelsLikeEl = document.getElementById("feelsLike");
const windValueEl = document.getElementById("windValue");
const humidityValueEl = document.getElementById("humidityValue");
const precipValueEl = document.getElementById("precipValue");
const minMaxValueEl = document.getElementById("minMaxValue");

const tabForecastBtn = document.getElementById("tabForecastBtn");
const tabOutfitBtn = document.getElementById("tabOutfitBtn");
const panelForecast = document.getElementById("panelForecast");
const panelOutfit = document.getElementById("panelOutfit");

const hourlyListEl = document.getElementById("hourlyList");
const dailyListEl = document.getElementById("dailyList");

const outfitMoodIcon = document.getElementById("outfitMoodIcon");
const outfitTempTag = document.getElementById("outfitTempTag");
const outfitHeadline = document.getElementById("outfitHeadline");
const outfitAdvice = document.getElementById("outfitAdvice");
const outfitCardsList = document.getElementById("outfitCardsList");
const outfitChecklist = document.getElementById("outfitChecklist");

const unitToggleBtn = document.getElementById("unitToggleBtn");
const themeToggleBtn = document.getElementById("themeToggleBtn");
const themeIcon = document.getElementById("themeIcon");
const themeLabel = document.getElementById("themeLabel");

// ==========================================
// 3. Состояние приложения
// ==========================================
let currentCity = loadStorage("emir_weather_city", DEFAULT_CITY);
let favorites = loadStorage("emir_weather_favorites", DEFAULT_FAVORITES);
let unit = loadStorage("emir_weather_unit", "C");
let lastWeatherData = null;
let suggestTimer = null;
let statusTimer = null;

function loadStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function isSameCity(a, b) {
  if (!a || !b) return false;
  return Math.abs(a.lat - b.lat) < 0.05 && Math.abs(a.lon - b.lon) < 0.05;
}

function formatTemp(celsius) {
  const val = unit === "F" ? Math.round((celsius * 9) / 5 + 32) : Math.round(celsius);
  return `${val}°`;
}

function showStatus(message, autoHideMs = 4200) {
  clearTimeout(statusTimer);
  if (!message) {
    statusBanner.classList.add("hidden");
    return;
  }
  statusBanner.textContent = message;
  statusBanner.classList.remove("hidden");
  if (autoHideMs > 0) {
    statusTimer = setTimeout(() => statusBanner.classList.add("hidden"), autoHideMs);
  }
}

// ==========================================
// 4. Расшифровка кодов погоды WMO
// ==========================================
function getWeatherInfo(code, isDay = 1) {
  if (code === 0) {
    return { label: isDay ? "Ясно" : "Ясная ночь", icon: isDay ? "☀️" : "🌙", type: "clear" };
  }
  if (code === 1 || code === 2) {
    return { label: "Переменная облачность", icon: isDay ? "⛅" : "☁️", type: "partly" };
  }
  if (code === 3) {
    return { label: "Пасмурно", icon: "☁️", type: "cloudy" };
  }
  if (code >= 45 && code <= 48) {
    return { label: "Туман", icon: "🌫️", type: "fog" };
  }
  if (code >= 51 && code <= 57) {
    return { label: "Морось", icon: "🌦️", type: "rain" };
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: "Дождь", icon: "🌧️", type: "rain" };
  }
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) {
    return { label: "Снег", icon: "❄️", type: "snow" };
  }
  if (code >= 95) {
    return { label: "Гроза", icon: "⛈️", type: "storm" };
  }
  return { label: "Облачно", icon: "⛅", type: "cloudy" };
}

// ==========================================
// 5. Запросы к API (Open-Meteo + Геокодинг)
// ==========================================
async function fetchWeatherForCity(cityObj) {
  currentCity = cityObj;
  saveStorage("emir_weather_city", currentCity);
  renderFavorites();

  weatherConditionBadge.textContent = "Обновление...";

  const params = new URLSearchParams({
    latitude: cityObj.lat,
    longitude: cityObj.lon,
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,is_day",
    hourly: "temperature_2m,weather_code",
    daily: "weather_code,temperature_2m_max,temperature_2m_min",
    timezone: "auto"
  });

  try {
    const response = await fetch(`${FORECAST_API}?${params.toString()}`);
    if (!response.ok) {
      throw new Error(`Ошибка API: ${response.status}`);
    }
    const data = await response.json();
    lastWeatherData = data;
    renderAllWeather(data);
  } catch (error) {
    console.error("Не удалось загрузить прогноз:", error);
    showStatus("Нет ответа от сервера погоды. Показаны демонстрационные данные.");
    lastWeatherData = buildFallbackWeather();
    renderAllWeather(lastWeatherData);
  }
}

async function searchCitiesByName(query) {
  const params = new URLSearchParams({
    name: query,
    count: "5",
    language: "ru",
    format: "json"
  });
  const response = await fetch(`${GEOCODING_API}?${params.toString()}`);
  if (!response.ok) throw new Error("Ошибка поиска города");
  const data = await response.json();
  return (data.results || []).map(item => ({
    name: item.name,
    country: item.country || item.admin1 || "",
    lat: item.latitude,
    lon: item.longitude
  }));
}

// Определение города по текущей геолокации пользователя
function detectCurrentLocation() {
  if (!("geolocation" in navigator)) {
    showStatus("Геолокация не поддерживается вашим браузером.");
    return;
  }

  showStatus("Определяем ваше местоположение...", 0);
  locateBtn.disabled = true;

  navigator.geolocation.getCurrentPosition(
    async position => {
      const lat = Number(position.coords.latitude.toFixed(4));
      const lon = Number(position.coords.longitude.toFixed(4));
      let cityName = "Моя локация";
      let countryName = `${lat}, ${lon}`;

      try {
        const revParams = new URLSearchParams({
          latitude: lat,
          longitude: lon,
          localityLanguage: "ru"
        });
        const res = await fetch(`${REVERSE_GEO_API}?${revParams.toString()}`);
        if (res.ok) {
          const geo = await res.json();
          cityName = geo.city || geo.locality || geo.principalSubdivision || "Моя локация";
          countryName = geo.countryName || "";
        }
      } catch {
        // Если обратный геокодинг недоступен, используем координаты
      }

      locateBtn.disabled = false;
      showStatus(`Локация определена: ${cityName}`);
      fetchWeatherForCity({ name: cityName, country: countryName, lat, lon });
    },
    err => {
      locateBtn.disabled = false;
      const msg =
        err.code === 1
          ? "Доступ к геолокации запрещён. Разрешите доступ в браузере."
          : "Не удалось определить текущую локацию.";
      showStatus(msg);
    },
    { enableHighAccuracy: false, timeout: 10000 }
  );
}

// ==========================================
// 6. Отрисовка прогноза погоды
// ==========================================
function renderAllWeather(data) {
  const cur = data.current;
  const daily = data.daily;
  const info = getWeatherInfo(cur.weather_code, cur.is_day);

  cityNameEl.textContent = currentCity.name;
  cityCountryEl.textContent = currentCity.country
    ? `${currentCity.country} • Актуальный прогноз`
    : "Актуальный прогноз";

  weatherConditionBadge.textContent = info.label;
  heroWeatherIcon.textContent = info.icon;
  currentTempEl.textContent = formatTemp(cur.temperature_2m);
  feelsLikeEl.textContent = `Ощущается как ${formatTemp(cur.apparent_temperature)}`;

  windValueEl.textContent = `${Math.round(cur.wind_speed_10m)} км/ч`;
  humidityValueEl.textContent = `${cur.relative_humidity_2m}%`;
  precipValueEl.textContent = `${cur.precipitation} мм`;

  const minToday = daily.temperature_2m_min[0];
  const maxToday = daily.temperature_2m_max[0];
  minMaxValueEl.textContent = `${formatTemp(minToday)} / ${formatTemp(maxToday)}`;

  renderHourly(data.hourly, cur.time);
  renderDaily(daily);
  renderOutfitRecommendations(cur, info);
  updateFavButtonState();
}

function renderHourly(hourly, currentIsoTime) {
  let startIdx = hourly.time.findIndex(t => t >= currentIsoTime);
  if (startIdx < 0) startIdx = 0;

  const sliceCount = 12;
  const itemsHtml = [];

  for (let i = startIdx; i < Math.min(startIdx + sliceCount, hourly.time.length); i++) {
    const rawTime = hourly.time[i];
    const timePart = rawTime.split("T")[1] || "00:00";
    const isNow = i === startIdx;
    const hourNum = Number(timePart.split(":")[0]);
    const isDayHour = hourNum >= 6 && hourNum <= 20 ? 1 : 0;
    const info = getWeatherInfo(hourly.weather_code[i], isDayHour);

    itemsHtml.push(`
      <div class="hour-item ${isNow ? "now" : ""}">
        <span class="hour-time">${isNow ? "Сейчас" : timePart}</span>
        <span class="hour-icon">${info.icon}</span>
        <span class="hour-temp">${formatTemp(hourly.temperature_2m[i])}</span>
      </div>
    `);
  }

  hourlyListEl.innerHTML = itemsHtml.join("");
}

function renderDaily(daily) {
  const formatter = new Intl.DateTimeFormat("ru-RU", { weekday: "short", day: "numeric", month: "short" });
  const rows = daily.time.map((dateStr, idx) => {
    const dateObj = new Date(dateStr + "T12:00:00");
    let dayLabel = idx === 0 ? "Сегодня" : idx === 1 ? "Завтра" : formatter.format(dateObj);
    dayLabel = dayLabel.charAt(0).toUpperCase() + dayLabel.slice(1);

    const info = getWeatherInfo(daily.weather_code[idx], 1);
    return `
      <div class="day-row">
        <span class="day-name">${dayLabel}</span>
        <div class="day-condition">
          <span class="day-icon">${info.icon}</span>
          <span>${info.label}</span>
        </div>
        <div class="day-temps">
          <span class="day-min">${formatTemp(daily.temperature_2m_min[idx])}</span>
          <span>—</span>
          <span class="day-max">${formatTemp(daily.temperature_2m_max[idx])}</span>
        </div>
      </div>
    `;
  });

  dailyListEl.innerHTML = rows.join("");
}

// ==========================================
// 7. Умный подбор одежды («Что надеть»)
// ==========================================
function renderOutfitRecommendations(current, weatherInfo) {
  const feels = current.apparent_temperature;
  const wind = current.wind_speed_10m;
  const isRain = weatherInfo.type === "rain" || weatherInfo.type === "storm" || current.precipitation > 0.3;
  const isSnow = weatherInfo.type === "snow";
  const isSunny = weatherInfo.type === "clear" && current.is_day === 1;
  const isWindy = wind >= 20;

  let plan;

  if (feels <= -8) {
    plan = {
      icon: "🧣",
      tag: "Сильный мороз",
      headline: "Максимальное утепление в несколько слоёв",
      advice: "На улице морозно. Используйте принцип трёх слоёв, чтобы сохранить тепло и защититься от ветра.",
      top: { emoji: "🧥", title: "Тёплый пуховик и термобельё", desc: "Базовое термобельё, плотный флис или шерстяной свитер и длинный зимний пуховик." },
      bottom: { emoji: "🥾", title: "Утеплённые брюки и зимние ботинки", desc: "Плотные штаны с подкладкой и обувь на толстой нескользящей подошве с тёплыми носками." },
      acc: { emoji: "🧤", title: "Шапка, шарф и утеплённые варежки", desc: "Обязательно закройте шею и уши, используйте защитный крем от холода." }
    };
  } else if (feels <= 2) {
    plan = {
      icon: "🧥",
      tag: "Холодная погода",
      headline: "Зимняя куртка или тёплое пальто",
      advice: "Температура около нуля — легко переохладиться, особенно при ветре или высокой влажности.",
      top: { emoji: "🧥", title: "Зимняя куртка + свитер / худи", desc: "Утеплённая куртка или шерстяное пальто поверх тёплого трикотажного слоя." },
      bottom: { emoji: "👢", title: "Плотные джинсы и закрытые ботинки", desc: isSnow || isRain ? "Непромокаемые ботинки с протектором от слякоти." : "Утеплённые ботинки или кожаные челси." },
      acc: { emoji: "🧶", title: "Тёплая шапка и перчатки", desc: "Шарф и перчатки сделают прогулку намного комфортнее." }
    };
  } else if (feels <= 11) {
    plan = {
      icon: "🧥",
      tag: "Прохладно",
      headline: "Демисезонная куртка или тренч",
      advice: "Свежая погода: лучше надеть верхнюю одежду, которую удобно расстегнуть в помещении.",
      top: { emoji: "🧥", title: "Ветровка, тренч или лёгкая куртка", desc: "Под низ отлично подойдёт лонгслив, рубашка или лёгкий джемпер." },
      bottom: { emoji: "👖", title: "Джинсы или чиносы + кроссовки", desc: isRain ? "Выбирайте кожаные кроссовки или ботинки с защитой от воды." : "Повседневные брюки и закрытые кроссовки." },
      acc: { emoji: "🧣", title: "Лёгкий шарф или шапка-бини", desc: "Пригодится вечером или при порывах прохладного ветра." }
    };
  } else if (feels <= 18) {
    plan = {
      icon: "👕",
      tag: "Умеренно тепло",
      headline: "Худи, кардиган или джинсовка",
      advice: "Приятная температура для прогулок, но лёгкий второй слой точно не помешает.",
      top: { emoji: "👚", title: "Футболка + худи / лёгкая куртка", desc: "Многослойность позволит легко адаптироваться, если выглянет солнце или похолодает." },
      bottom: { emoji: "👟", title: "Брюки, джинсы и лёгкие кеды", desc: "Комфортная повседневная обувь из дышащих материалов." },
      acc: { emoji: "🎒", title: "Минимум лишнего", desc: isRain ? "Положите складной зонт в рюкзак или сумку." : "Лёгкие аксессуары по вкусу." }
    };
  } else if (feels <= 25) {
    plan = {
      icon: "🌤️",
      tag: "Комфортное тепло",
      headline: "Футболка, рубашка и лёгкие брюки",
      advice: "На улице по-летнему комфортно. Подойдёт свободная одежда из натуральных тканей.",
      top: { emoji: "👕", title: "Хлопковая футболка или рубашка", desc: "Дышащие ткани (хлопок, вискоза, тонкий деним). На вечер можно взять тонкую накидку." },
      bottom: { emoji: "👟", title: "Лёгкие брюки, юбка или шорты", desc: "Лёгкие текстильные кроссовки, лоферы или открытая обувь." },
      acc: { emoji: "🕶️", title: "Солнцезащитные очки", desc: "Защитят глаза при ярком дневном свете." }
    };
  } else {
    plan = {
      icon: "☀️",
      tag: "Жаркая погода",
      headline: "Максимум лёгкости и защита от солнца",
      advice: "Высокая температура: выбирайте светлые оттенки и свободный крой, избегайте синтетики.",
      top: { emoji: "👕", title: "Светлая одежда из льна или хлопка", desc: "Свободная майка, льняная рубашка или лёгкое летнее платье." },
      bottom: { emoji: "🩴", title: "Шорты и максимально открытая обувь", desc: "Сандалии, эспадрильи или ультралёгкие сетчатые кроссовки." },
      acc: { emoji: "🧢", title: "Кепка / панама и очки с UV-фильтром", desc: "Головной убор обязателен для защиты от перегрева на солнце." }
    };
  }

  outfitMoodIcon.textContent = plan.icon;
  outfitTempTag.textContent = `${plan.tag} • Ощущается ${formatTemp(feels)}`;
  outfitHeadline.textContent = plan.headline;
  outfitAdvice.textContent = plan.advice;

  const layers = [
    { category: "Верх и слои", ...plan.top },
    { category: "Низ и обувь", ...plan.bottom },
    { category: "Аксессуары", ...plan.acc }
  ];

  outfitCardsList.innerHTML = layers
    .map(
      layer => `
      <article class="outfit-layer-card">
        <div class="layer-top">
          <div class="layer-emoji">${layer.emoji}</div>
          <span class="layer-category">${layer.category}</span>
        </div>
        <h3 class="layer-title">${layer.title}</h3>
        <p class="layer-desc">${layer.desc}</p>
      </article>
    `
    )
    .join("");

  // Чек-лист деталей по погоде
  const tips = [];
  if (isRain) tips.push("☂️ Обязательно возьмите зонт или дождевик");
  if (isSnow) tips.push("❄️ Обувь с нескользящей подошвой");
  if (isWindy) tips.push(`💨 Ветрено (${Math.round(wind)} км/ч) — плотная ветрозащита`);
  if (isSunny) tips.push("🕶️ Ясное небо — очки и SPF-защита");
  if (feels >= 25) tips.push("💧 Возьмите с собой бутылку воды");
  if (current.relative_humidity_2m >= 80 && feels <= 10) tips.push("🌫️ Высокая влажность усиливает ощущение прохлады");
  if (tips.length === 0) tips.push("✅ Спокойная погода без экстремальных условий");

  outfitChecklist.innerHTML = tips
    .map(tip => `<div class="check-pill">${tip}</div>`)
    .join("");
}

// ==========================================
// 8. Избранные города
// ==========================================
function updateFavButtonState() {
  const isFav = favorites.some(item => isSameCity(item, currentCity));
  favToggleBtn.classList.toggle("is-fav", isFav);
  favBtnText.textContent = isFav ? "В избранном" : "В избранное";
}

function renderFavorites() {
  updateFavButtonState();

  if (favorites.length === 0) {
    favoritesList.innerHTML = '<span class="fav-empty">Добавьте любимые города звёздочкой</span>';
    return;
  }

  favoritesList.innerHTML = favorites
    .map((item, index) => {
      const active = isSameCity(item, currentCity) ? "active" : "";
      return `
        <div class="fav-chip ${active}" data-index="${index}">
          <span>${item.name}</span>
          <button class="fav-chip-remove" data-remove="${index}" type="button" title="Удалить из избранного">×</button>
        </div>
      `;
    })
    .join("");
}

favToggleBtn.addEventListener("click", () => {
  const exists = favorites.some(item => isSameCity(item, currentCity));
  if (exists) {
    favorites = favorites.filter(item => !isSameCity(item, currentCity));
    showStatus(`Город ${currentCity.name} удалён из избранного`);
  } else {
    favorites.unshift({ ...currentCity });
    showStatus(`Город ${currentCity.name} добавлен в избранное`);
  }
  saveStorage("emir_weather_favorites", favorites);
  renderFavorites();
});

favoritesList.addEventListener("click", event => {
  const removeBtn = event.target.closest(".fav-chip-remove");
  if (removeBtn) {
    event.stopPropagation();
    const idx = Number(removeBtn.dataset.remove);
    favorites.splice(idx, 1);
    saveStorage("emir_weather_favorites", favorites);
    renderFavorites();
    return;
  }

  const chip = event.target.closest(".fav-chip");
  if (chip) {
    const idx = Number(chip.dataset.index);
    const chosen = favorites[idx];
    if (chosen) fetchWeatherForCity(chosen);
  }
});

// ==========================================
// 9. Поиск, вкладки, единицы и тема
// ==========================================
citySearchInput.addEventListener("input", () => {
  const query = citySearchInput.value.trim();
  clearTimeout(suggestTimer);

  if (query.length < 2) {
    suggestionsDropdown.classList.add("hidden");
    return;
  }

  suggestTimer = setTimeout(async () => {
    try {
      const results = await searchCitiesByName(query);
      if (results.length === 0) {
        suggestionsDropdown.classList.add("hidden");
        return;
      }

      suggestionsDropdown.innerHTML = results
        .map(
          (city, idx) => `
          <button class="suggestion-item" type="button" data-idx="${idx}">
            <span>${city.name}</span>
            <span class="suggestion-country">${city.country}</span>
          </button>
        `
        )
        .join("");
      suggestionsDropdown.dataset.results = JSON.stringify(results);
      suggestionsDropdown.classList.remove("hidden");
    } catch {
      suggestionsDropdown.classList.add("hidden");
    }
  }, 280);
});

suggestionsDropdown.addEventListener("click", event => {
  const btn = event.target.closest(".suggestion-item");
  if (!btn) return;
  const results = JSON.parse(suggestionsDropdown.dataset.results || "[]");
  const picked = results[Number(btn.dataset.idx)];
  if (picked) {
    citySearchInput.value = "";
    suggestionsDropdown.classList.add("hidden");
    fetchWeatherForCity(picked);
  }
});

document.addEventListener("click", event => {
  if (!event.target.closest(".search-input-wrap")) {
    suggestionsDropdown.classList.add("hidden");
  }
});

searchForm.addEventListener("submit", async event => {
  event.preventDefault();
  const query = citySearchInput.value.trim();
  if (!query) return;

  suggestionsDropdown.classList.add("hidden");
  try {
    const results = await searchCitiesByName(query);
    if (results.length === 0) {
      showStatus(`Город «${query}» не найден. Проверьте написание.`);
      return;
    }
    citySearchInput.value = "";
    fetchWeatherForCity(results[0]);
  } catch {
    showStatus("Ошибка при поиске города. Проверьте интернет.");
  }
});

locateBtn.addEventListener("click", detectCurrentLocation);

// Переключение вкладок: Прогноз / Что надеть
function switchTab(tabName) {
  const isOutfit = tabName === "outfit";
  tabForecastBtn.classList.toggle("active", !isOutfit);
  tabOutfitBtn.classList.toggle("active", isOutfit);
  panelForecast.classList.toggle("hidden", isOutfit);
  panelOutfit.classList.toggle("hidden", !isOutfit);
}

tabForecastBtn.addEventListener("click", () => switchTab("forecast"));
tabOutfitBtn.addEventListener("click", () => switchTab("outfit"));

// Переключение °C / °F
unitToggleBtn.textContent = `°${unit}`;
unitToggleBtn.addEventListener("click", () => {
  unit = unit === "C" ? "F" : "C";
  unitToggleBtn.textContent = `°${unit}`;
  saveStorage("emir_weather_unit", unit);
  if (lastWeatherData) renderAllWeather(lastWeatherData);
});

// Переключение темы (День — по умолчанию / Ночь)
const savedTheme = loadStorage("emir_weather_theme", "light");
applyTheme(savedTheme);

function applyTheme(theme) {
  const isDark = theme === "dark";
  if (isDark) {
    document.documentElement.setAttribute("data-theme", "dark");
    themeIcon.textContent = "☀️";
    themeLabel.textContent = "День";
  } else {
    document.documentElement.removeAttribute("data-theme");
    themeIcon.textContent = "🌙";
    themeLabel.textContent = "Ночь";
  }
}

themeToggleBtn.addEventListener("click", () => {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const next = isDark ? "light" : "dark";
  saveStorage("emir_weather_theme", next);
  applyTheme(next);
});

// Резервные данные для офлайн-режима
function buildFallbackWeather() {
  const now = new Date();
  const hourlyTime = [];
  const hourlyTemp = [];
  const hourlyCode = [];

  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getTime() + i * 3600 * 1000);
    const hh = String(d.getHours()).padStart(2, "0");
    hourlyTime.push(`2026-01-01T${hh}:00`);
    hourlyTemp.push(14 + Math.round(Math.sin(i / 2) * 3));
    hourlyCode.push(i % 3 === 0 ? 1 : 0);
  }

  const dailyTime = [];
  for (let d = 0; d < 7; d++) {
    const dayDate = new Date(now.getTime() + d * 86400 * 1000);
    dailyTime.push(dayDate.toISOString().slice(0, 10));
  }

  return {
    current: {
      time: hourlyTime[0],
      temperature_2m: 16,
      apparent_temperature: 15,
      relative_humidity_2m: 54,
      precipitation: 0,
      weather_code: 1,
      wind_speed_10m: 11,
      is_day: 1
    },
    hourly: {
      time: hourlyTime,
      temperature_2m: hourlyTemp,
      weather_code: hourlyCode
    },
    daily: {
      time: dailyTime,
      weather_code: [1, 0, 2, 61, 3, 1, 0],
      temperature_2m_max: [18, 20, 19, 15, 16, 19, 21],
      temperature_2m_min: [9, 10, 11, 8, 7, 9, 10]
    }
  };
}

// ==========================================
// 10. Старт приложения
// ==========================================
renderFavorites();
fetchWeatherForCity(currentCity);
