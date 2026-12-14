const authForm = document.querySelector(".auth-form");
const isRegistration = authForm.dataset.auth === "register";
const returnToReport = new URLSearchParams(window.location.search).get("vazhdo") === "raporto";
const authStatus = authForm.querySelector(".auth-status");
const authSubmit = authForm.querySelector('button[type="submit"]');
const passwordToggle = authForm.querySelector(".auth-toggle");
const passwordInputs = passwordToggle.getAttribute("aria-controls").split(" ")
  .map((id) => document.getElementById(id));
const fieldInputs = [...authForm.querySelectorAll(".auth-field input")];
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const missingMessages = {
  name: "Shkruaj emrin dhe mbiemrin.",
  email: "Shkruaj adresën e emailit.",
  password: "Shkruaj fjalëkalimin.",
  confirm: "Shkruaj fjalëkalimin edhe një herë.",
};

// Our own messages replace the browser's validation popups.
authForm.noValidate = true;
for (const input of fieldInputs) {
  const error = document.createElement("p");
  error.className = "auth-error";
  error.id = `${input.id}-error`;
  input.closest(".auth-field").append(error);
  const describedBy = input.getAttribute("aria-describedby");
  input.setAttribute("aria-describedby", describedBy ? `${describedBy} ${error.id}` : error.id);
}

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

function fieldError(input) {
  const isPassword = passwordInputs.includes(input);
  const value = isPassword ? input.value : input.value.trim();
  if (!value) {
    return missingMessages[input.name];
  }
  if (input.name === "email" && !emailPattern.test(value)) {
    return "Shkruaj një adresë emaili të vlefshme, p.sh. emri@shembull.com.";
  }
  if (input.minLength > 0 && value.length < input.minLength) {
    return `Duhet të ketë të paktën ${input.minLength} karaktere.`;
  }
  if (input.name === "confirm" && value !== passwordInputs[0].value) {
    return "Fjalëkalimet nuk përputhen.";
  }
  return "";
}

function showFieldError(input, message) {
  document.getElementById(`${input.id}-error`).textContent = message;
  if (message) {
    input.setAttribute("aria-invalid", "true");
  } else {
    input.removeAttribute("aria-invalid");
  }
}

function validateForm() {
  let firstInvalid = null;
  for (const input of fieldInputs) {
    const message = fieldError(input);
    showFieldError(input, message);
    if (message && !firstInvalid) {
      firstInvalid = input;
    }
  }
  firstInvalid?.focus();
  return !firstInvalid;
}

authForm.addEventListener("input", () => {
  showStatus(authStatus, "");
  // Update errors that are already shown, so they disappear once fixed.
  for (const input of fieldInputs) {
    if (input.hasAttribute("aria-invalid")) {
      showFieldError(input, fieldError(input));
    }
  }
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (authSubmit.disabled || !validateForm()) {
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
