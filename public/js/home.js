const latestNoticeList = document.getElementById("latest-notice-list");
const latestNoticeStatus = document.getElementById("latest-notice-status");

async function loadLatestNotices() {
  latestNoticeStatus.textContent = "Po ngarkohen njoftimet…";
  latestNoticeList.setAttribute("aria-busy", "true");

  try {
    const { items } = await requestJson("/api/njoftimet?statusi=open");
    if (items.length === 0) {
      latestNoticeStatus.dataset.state = "empty";
      latestNoticeStatus.textContent = "Ende s’ka njoftime të hapura.";
      return;
    }

    latestNoticeList.replaceChildren(...items.slice(0, 3).map((report) => makeNoticeCard(report, undefined, "h3")));
    latestNoticeStatus.hidden = true;
  } catch (error) {
    latestNoticeStatus.dataset.state = "error";
    latestNoticeStatus.textContent = error.message;
  } finally {
    latestNoticeList.removeAttribute("aria-busy");
  }
}

loadLatestNotices();
