const noticeFilters = document.getElementById("notice-filters");
const noticeQuery = document.getElementById("notice-query");
const noticeList = document.getElementById("notice-list");
const noticeStatus = document.getElementById("notice-status");
const noticeMore = document.getElementById("notice-more");
const noticeRetry = document.getElementById("notice-retry");
const noticeTemplate = document.getElementById("notice-template");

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

  const type = noticeFilters.elements.lloji.value;
  const query = noticeQuery.value.trim();
  const params = new URLSearchParams({ faqja: String(nextPage) });
  if (type) {
    params.set("lloji", type);
  }
  if (query) {
    params.set("q", query);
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
      showNoticeStatus(type || query ? "Asnjë njoftim nuk përputhet me kërkimin." : "Ende s’ka njoftime të hapura.", "empty");
    } else {
      const label = displayedReports.size === 1 ? "njoftim i shfaqur" : "njoftime të shfaqura";
      showNoticeStatus(`${displayedReports.size} ${label}`);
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
  if (event.target.name === "lloji") {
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
