const authForm = document.querySelector(".auth-form");
const isRegistration = authForm.dataset.auth === "register";
const returnToReport = new URLSearchParams(window.location.search).get("vazhdo") === "raporto";
const authStatus = authForm.querySelector(".auth-status");
const authSubmit = authForm.querySelector('button[type="submit"]');
const passwordToggle = authForm.querySelector(".auth-toggle");
const passwordInputs = passwordToggle.getAttribute("aria-controls").split(" ")
  .map((id) => document.getElementById(id));

function showStatus(element, message, state = "info") {
  element.textContent = message;
  element.dataset.state = state;
}

function updatePasswordVisibility(reveal) {
  const action = reveal ? "Fshih" : "Shfaq";
  for (const input of passwordInputs) {
    input.type = reveal ? "text" : "password";
  }
  passwordToggle.dataset.showing = String(reveal);
  passwordToggle.textContent = action;
  const label = isRegistration ? "fjalëkalimet" : "fjalëkalimin";
  passwordToggle.setAttribute("aria-label", `${action} ${label}`);
}

passwordToggle.addEventListener("click", () => {
  updatePasswordVisibility(passwordInputs[0].type === "password");
});

function checkConfirmation() {
  if (!isRegistration) {
    return;
  }
  const [password, confirmation] = passwordInputs;
  const mismatch = confirmation.value && confirmation.value !== password.value;
  confirmation.setCustomValidity(mismatch ? "Fjalëkalimet nuk përputhen." : "");
}

authForm.addEventListener("input", () => {
  showStatus(authStatus, "");
  checkConfirmation();
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  checkConfirmation();
  if (!authForm.reportValidity() || authSubmit.disabled) {
    return;
  }

  const fields = Object.fromEntries(new FormData(authForm));
  delete fields.confirm;
  authSubmit.disabled = true;
  showStatus(authStatus, isRegistration ? "Po krijohet llogaria…" : "Po kontrollohen të dhënat…");

  try {
    const data = await requestJson(authForm.action, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    authForm.reset();
    updatePasswordVisibility(false);
    if (isRegistration) {
      window.location.assign("index.html?regjistruar=1");
    } else {
      finishLogin(data.user, true);
    }
  } catch (error) {
    showStatus(authStatus, error.message, "error");
  } finally {
    authSubmit.disabled = false;
  }
});

function showSession(user, focus = false) {
  const guest = document.querySelector(".auth-guest");
  const session = document.querySelector(".auth-session");
  const heading = session.querySelector("h2");
  const email = session.querySelector(".auth-email");
  const status = session.querySelector(".auth-status");
  updateAccountLink(user);
  document.getElementById("auth-title").textContent = user ? "Profili im" : "Hyr në llogari";
  document.title = user ? "Profili im | Lost and Found" : "Hyr | Lost and Found";
  guest.hidden = Boolean(user);
  session.hidden = !user;
  heading.textContent = user ? `Mirë se erdhe, ${user.name}` : "";
  email.textContent = user?.email || "";
  showStatus(status, "");
  if (focus) {
    (user ? heading : authForm.elements.email).focus();
  }
}

function finishLogin(user, focus = false) {
  if (returnToReport) {
    window.location.assign("raporto.html");
  } else {
    showSession(user, focus);
  }
}

if (!isRegistration) {
  const logout = document.querySelector(".auth-logout");
  logout.addEventListener("click", async () => {
    const status = document.querySelector(".auth-session .auth-status");
    logout.disabled = true;
    try {
      await requestJson("/api/auth/session", { method: "DELETE" });
      showStatus(authStatus, "Dole nga llogaria.");
      showSession(null, true);
    } catch (error) {
      showStatus(status, error.message, "error");
    } finally {
      logout.disabled = false;
    }
  });

  initialSession
    .then(({ user }) => {
      if (user && !authSubmit.disabled) {
        finishLogin(user);
      }
    })
    .catch((error) => showStatus(authStatus, error.message, "error"));
}
