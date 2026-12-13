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
