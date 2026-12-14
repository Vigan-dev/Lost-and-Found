const profileFaculty = document.getElementById("profile-faculty");
const profileRole = document.getElementById("profile-role");
const facultyLabels = new Map([
  ["computer-science", "Shkenca kompjuterike"],
  ["engineering", "Inxhinieri"],
  ["economics", "Ekonomi"],
  ["law", "Juridik"],
  ["medicine", "Mjekësi"],
  ["languages", "Gjuhë dhe letërsi"],
  ["arts", "Arte"],
  ["other", "Tjetër"],
]);
const roleLabels = new Map([
  ["student", "Student"],
  ["staff", "Staf"],
]);

const profileReportList = document.getElementById("profile-report-list");
const profileReportStatus = document.getElementById("profile-report-status");
const profileReportEmpty = document.getElementById("profile-report-empty");
const profileReportRetry = document.getElementById("profile-report-retry");
const profileReportTemplate = document.getElementById("profile-report-template");
let profileSession;

function showProfileReportStatus(message, state = "") {
  profileReportStatus.textContent = message;
  profileReportStatus.dataset.state = state;
}

function updateProfileReportBadge(card, status) {
  const resolved = status === "resolved";
  const badge = card.querySelector(".profile-report-badge");
  badge.dataset.status = status;
  badge.textContent = resolved ? "I kthyer" : "I hapur";
  card.querySelector('[data-report-action="resolve"]').hidden = resolved;
}

function removeProfileReport(card) {
  const neighbor = card.nextElementSibling ?? card.previousElementSibling;
  card.remove();
  profileReportEmpty.hidden = profileReportList.childElementCount !== 0;
  (neighbor?.querySelector("h3") ?? document.getElementById("profile-reports-heading")).focus();
}

function expireProfileSession(message) {
  showSession(null, true);
  showStatus(authStatus, message, "error");
}

async function changeProfileReport(report, card, action, signal) {
  const deleting = action === "delete";
  if (deleting && !window.confirm(`Ta fshish përgjithmonë raportimin “${report.title}”?`)) {
    return;
  }

  const buttons = card.querySelectorAll("button");
  buttons.forEach((button) => { button.disabled = true; });
  showProfileReportStatus(deleting ? "Po fshihet raportimi…" : "Po përditësohet raportimi…");

  const options = deleting
    ? { method: "DELETE", signal }
    : { method: "PATCH", signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolved: true }) };

  try {
    const updated = await requestJson(`/api/njoftimet/${report.id}`, options);
    if (signal.aborted) {
      return;
    }
    if (deleting) {
      removeProfileReport(card);
      showProfileReportStatus("Raportimi u fshi.");
    } else {
      updateProfileReportBadge(card, updated.status);
      card.querySelector("h3").focus();
      showProfileReportStatus("Raportimi u shënua si i kthyer.");
    }
  } catch (error) {
    if (signal.aborted) {
      return;
    }
    if (error.status === 404) {
      removeProfileReport(card);
      showProfileReportStatus("Raportimi nuk është më në listën tënde.");
    } else if (error.status === 401) {
      expireProfileSession(error.message);
    } else {
      showProfileReportStatus(error.message, "error");
    }
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}

function makeProfileReport(report, signal) {
  const card = profileReportTemplate.content.firstElementChild.cloneNode(true);
  const heading = card.querySelector("h3");
  heading.id = `profile-report-title-${report.id}`;
  heading.textContent = report.title;
  card.setAttribute("aria-labelledby", heading.id);
  const type = reportLabels.types[report.type] ?? "Njoftim";
  card.querySelector(".profile-report-meta").textContent = `${type} • ${report.location}`;
  updateProfileReportBadge(card, report.status);
  for (const button of card.querySelectorAll("[data-report-action]")) {
    button.addEventListener("click", () => changeProfileReport(report, card, button.dataset.reportAction, signal));
  }
  return card;
}

async function loadProfileReports(signal) {
  profileReportRetry.hidden = true;
  profileReportList.setAttribute("aria-busy", "true");
  showProfileReportStatus("Po ngarkohen raportimet…");
  try {
    const { items } = await requestJson("/api/njoftimet/te-miat", { signal });
    if (!signal.aborted) {
      profileReportList.replaceChildren(...items.map((item) => makeProfileReport(item, signal)));
      profileReportEmpty.hidden = items.length > 0;
      showProfileReportStatus("");
    }
  } catch (error) {
    if (!signal.aborted) {
      if (error.status === 401) {
        expireProfileSession(error.message);
      } else {
        showProfileReportStatus(error.message, "error");
        profileReportRetry.hidden = false;
      }
    }
  } finally {
    if (!signal.aborted) {
      profileReportList.removeAttribute("aria-busy");
    }
  }
}

function setProfileSession(user) {
  profileSession?.abort();
  profileSession = null;
  profileFaculty.textContent = user ? facultyLabels.get(user.faculty) ?? "Pa të dhëna" : "";
  profileRole.textContent = user ? roleLabels.get(user.role) ?? "Pa të dhëna" : "";
  profileReportList.replaceChildren();
  profileReportList.removeAttribute("aria-busy");
  profileReportEmpty.hidden = true;
  profileReportRetry.hidden = true;
  showProfileReportStatus("");
  if (user) {
    profileSession = new AbortController();
    loadProfileReports(profileSession.signal);
  }
}

profileReportRetry.addEventListener("click", () => {
  if (profileSession) {
    loadProfileReports(profileSession.signal);
  }
});
