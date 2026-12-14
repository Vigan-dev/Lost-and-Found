// The card markup is static. Report content is assigned separately as text.
const noticeCardPrototype = new DOMParser().parseFromString(`
<article class="notice-card">
  <div class="notice-card-content">
    <div class="notice-card-summary">
      <div class="notice-card-text">
        <div class="notice-card-labels">
          <span class="notice-badge"></span>
          <span class="notice-category"></span>
        </div>
        <a class="notice-title notice-card-link"></a>
        <p class="notice-description"></p>
      </div>
      <div class="notice-photo notice-card-photo" hidden>
        <img alt="" width="640" height="360" loading="lazy" decoding="async">
      </div>
    </div>
    <dl class="notice-meta">
      <div>
        <dt>Vendi</dt>
        <dd class="notice-location"></dd>
      </div>
      <div>
        <dt>Data</dt>
        <dd><time></time></dd>
      </div>
      <div class="notice-reporter" hidden>
        <dt>Raportoi</dt>
        <dd></dd>
      </div>
    </dl>
  </div>
</article>
`, "text/html").body.firstElementChild;

function noticePageHref(filters, id) {
  const params = new URLSearchParams(filters);
  if (id !== undefined) {
    params.set("id", id);
  }
  return params.size ? `njoftimet.html?${params}` : "njoftimet.html";
}

function fillNotice(element, report) {
  const badge = element.querySelector(".notice-badge");
  badge.dataset.type = report.type;
  badge.textContent = reportLabels.types[report.type] ?? "Njoftim";
  element.querySelector(".notice-category").textContent = reportLabels.categories[report.category] ?? "Tjetër";
  element.querySelector(".notice-title").textContent = report.title;
  element.querySelector(".notice-description").textContent = report.description;
  element.querySelector(".notice-location").textContent = report.location;
  const date = element.querySelector("time");
  const [year, month, day] = report.date.split("-");
  date.dateTime = report.date;
  date.textContent = `${day}.${month}.${year}`;

  const firstName = (report.reporter ?? "").trim().split(/\s+/)[0];
  if (firstName) {
    const reporter = element.querySelector(".notice-reporter");
    reporter.querySelector("dd").textContent = firstName;
    reporter.hidden = false;
  }

  if (report.photoUrl) {
    const frame = element.querySelector(".notice-photo");
    const photo = frame.querySelector("img");
    photo.alt = report.title;
    photo.addEventListener("error", () => {
      frame.hidden = true;
    }, { once: true });
    if (frame instanceof HTMLAnchorElement) {
      frame.href = report.photoUrl;
    }
    frame.hidden = false;
    photo.src = report.photoUrl;
  }
}

function makeNoticeCard(report, filters, headingTag = "h2") {
  const card = document.importNode(noticeCardPrototype, true);
  fillNotice(card, report);
  const link = card.querySelector(".notice-card-link");
  link.href = noticePageHref(filters, report.id);
  const heading = document.createElement(headingTag);
  heading.className = "notice-card-heading";
  link.replaceWith(heading);
  heading.append(link);
  return card;
}
