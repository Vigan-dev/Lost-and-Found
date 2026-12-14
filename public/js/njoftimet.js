const noticeFilters = document.getElementById("notice-filters");
const noticeQuery = document.getElementById("notice-query");
const noticeList = document.getElementById("notice-list");
const noticeStatus = document.getElementById("notice-status");
const noticeMore = document.getElementById("notice-more");
const noticeRetry = document.getElementById("notice-retry");
const noticeTemplate = document.getElementById("notice-template");

for (const [value, label] of Object.entries(reportLabels.categories)) {
  noticeFilters.elements.kategoria.add(new Option(label, value));
}

const displayedReports = new Set();
let currentRequest;
let nextPage = 1;
let searchTimer;

function showNoticeStatus(message, state = "") {
  noticeStatus.textContent = message;
  noticeStatus.dataset.state = state;
}

function makeNoticeCard(report) {
  const card = noticeTemplate.content.firstElementChild.cloneNode(true);
  const badge = card.querySelector(".notice-badge");
  badge.dataset.type = report.type;
  badge.textContent = reportLabels.types[report.type] ?? "Njoftim";
  card.querySelector(".notice-category").textContent = reportLabels.categories[report.category] ?? "Tjetër";
  card.querySelector("h2").textContent = report.title;
  card.querySelector(".notice-description").textContent = report.description;
  card.querySelector(".notice-location").textContent = report.location;
  const date = card.querySelector("time");
  const [year, month, day] = report.date.split("-");
  date.dateTime = report.date;
  date.textContent = `${day}.${month}.${year}`;

  const firstName = (report.reporter ?? "").trim().split(/\s+/)[0];
  if (firstName) {
    const reporter = card.querySelector(".notice-reporter");
    reporter.querySelector("dd").textContent = firstName;
    reporter.hidden = false;
  }

  if (report.photoUrl) {
    const link = card.querySelector(".notice-photo-link");
    const photo = link.querySelector("img");
    photo.alt = report.title;
    photo.addEventListener("error", () => {
      link.hidden = true;
    }, { once: true });
    link.href = report.photoUrl;
    link.hidden = false;
    photo.src = report.photoUrl;
  }
  return card;
}

async function loadNotices(append = false) {
  clearTimeout(searchTimer);
  currentRequest?.abort();
  const controller = new AbortController();
  currentRequest = controller;

  if (!append) {
    noticeList.replaceChildren();
    displayedReports.clear();
    nextPage = 1;
  }

  const filters = new FormData(noticeFilters);
  const showReturned = filters.get("statusi") === "resolved";
  const params = new URLSearchParams({ faqja: String(nextPage) });
  for (const [name, rawValue] of filters) {
    const value = rawValue.trim();
    if (value) {
      params.set(name, value);
    }
  }
  noticeRetry.hidden = true;
  noticeMore.hidden = !append;
  noticeMore.disabled = true;
  noticeList.setAttribute("aria-busy", "true");
  showNoticeStatus("Po ngarkohen njoftimet…");

  try {
    const { items, page, hasMore } = await requestJson(`/api/njoftimet?${params}`, {
      signal: controller.signal,
    });
    if (controller.signal.aborted) {
      return;
    }

    for (const report of items) {
      if (!displayedReports.has(report.id)) {
        noticeList.append(makeNoticeCard(report));
        displayedReports.add(report.id);
      }
    }
    nextPage = page + 1;
    noticeMore.hidden = !hasMore;
    if (displayedReports.size === 0) {
      const hasFilters = ["q", "lloji", "kategoria"].some((name) => params.has(name));
      const emptyMessage = showReturned ? "Ende s’ka njoftime të kthyera." : "Ende s’ka njoftime të hapura.";
      showNoticeStatus(hasFilters ? "Asnjë njoftim nuk përputhet me filtrat." : emptyMessage, "empty");
    } else {
      const single = displayedReports.size === 1;
      const label = single ? "njoftim" : "njoftime";
      const state = showReturned ? (single ? "i kthyer" : "të kthyera") : (single ? "i shfaqur" : "të shfaqura");
      showNoticeStatus(`${displayedReports.size} ${label} ${state}`);
    }
  } catch (error) {
    if (!controller.signal.aborted) {
      noticeMore.hidden = true;
      noticeRetry.hidden = false;
      showNoticeStatus(error.message, "error");
    }
  } finally {
    if (currentRequest === controller) {
      noticeMore.disabled = false;
      noticeList.removeAttribute("aria-busy");
    }
  }
}

noticeFilters.addEventListener("submit", (event) => {
  event.preventDefault();
  loadNotices();
});

noticeFilters.addEventListener("change", (event) => {
  if (["lloji", "kategoria", "statusi"].includes(event.target.name)) {
    loadNotices();
  }
});

noticeQuery.addEventListener("input", () => {
  clearTimeout(searchTimer);
  currentRequest?.abort();
  noticeMore.hidden = true;
  noticeRetry.hidden = true;
  searchTimer = setTimeout(loadNotices, 250);
});

noticeMore.addEventListener("click", () => loadNotices(true));
noticeRetry.addEventListener("click", () => loadNotices(nextPage > 1));
loadNotices();
