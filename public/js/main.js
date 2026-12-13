const currentPage = window.location.pathname.split("/").pop() || "index.html";
const currentLink = document.querySelector(`.site-nav a[href="${CSS.escape(currentPage)}"]`);

if (currentLink) {
  currentLink.setAttribute("aria-current", "page");
}
