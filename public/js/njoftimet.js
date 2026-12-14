const noticeFilters = document.getElementById("notice-filters");
const noticeQuery = document.getElementById("notice-query");
const noticeList = document.getElementById("notice-list");
const noticeStatus = document.getElementById("notice-status");
const noticeMore = document.getElementById("notice-more");
const noticeRetry = document.getElementById("notice-retry");
const pageParams = new URLSearchParams(window.location.search);

for (const [value, label] of Object.entries(reportLabels.categories)) {
  noticeFilters.elements.kategoria.add(new Option(label, value));
}

noticeQuery.value = (pageParams.get("q") ?? "").slice(0, noticeQuery.maxLength);
const initialCategory = pageParams.get("kategoria");
noticeFilters.elements.kategoria.value = Object.hasOwn(reportLabels.categories, initialCategory) ? initialCategory : "";
const initialType = pageParams.get("lloji");
noticeFilters.elements.lloji.value = Object.hasOwn(reportLabels.types, initialType) ? initialType : "";
noticeFilters.elements.statusi.checked = pageParams.get("statusi") === "resolved";

const displayedReports = new Set();
let currentRequest;
let nextPage = 1;
let searchTimer;

function showNoticeStatus(message, state = "") {
  noticeStatus.textContent = message;
  noticeStatus.dataset.state = state;
}

function selectedNoticeFilters() {
  const params = new URLSearchParams();
  for (const [name, rawValue] of new FormData(noticeFilters)) {
    const value = rawValue.trim();
    if (value) {
      params.set(name, value);
    }
  }
  return params;
}

async function loadNoticeDetail(id) {
  const status = document.getElementById("notice-detail-status");
  const retry = document.getElementById("notice-detail-retry");
  const view = document.getElementById("notice-detail-view");
  retry.hidden = true;
  status.hidden = false;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    status.dataset.state = "error";
    status.textContent = "Ky njoftim nuk u gjet.";
    return;
  }

  status.dataset.state = "";
  status.textContent = "Po ngarkohet njoftimi…";
  try {
    const report = await requestJson(`/api/njoftimet/${id}`);
    const template = document.getElementById("notice-detail-template");
    const detail = template.content.firstElementChild.cloneNode(true);
    fillNotice(detail, report);
    const returned = report.status === "resolved";
    const state = detail.querySelector(".notice-detail-state");
    state.dataset.status = report.status;
    state.textContent = returned ? "I kthyer" : "I hapur";
    view.replaceChildren(detail);
    document.title = `${report.title} | Lost and Found`;
    status.hidden = true;
  } catch (error) {
    status.dataset.state = "error";
    status.textContent = error.message;
    retry.hidden = error.status === 404;
  }
}

async function loadNotices(append = false) {
  clearTimeout(searchTimer);
  currentRequest?.abort();
  const controller = new AbortController();
  currentRequest = controller;

  const filters = selectedNoticeFilters();
  if (!append) {
    noticeList.replaceChildren();
    displayedReports.clear();
    nextPage = 1;
    window.history.replaceState(null, "", noticePageHref(filters));
  }

  const showReturned = filters.get("statusi") === "resolved";
  const params = new URLSearchParams(filters);
  params.set("faqja", String(nextPage));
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
        noticeList.append(makeNoticeCard(report, filters));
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

const detailId = pageParams.get("id");
if (detailId === null) {
  loadNotices();
} else {
  document.getElementById("notice-overview").hidden = true;
  document.getElementById("notice-detail").hidden = false;
  document.getElementById("notice-back").href = noticePageHref(selectedNoticeFilters());
  document.getElementById("notice-detail-retry").addEventListener("click", () => loadNoticeDetail(detailId));
  loadNoticeDetail(detailId);
}
