const siteHeader = document.querySelector(".site-header");
const menuToggle = document.querySelector(".menu-toggle");
const siteNav = document.querySelector(".site-nav");

if (siteHeader && menuToggle && siteNav) {
  const mobileMenu = window.matchMedia("(max-width: 52rem)");

  function updateMenu(open) {
    siteNav.classList.toggle("is-open", open);
    menuToggle.setAttribute("aria-expanded", String(open));
  }

  menuToggle.hidden = false;
  siteHeader.setAttribute("data-menu-enhanced", "");
  menuToggle.addEventListener("click", () => {
    updateMenu(menuToggle.getAttribute("aria-expanded") !== "true");
  });
  mobileMenu.addEventListener("change", () => {
    if (!mobileMenu.matches) {
      updateMenu(false);
    }
  });
  siteHeader.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && siteNav.classList.contains("is-open")) {
      updateMenu(false);
      menuToggle.focus();
    }
  });
}

const registrationNotice = document.querySelector(".registration-notice");

if (registrationNotice) {
  const pageUrl = new URL(window.location.href);
  if (pageUrl.searchParams.get("regjistruar") === "1") {
    pageUrl.searchParams.delete("regjistruar");
    window.history.replaceState(null, "", pageUrl);
    fetch("/api/auth/session")
      .then((response) => response.ok ? response.json() : null)
      .then((session) => {
        if (session?.user) {
          registrationNotice.hidden = false;
          registrationNotice.querySelector("p").textContent =
            `Llogaria u krijua. Mirë se erdhe, ${session.user.name}!`;
        }
      })
      .catch(() => {
        registrationNotice.hidden = true;
      });
  }
}

const tipsSlider = document.querySelector("[data-slider]");

if (tipsSlider) {
  const slides = [...tipsSlider.querySelectorAll(".tip-slide")];
  const counter = tipsSlider.querySelector(".slider-count");
  const controls = tipsSlider.querySelector(".slider-controls");
  let index = 0;

  function showSlide() {
    slides.forEach((slide, position) => {
      slide.hidden = position !== index;
    });
    counter.textContent = `${index + 1} / ${slides.length}`;
  }

  showSlide();
  controls.hidden = false;
  tipsSlider.setAttribute("data-slider-ready", "");
  controls.addEventListener("click", (event) => {
    const button = event.target.closest("[data-slide-by]");
    if (button) {
      const step = Number(button.dataset.slideBy);
      index = (index + step + slides.length) % slides.length;
      showSlide();
    }
  });
}
