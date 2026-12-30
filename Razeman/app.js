/* ==========================================
   RAZE MAN
   PART 1: CORE FUNCTIONS & SECURITY
========================================== */


/* عناصر اصلی برنامه */

const $ = (id) => document.getElementById(id);

const STORAGE_KEY = "razeman_secure_data";


/* اطلاعات فعلی کاربر */

let userData = null;

let currentMonth = null;
let selectedCalendarDate = null;

let pickerTarget = null;
let pickerDate = null;


/* تاریخ امروز */

function today() {
  const d = new Date();

  d.setHours(0, 0, 0, 0);

  return d;
}


/* تبدیل تاریخ میلادی به تاریخ شمسی */

function getJalaliParts(date) {

  const formatter = new Intl.DateTimeFormat(
    "en-US-u-ca-persian",
    {
      year: "numeric",
      month: "numeric",
      day: "numeric"
    }
  );

  const parts = formatter.formatToParts(date);

  const result = {};

  parts.forEach(part => {
    if (part.type === "year") result.year = Number(part.value);
    if (part.type === "month") result.month = Number(part.value);
    if (part.type === "day") result.day = Number(part.value);
  });

  return result;
}


/* تبدیل اعداد انگلیسی به فارسی */

function faNumber(number) {

  return String(number).replace(
    /\d/g,
    digit => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]
  );

}


/* نام ماه‌های شمسی */

const persianMonths = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند"
];


/* نمایش تاریخ شمسی */

function formatJalali(date) {

  const p = getJalaliParts(date);

  return (
    faNumber(p.day) +
    " " +
    persianMonths[p.month - 1] +
    " " +
    faNumber(p.year)
  );

}


/* تبدیل تاریخ شمسی به میلادی */

function jalaliToGregorian(year, month, day) {

  const start = new Date(year + 621, 2, 15);

  start.setHours(0, 0, 0, 0);

  for (let i = -15; i <= 370; i++) {

    const candidate = new Date(start);

    candidate.setDate(start.getDate() + i);

    const p = getJalaliParts(candidate);

    if (
      p.year === year &&
      p.month === month &&
      p.day === day
    ) {
      return candidate;
    }

  }

  return null;

}


/* تبدیل تاریخ شمسی ذخیره‌شده به Date */

function parseJalali(value) {

  if (!value) return null;

  const parts = value.split("-").map(Number);

  if (parts.length !== 3) return null;

  return jalaliToGregorian(
    parts[0],
    parts[1],
    parts[2]
  );

}


/* ساخت رشته تاریخ شمسی برای ذخیره */

function jalaliString(date) {

  const p = getJalaliParts(date);

  return (
    p.year +
    "-" +
    String(p.month).padStart(2, "0") +
    "-" +
    String(p.day).padStart(2, "0")
  );

}


/* تعداد روزهای ماه شمسی */

function jalaliMonthLength(year, month) {

  if (month <= 6) return 31;

  if (month <= 11) return 30;

  const first = jalaliToGregorian(year, 12, 1);
  const next = jalaliToGregorian(year + 1, 1, 1);

  if (!first || !next) return 29;

  return Math.round(
    (next - first) / 86400000
  );

}


/* رمزگذاری اطلاعات با AES-GCM */

async function deriveKey(password, salt) {

  const encoder = new TextEncoder();

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt,
      iterations: 250000,
      hash: "SHA-256"
    },
    keyMaterial,
    {
      name: "AES-GCM",
      length: 256
    },
    false,
    ["encrypt", "decrypt"]
  );

}


/* ذخیره رمزنگاری‌شده */

async function secureSave(data, password) {

  const salt = crypto.getRandomValues(
    new Uint8Array(16)
  );

  const iv = crypto.getRandomValues(
    new Uint8Array(12)
  );

  const key = await deriveKey(password, salt);

  const encoded = new TextEncoder().encode(
    JSON.stringify(data)
  );

  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: iv
    },
    key,
    encoded
  );

  const toBase64 = (array) =>
    btoa(String.fromCharCode(...array));

  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      salt: toBase64(salt),
      iv: toBase64(iv),
      data: toBase64(new Uint8Array(encrypted))
    })
  );

}


/* بازیابی اطلاعات رمزنگاری‌شده */

async function secureLoad(password) {

  const stored = localStorage.getItem(STORAGE_KEY);

  if (!stored) return null;

  const record = JSON.parse(stored);

  const fromBase64 = (value) =>
    Uint8Array.from(atob(value), c => c.charCodeAt(0));

  const salt = fromBase64(record.salt);
  const iv = fromBase64(record.iv);
  const encrypted = fromBase64(record.data);

  const key = await deriveKey(password, salt);

  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: iv
    },
    key,
    encrypted
  );

  return JSON.parse(
    new TextDecoder().decode(decrypted)
  );

}/* ==========================================
   PART 2: SETUP, LOGIN & PERSIAN DATE PICKER
========================================== */


/* رمز فعال کاربر در حافظه برنامه */

let activePassword = null;


/* نمایش یک صفحه و مخفی کردن بقیه */

function showScreen(screenId) {

  ["setupScreen", "loginScreen", "mainScreen"].forEach(id => {
    $(id).classList.add("hidden");
  });

  $(screenId).classList.remove("hidden");

}


/* نمایش پیام کوتاه */

function showToast(message) {

  const toast = $("toast");

  toast.textContent = message;
  toast.classList.add("show");

  setTimeout(() => {
    toast.classList.remove("show");
  }, 2800);

}


/* ذخیره اطلاعات کاربر */

async function saveUserData() {

  if (!activePassword || !userData) return;

  await secureSave(userData, activePassword);

}


/* شروع برنامه */

function initializeApp() {

  const savedData = localStorage.getItem(STORAGE_KEY);

  if (savedData) {
    showScreen("loginScreen");
  } else {
    showScreen("setupScreen");
  }

}


/* ساخت حساب کاربری */

$("setupForm").addEventListener("submit", async function(event) {

  event.preventDefault();

  const name = $("userName").value.trim();

  const birthDate = $("birthDate").value;

  const lastPeriod = $("lastPeriod").value;

  const cycleLength = Number($("cycleLength").value);

  const periodLength = Number($("periodLength").value);

  const password = $("setupPassword").value;

  const confirmPassword = $("confirmPassword").value;

  const error = $("setupError");

  error.textContent = "";


  if (!name || !birthDate || !lastPeriod) {
    error.textContent = "لطفاً همه اطلاعات ضروری را وارد کن.";
    return;
  }

  if (password.length < 8) {
    error.textContent = "رمز عبور باید حداقل ۸ کاراکتر باشد.";
    return;
  }

  if (password !== confirmPassword) {
    error.textContent = "رمز عبور و تکرار آن یکسان نیستند.";
    return;
  }

  if (cycleLength < 15 || cycleLength > 60) {
    error.textContent = "طول چرخه باید بین ۱۵ تا ۶۰ روز باشد.";
    return;
  }

  if (periodLength < 1 || periodLength > 15) {
    error.textContent = "مدت پریود باید بین ۱ تا ۱۵ روز باشد.";
    return;
  }

  try {

    userData = {
      name,
      birthDate,
      lastPeriod,
      cycleLength,
      periodLength,
      theme: "ice",
      diary: []
    };

    activePassword = password;

    await saveUserData();

    $("setupPassword").value = "";
    $("confirmPassword").value = "";

    openMainApp();

  } catch (error) {

    console.error(error);

    errorMessage = "ساخت حساب انجام نشد. لطفاً برنامه را از طریق localhost اجرا کن.";

    $("setupError").textContent = errorMessage;

  }

});


/* ورود به حساب */

$("loginForm").addEventListener("submit", async function(event) {

  event.preventDefault();

  const password = $("loginPassword").value;

  $("loginError").textContent = "";

  try {

    const data = await secureLoad(password);

    if (!data) {
      $("loginError").textContent = "اطلاعات حساب پیدا نشد.";
      return;
    }

    userData = data;

    activePassword = password;

    $("loginPassword").value = "";

    openMainApp();

  } catch (error) {

    $("loginError").textContent = "رمز ورود اشتباه است.";

  }

});


/* باز کردن محیط اصلی برنامه */

function openMainApp() {

  showScreen("mainScreen");

  $("bottomNav").classList.remove("hidden");

  $("lockBtn").classList.remove("hidden");

  document.documentElement.dataset.theme = userData.theme || "ice";

  fillSettings();

  renderHome();

  renderCalendar();

  renderDiary();

}


/* قفل کردن برنامه */

$("lockBtn").addEventListener("click", function() {

  activePassword = null;

  userData = null;

  $("bottomNav").classList.add("hidden");

  $("lockBtn").classList.add("hidden");

  showScreen("loginScreen");

});


/* ==========================================
   PERSIAN DATE PICKER
========================================== */


/* ماه و سال فعلی انتخاب‌گر */

let pickerYear;
let pickerMonth;


/* باز کردن تقویم برای یک ورودی */

function openDatePicker(targetId) {

  pickerTarget = targetId;

  const existingDate = parseJalali($(targetId).dataset.date || "");

  const initialDate = existingDate || today();

  const parts = getJalaliParts(initialDate);

  pickerYear = parts.year;

  pickerMonth = parts.month;

  pickerDate = existingDate
    ? jalaliString(existingDate)
    : null;

  $("pickerTitle").textContent = "انتخاب تاریخ";

  $("dateModal").classList.remove("hidden");

  renderPicker();

}


/* ساخت تقویم انتخاب تاریخ */

function renderPicker() {

  $("pickerMonthTitle").textContent =
    persianMonths[pickerMonth - 1] +
    " " +
    faNumber(pickerYear);

  const grid = $("pickerGrid");

  grid.innerHTML = "";

  const firstDay = jalaliToGregorian(
    pickerYear,
    pickerMonth,
    1
  );

  if (!firstDay) return;

  const offset = (firstDay.getDay() + 1) % 7;

  const totalDays = jalaliMonthLength(
    pickerYear,
    pickerMonth
  );

  for (let i = 0; i < offset; i++) {

    const empty = document.createElement("div");

    empty.className = "calendar-day empty";

    grid.appendChild(empty);

  }

  for (let day = 1; day <= totalDays; day++) {

    const button = document.createElement("button");

    button.type = "button";

    button.className = "calendar-day";

    button.textContent = faNumber(day);

    const dateValue =
      pickerYear +
      "-" +
      String(pickerMonth).padStart(2, "0") +
      "-" +
      String(day).padStart(2, "0");

    if (dateValue === jalaliString(today())) {
      button.classList.add("today");
    }

    if (dateValue === pickerDate) {
      button.classList.add("selected");
    }

    button.addEventListener("click", function() {

      pickerDate = dateValue;

      renderPicker();

    });

    grid.appendChild(button);

  }

  $("confirmPicker").disabled = !pickerDate;

}


/* حرکت بین ماه‌ها */

function changePickerMonth(amount) {

  pickerMonth += amount;

  if (pickerMonth > 12) {
    pickerMonth = 1;
    pickerYear++;
  }

  if (pickerMonth < 1) {
    pickerMonth = 12;
    pickerYear--;
  }

  pickerDate = null;

  renderPicker();

}


/* دکمه‌های ماه قبل و بعد */

$("pickerPrev").addEventListener("click", function() {
  changePickerMonth(-1);
});

$("pickerNext").addEventListener("click", function() {
  changePickerMonth(1);
});


/* تأیید تاریخ انتخاب‌شده */

$("confirmPicker").addEventListener("click", function() {

  if (!pickerDate || !pickerTarget) return;

  const selectedDate = parseJalali(pickerDate);

  if (!selectedDate) return;

  $(pickerTarget).value = formatJalali(selectedDate);

  $(pickerTarget).dataset.date = pickerDate;

  $("dateModal").classList.add("hidden");

});


/* بستن تقویم */

function closeDatePicker() {

  $("dateModal").classList.add("hidden");

  pickerTarget = null;

  pickerDate = null;

}

$("closePicker").addEventListener("click", closeDatePicker);

$("cancelPicker").addEventListener("click", closeDatePicker);


/* اتصال دکمه‌های انتخاب تاریخ */

document.querySelectorAll("[data-picker]").forEach(button => {

  button.addEventListener("click", function() {

    openDatePicker(this.dataset.picker);

  });

});


/* شروع برنامه هنگام بارگذاری صفحه */

initializeApp();/* ==========================================
   PART 3: CYCLE CALCULATIONS & HOME
========================================== */


/* تبدیل تاریخ ذخیره‌شده به Date */

function getDate(value) {
  return parseJalali(value);
}


/* محاسبه اختلاف روز بین دو تاریخ */

function daysBetween(date1, date2) {

  const first = new Date(date1);
  const second = new Date(date2);

  first.setHours(0, 0, 0, 0);
  second.setHours(0, 0, 0, 0);

  return Math.round(
    (second - first) / 86400000
  );

}


/* محاسبه وضعیت چرخه */

function getCycleInfo() {

  const lastPeriod = getDate(userData.lastPeriod);

  const cycleLength = Number(userData.cycleLength);

  const periodLength = Number(userData.periodLength);

  const now = today();

  if (!lastPeriod || !cycleLength || !periodLength) {
    return null;
  }

  const elapsed = daysBetween(lastPeriod, now);

  const cycleDay = ((elapsed % cycleLength) + cycleLength) % cycleLength + 1;

  const nextPeriod = new Date(lastPeriod);

  nextPeriod.setDate(
    lastPeriod.getDate() +
    (Math.floor(elapsed / cycleLength) + 1) * cycleLength
  );

  const ovulationOffset = Math.max(0, cycleLength - 14);

  const ovulation = new Date(lastPeriod);

  ovulation.setDate(
    lastPeriod.getDate() +
    Math.floor(elapsed / cycleLength) * cycleLength +
    ovulationOffset
  );

  const period = cycleDay <= periodLength;

  const ovDay = Math.max(1, cycleLength - 14);

  const fertile = (
    cycleDay >= ovDay - 5 &&
    cycleDay <= ovDay
  );

  const ov = cycleDay === ovDay;

  let name = period
    ? "قاعدگی"
    : ov
      ? "تخمک‌گذاری تخمینی"
      : fertile
        ? "پنجره باروری تخمینی"
        : cycleDay <= ovDay
          ? "فولیکولی"
          : "لوتئال";

  const daysUntilNext = Math.max(
    0,
    daysBetween(now, nextPeriod)
  );

  return {
    cycleDay,
    nextPeriod,
    ovulation,
    daysUntilNext,
    period,
    fertile,
    ov,
    name,
    cycleLength,
    periodLength
  };

}


/* نمایش تاریخ در قالب کوتاه */

function shortDate(date) {

  const p = getJalaliParts(date);

  return (
    faNumber(p.day) +
    " " +
    persianMonths[p.month - 1]
  );

}


/* نمایش صفحه اصلی */

function renderHome() {

  if (!userData) return;

  const info = getCycleInfo();

  if (!info) return;

  $("greeting").textContent =
    "سلام " + userData.name + " 🌷";

  $("cycleDay").textContent =
    faNumber(info.cycleDay);

  $("phaseLabel").textContent =
    info.name;

  $("cycleTitle").textContent =
    "چرخه فعلی تو";

  $("nextPeriodLabel").textContent =
    "پریود بعدی: " + formatJalali(info.nextPeriod);

  $("statNext").textContent =
    faNumber(info.daysUntilNext) + " روز";

  $("statNextSub").textContent =
    shortDate(info.nextPeriod);

  $("statOvulation").textContent =
    shortDate(info.ovulation);

  $("statCycle").textContent =
    faNumber(info.cycleLength) + " روز";


  /* تغییر میزان پیشرفت حلقه چرخه */

  const progress = Math.min(
    100,
    (info.cycleDay / info.cycleLength) * 100
  );

  $("cycleRing").style.background =
    `conic-gradient(
      var(--primary) ${progress * 3.6}deg,
      var(--primary-light) ${progress * 3.6}deg
    )`;


  /* پیام روزانه */

  const messages = [
    "امروز کمی بیشتر به خودت توجه کن. ♡",
    "بدنت هر روز در حال تجربه تغییراته.",
    "با خودت مهربون باش؛ همین کافیه. 🌷",
    "به احساسات و نیازهای بدنت گوش بده."
  ];

  const messageIndex = new Date().getDate() % messages.length;

  $("homeMessage").textContent =
    messages[messageIndex];

}


/* ==========================================
   PART 3.1: NAVIGATION
========================================== */


/* تغییر صفحات برنامه */

function showView(viewId) {

  document.querySelectorAll(".view").forEach(view => {
    view.classList.add("hidden");
  });

  $(viewId).classList.remove("hidden");

  document.querySelectorAll(".bottom-nav button").forEach(button => {

    button.classList.toggle(
      "active",
      button.dataset.view === viewId
    );

  });

  if (viewId === "calendarView") {
    renderCalendar();
  }

  if (viewId === "diaryView") {
    renderDiary();
  }

}


/* اتصال منوی پایین */

document.querySelectorAll("[data-view]").forEach(button => {

  button.addEventListener("click", function() {

    showView(this.dataset.view);

  });

});


/* رفتن از صفحه خانه به دفترچه */

document.querySelectorAll("[data-go]").forEach(button => {

  button.addEventListener("click", function() {

    showView(this.dataset.go);

  });

});


/* ثبت سریع احساس */

document.querySelectorAll("[data-mood]").forEach(button => {

  button.addEventListener("click", async function() {

    if (!userData) return;

    const mood = this.dataset.mood;

    const date = jalaliString(today());

    const existing = userData.diary.find(
      entry => entry.date === date
    );

    if (existing) {
      existing.mood = mood;
    } else {
      userData.diary.push({
        date,
        mood,
        symptoms: [],
        note: ""
      });
    }

    await saveUserData();

    showToast("احساست ثبت شد 💜");

  });

});// =================================
// PART 4 - MAIN JALALI CYCLE CALENDAR
// =================================

function getMonthOffset(year, month) {
  const firstDay = jalaliToGregorian(year, month, 1);
  return (firstDay.getDay() + 1) % 7;
}

function changeCalendarMonth(amount) {
  if (!currentMonth) {
    const now = getJalaliParts(today());
    currentMonth = {
      year: now.year,
      month: now.month
    };
  }

  currentMonth.month += amount;

  if (currentMonth.month > 12) {
    currentMonth.month = 1;
    currentMonth.year++;
  }

  if (currentMonth.month < 1) {
    currentMonth.month = 12;
    currentMonth.year--;
  }

  renderCalendar();
}

function renderCalendar() {
  const grid = $("calendarGrid");
  if (!grid) return;

  if (!currentMonth) {
    const now = getJalaliParts(today());

    currentMonth = {
      year: now.year,
      month: now.month
    };
  }

  const year = currentMonth.year;
  const month = currentMonth.month;

  $("monthTitle").textContent =
    `${persianMonths[month - 1]} ${faNumber(year)}`;

  grid.innerHTML = "";

  const offset = getMonthOffset(year, month);
  const totalDays = jalaliMonthLength(year, month);

  const cycleLength = Number(userData.cycleLength);
  const periodLength = Number(userData.periodLength);
  const lastPeriod = getDate(userData.lastPeriod);

  const cycleDayOffset = cycleLength - 14;

  for (let i = 0; i < offset; i++) {
    const empty = document.createElement("div");
    empty.className = "calendar-day empty";
    grid.appendChild(empty);
  }

  for (let day = 1; day <= totalDays; day++) {

    const date = jalaliToGregorian(year, month, day);
    const dateString = jalaliString(date);

    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "calendar-day";

    cell.textContent = faNumber(day);

    const elapsed = daysBetween(lastPeriod, date);

    if (elapsed >= 0) {

      const cycleDay = (elapsed % cycleLength) + 1;

      if (cycleDay <= periodLength) {
        cell.classList.add("period");
      }

      const ovulationDay = cycleDayOffset + 1;

      if (
        cycleDay >= ovulationDay - 5 &&
        cycleDay <= ovulationDay
      ) {
        cell.classList.add("fertile");
      }

      if (cycleDay === ovulationDay) {
        cell.classList.add("ovulation");
      }
    }

    if (dateString === jalaliString(today())) {
      cell.classList.add("today");
    }

    if (dateString === selectedCalendarDate) {
      cell.classList.add("selected");
    }

    cell.addEventListener("click", () => {
      selectedCalendarDate = dateString;

      document.querySelectorAll(".calendar-day.selected")
        .forEach(item => item.classList.remove("selected"));

      cell.classList.add("selected");

      showSelectedCalendarDate(date, dateString);
    });

    grid.appendChild(cell);
  }

  if (!selectedCalendarDate) {
    selectedCalendarDate = jalaliString(today());
  }

  const selectedDate = getDate(selectedCalendarDate);

  if (selectedDate) {
    showSelectedCalendarDate(
      selectedDate,
      selectedCalendarDate
    );
  }
}

function showSelectedCalendarDate(date, dateString) {

  $("selectedDateTitle").textContent =
    formatJalali(date);

  const elapsed = daysBetween(
    getDate(userData.lastPeriod),
    date
  );

  const cycleLength = Number(userData.cycleLength);
  const periodLength = Number(userData.periodLength);

  let message = "برای این روز هنوز اطلاعاتی ثبت نشده است.";

  if (elapsed >= 0) {

    const cycleDay = (elapsed % cycleLength) + 1;
    const ovulationDay = cycleLength - 13;

    if (cycleDay <= periodLength) {
      message = "احتمالاً روز پریود است.";
    } else if (cycleDay === ovulationDay) {
      message = "روز تخمک‌گذاری تخمینی است.";
    } else if (
      cycleDay >= ovulationDay - 5 &&
      cycleDay < ovulationDay
    ) {
      message = "در بازه باروری تخمینی قرار دارد.";
    } else {
      message = `روز ${faNumber(cycleDay)} چرخه قاعدگی است.`;
    }
  }

  $("selectedDayText").textContent = message;

  const writeButton = $("writeSelectedDay");

  if (writeButton) {
    writeButton.onclick = () => {

      showView("diaryView");

      $("diaryDate").dataset.date = dateString;
      $("diaryDate").value = formatJalali(date);
    };
  }
}

$("prevMonth")?.addEventListener("click", () => {
  changeCalendarMonth(-1);
});

$("nextMonth")?.addEventListener("click", () => {
  changeCalendarMonth(1);
});// =================================
// PART 5 - DAILY DIARY
// =================================

function renderDiary() {
  const container = $("diaryEntries");
  if (!container) return;

  if (!Array.isArray(userData.diary)) {
    userData.diary = [];
  }

  container.innerHTML = "";

  if (userData.diary.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p>🌷</p>
        <h3>هنوز یادداشتی ثبت نکردی</h3>
        <span>از امروز مراقبت از حال خودت رو شروع کن.</span>
      </div>
    `;
    return;
  }

  const sortedEntries = [...userData.diary].sort(
    (a, b) => b.date.localeCompare(a.date)
  );

  sortedEntries.forEach(entry => {

    const card = document.createElement("div");
    card.className = "entry-card";

    const moodNames = {
      happy: "شاد و پرانرژی 😊",
      calm: "آرام 😌",
      neutral: "معمولی 🙂",
      sad: "غمگین 😔",
      anxious: "مضطرب 😟",
      tired: "خسته 😴"
    };

    const mood = moodNames[entry.mood] || "ثبت نشده";

    card.innerHTML = `
      <div class="entry-meta">
        <span>${formatJalali(getDate(entry.date))}</span>
        <span>${mood}</span>
      </div>

      <p class="entry-note"></p>

      <button
        type="button"
        class="delete-entry"
        data-date="${entry.date}">
        حذف یادداشت
      </button>
    `;

    card.querySelector(".entry-note").textContent =
      entry.note || "بدون یادداشت";

    container.appendChild(card);
  });

  container.querySelectorAll(".delete-entry").forEach(button => {

    button.addEventListener("click", async () => {

      const date = button.dataset.date;

      const confirmed = confirm(
        "از حذف این یادداشت مطمئنی؟"
      );

      if (!confirmed) return;

      userData.diary = userData.diary.filter(
        entry => entry.date !== date
      );

      await saveUserData();

      renderDiary();

      showToast("یادداشت حذف شد.");
    });
  });
}


// Set today's date as the default diary date
function initializeDiaryDate() {

  const field = $("diaryDate");

  if (!field || field.dataset.date) return;

  const date = jalaliString(today());

  field.dataset.date = date;
  field.value = formatJalali(getDate(date));
}


// Save a diary entry
$("diaryForm")?.addEventListener("submit", async event => {

  event.preventDefault();

  const date = $("diaryDate").dataset.date;
  const mood = $("diaryMood").value;
  const note = $("diaryNote").value.trim();

  if (!date) {
    showToast("لطفاً تاریخ را انتخاب کن.");
    return;
  }

  if (!mood && !note) {
    showToast("حداقل حال امروز یا یادداشتت را وارد کن.");
    return;
  }

  if (!Array.isArray(userData.diary)) {
    userData.diary = [];
  }

  const existingIndex = userData.diary.findIndex(
    entry => entry.date === date
  );

  const newEntry = {
    date,
    mood,
    note
  };

  if (existingIndex >= 0) {
    userData.diary[existingIndex] = newEntry;
  } else {
    userData.diary.push(newEntry);
  }

  try {

    await saveUserData();

    $("diaryNote").value = "";
    $("diaryMood").value = "";

    renderDiary();

    showToast("یادداشتت با موفقیت ذخیره شد 💜");

  } catch (error) {

    showToast("ذخیره یادداشت انجام نشد.");
  }
});


// Open date picker when diary date is clicked
$("diaryDate")?.addEventListener("click", () => {
  openDatePicker("diaryDate");
});


// Initialize diary
initializeDiaryDate();// =================================
// PART 6 - SETTINGS
// =================================

// Fill settings with saved user information

function fillSettings() {

  if (!userData) return;

  $("settingsName").value = userData.name || "";

  $("settingsBirth").value =
    userData.birthDate
      ? formatJalali(getDate(userData.birthDate))
      : "";

  $("settingsBirth").dataset.date =
    userData.birthDate || "";

  $("settingsLast").value =
    userData.lastPeriod
      ? formatJalali(getDate(userData.lastPeriod))
      : "";

  $("settingsLast").dataset.date =
    userData.lastPeriod || "";

  $("settingsCycle").value = userData.cycleLength || 28;

  $("settingsPeriod").value = userData.periodLength || 5;

  $("themeSelect").value =
    userData.theme || "ice";
}


// Open date picker in settings

$("settingsBirth")?.addEventListener("click", () => {
  openDatePicker("settingsBirth");
});

$("settingsLast")?.addEventListener("click", () => {
  openDatePicker("settingsLast");
});


// Save settings

$("settingsForm")?.addEventListener("submit", async event => {

  event.preventDefault();

  const name = $("settingsName").value.trim();

  const birthDate = $("settingsBirth").dataset.date;

  const lastPeriod = $("settingsLast").dataset.date;

  const cycleLength = Number($("settingsCycle").value);

  const periodLength = Number($("settingsPeriod").value);

  if (!name || !birthDate || !lastPeriod) {
    showToast("لطفاً تمام اطلاعات را تکمیل کن.");
    return;
  }

 const dateError = validateUserDates(
  birthDate,
  lastPeriod
);

if (dateError) {
  showToast(dateError);
  return;
}

const cycleError = validateCycle(
  cycleLength,
  periodLength
);

if (cycleError) {
  showToast(cycleError);
  return;
}

  userData.name = name;
  userData.birthDate = birthDate;
  userData.lastPeriod = lastPeriod;
  userData.cycleLength = cycleLength;
  userData.periodLength = periodLength;

  try {

    await saveUserData();

    renderHome();
    renderCalendar();

    showToast("تغییرات با موفقیت ذخیره شدند 💜");

  } catch (error) {

    showToast("ذخیره تغییرات انجام نشد.");

  }
});


// Change application theme

$("themeSelect")?.addEventListener("change", async event => {

  const theme = event.target.value;

  userData.theme = theme;

  document.documentElement.dataset.theme = theme;

  try {

    await saveUserData();

    showToast("رنگ برنامه تغییر کرد.");

  } catch (error) {

    showToast("ذخیره تم انجام نشد.");

  }
});


// Export user data

$("exportData")?.addEventListener("click", () => {

  const backup = {
    application: "Razeman",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: userData
  };

  const blob = new Blob(
    [JSON.stringify(backup, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;

  link.download = "razeman-backup.json";

  link.click();

  URL.revokeObjectURL(url);

  showToast("نسخه پشتیبان آماده شد.");
});


// Delete account and all saved information

$("deleteData")?.addEventListener("click", () => {

  const confirmed = confirm(
    "تمام اطلاعات، یادداشت‌ها و تنظیماتت برای همیشه پاک می‌شوند. مطمئنی؟"
  );

  if (!confirmed) return;

  const secondConfirm = confirm(
    "این کار قابل بازگشت نیست. آیا همچنان ادامه می‌دهی؟"
  );

  if (!secondConfirm) return;

  localStorage.removeItem(STORAGE_KEY);

  userData = null;

  activePassword = null;

  location.reload();

});// =================================
// PART 7 - DATA VALIDATION
// =================================

function validateUserDates(birthDate, lastPeriod) {

  if (!birthDate || !lastPeriod) {
    return "لطفاً تاریخ تولد و آخرین پریود را وارد کن.";
  }

  const birth = getDate(birthDate);
  const period = getDate(lastPeriod);
  const currentDate = today();

  if (!birth || !period) {
    return "یکی از تاریخ‌های واردشده معتبر نیست.";
  }

  if (birth > currentDate) {
    return "تاریخ تولد نمی‌تواند در آینده باشد.";
  }

  if (period > currentDate) {
    return "تاریخ آخرین پریود نمی‌تواند در آینده باشد.";
  }

  if (birth > period) {
    return "تاریخ تولد باید قبل از تاریخ آخرین پریود باشد.";
  }

  return null;
}


function validateCycle(cycleLength, periodLength) {

  if (
    !Number.isInteger(cycleLength) ||
    cycleLength < 21 ||
    cycleLength > 45
  ) {
    return "طول چرخه باید بین ۲۱ تا ۴۵ روز باشد.";
  }

  if (
    !Number.isInteger(periodLength) ||
    periodLength < 2 ||
    periodLength > 10
  ) {
    return "مدت پریود باید بین ۲ تا ۱۰ روز باشد.";
  }

  if (periodLength >= cycleLength) {
    return "مدت پریود باید از طول چرخه کمتر باشد.";
  }

  return null;
}
// =====================================
// PART 8 - SEPARATE JALALI DATE SELECTORS
// =====================================

const jalaliMonthNames = [
  "فروردین", "اردیبهشت", "خرداد", "تیر",
  "مرداد", "شهریور", "مهر", "آبان",
  "آذر", "دی", "بهمن", "اسفند"
];

function fillDateSelector(prefix, yearStart, yearEnd) {

  const daySelect = $(prefix + "Day");
  const monthSelect = $(prefix + "Month");
  const yearSelect = $(prefix + "Year");

  if (!daySelect || !monthSelect || !yearSelect) return;

  jalaliMonthNames.forEach((name, index) => {
    const option = document.createElement("option");
    option.value = index + 1;
    option.textContent = name;
    monthSelect.appendChild(option);
  });

  for (let year = yearStart; year <= yearEnd; year++) {
    const option = document.createElement("option");
    option.value = year;
    option.textContent = faNumber(year);
    yearSelect.appendChild(option);
  }

  updateDays();

  function updateDays() {
    const month = Number(monthSelect.value);
    const year = Number(yearSelect.value);
    const previousDay = Number(daySelect.value);

    daySelect.innerHTML = '<option value="">روز</option>';

    if (!month || !year) {
      updateHiddenDate();
      return;
    }

    const totalDays = jalaliMonthLength(year, month);

    for (let day = 1; day <= totalDays; day++) {
      const option = document.createElement("option");
      option.value = day;
      option.textContent = faNumber(day);
      daySelect.appendChild(option);
    }

    if (previousDay && previousDay <= totalDays) {
      daySelect.value = previousDay;
    }

    updateHiddenDate();
  }

  function updateHiddenDate() {
    const day = Number(daySelect.value);
    const month = Number(monthSelect.value);
    const year = Number(yearSelect.value);

    const hiddenInput = $(
      prefix === "birth" ? "birthDate" : "lastPeriod"
    );

    if (day && month && year) {
      const date =
        `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

      hiddenInput.value = date;
      hiddenInput.dataset.date = date;
    } else {
      hiddenInput.value = "";
      hiddenInput.dataset.date = "";
    }
  }

  monthSelect.addEventListener("change", updateDays);
  yearSelect.addEventListener("change", updateDays);
  daySelect.addEventListener("change", updateHiddenDate);
}

const currentJalaliYear = getJalaliParts(today()).year;

fillDateSelector("birth", 1300, currentJalaliYear);

fillDateSelector(
  "period",
  currentJalaliYear - 2,
  currentJalaliYear
);
// Register Service Worker for PWA

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js")
      .then(() => {
        console.log("Razeman PWA is ready");
      })
      .catch(error => {
        console.error("Service Worker error:", error);
      });
  });
}