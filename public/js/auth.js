const authForm = document.querySelector(".auth-form");
const isRegistration = authForm.dataset.auth === "register";
const returnToReport = new URLSearchParams(window.location.search).get("vazhdo") === "raporto";
const authStatus = authForm.querySelector(".auth-status");
const authSubmit = authForm.querySelector('button[type="submit"]');
const passwordToggle = authForm.querySelector(".auth-toggle");
const passwordInputs = passwordToggle.getAttribute("aria-controls").split(" ")
  .map((id) => document.getElementById(id));
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const missingMessages = {
  name: "Shkruaj emrin dhe mbiemrin.",
  email: "Shkruaj adresën e emailit.",
  faculty: "Zgjidh fakultetin.",
  role: "Zgjidh nëse je student apo staf.",
  password: "Shkruaj fjalëkalimin.",
  confirm: "Shkruaj fjalëkalimin edhe një herë.",
  terms: "Duhet ta pranosh këtë për të krijuar llogari.",
};

// Our own messages replace the browser's validation popups.
// Each .auth-field holds one field; the role field has two radio buttons.
authForm.noValidate = true;
const formFields = [...authForm.querySelectorAll(".auth-field")].map((container) => {
  const inputs = [...container.querySelectorAll("input, select")];
  const error = document.createElement("p");
  error.className = "auth-error";
  error.id = `${inputs[0].id}-error`;
  container.append(error);
  for (const input of inputs) {
    const describedBy = input.getAttribute("aria-describedby");
    input.setAttribute("aria-describedby", describedBy ? `${describedBy} ${error.id}` : error.id);
  }
  return { name: inputs[0].name, inputs, error };
});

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

function fieldValue(field) {
  const [input] = field.inputs;
  if (input.type === "checkbox") {
    return input.checked ? "on" : "";
  }
  if (input.type === "radio") {
    return field.inputs.find((radio) => radio.checked)?.value || "";
  }
  return passwordInputs.includes(input) ? input.value : input.value.trim();
}

function fieldError(field) {
  const value = fieldValue(field);
  const minLength = field.inputs[0].minLength;
  if (!value) {
    return field.inputs[0].required ? missingMessages[field.name] : "";
  }
  if (field.name === "email" && !emailPattern.test(value)) {
    return "Shkruaj një adresë emaili të vlefshme, p.sh. emri@shembull.com.";
  }
  if (minLength > 0 && value.length < minLength) {
    return `Duhet të ketë të paktën ${minLength} karaktere.`;
  }
  if (field.name === "confirm" && value !== passwordInputs[0].value) {
    return "Fjalëkalimet nuk përputhen.";
  }
  return "";
}

function showFieldError(field, message) {
  field.error.textContent = message;
  for (const input of field.inputs) {
    if (message) {
      input.setAttribute("aria-invalid", "true");
    } else {
      input.removeAttribute("aria-invalid");
    }
  }
}

function validateForm() {
  let firstInvalid = null;
  for (const field of formFields) {
    const message = fieldError(field);
    showFieldError(field, message);
    if (message && !firstInvalid) {
      firstInvalid = field.inputs[0];
    }
  }
  firstInvalid?.focus();
  return !firstInvalid;
}

authForm.addEventListener("input", () => {
  showStatus(authStatus, "");
  // Update errors that are already shown, so they disappear once fixed.
  for (const field of formFields) {
    if (field.inputs[0].hasAttribute("aria-invalid")) {
      showFieldError(field, fieldError(field));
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
  // A checked box is sent as "on" and an unchecked one not at all;
  // the server expects true or false.
  for (const checkbox of authForm.querySelectorAll('input[type="checkbox"]')) {
    fields[checkbox.name] = checkbox.checked;
  }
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
  setProfileSession(user);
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
