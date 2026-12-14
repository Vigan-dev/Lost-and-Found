const reportForm = document.getElementById("report-form");
const reportFields = document.getElementById("report-fields");
const reportDate = document.getElementById("report-date");
const reportStatus = document.getElementById("report-result");
const reportResultLinks = document.getElementById("report-result-links");
const reportSession = document.getElementById("report-session-status");
const reportSignIn = document.getElementById("report-sign-in");
const reportReauthenticate = document.getElementById("report-reauthenticate");
const reportSubmit = reportForm.querySelector('[type="submit"]');
const reportPhoto = document.getElementById("report-photo");
const reportPhotoError = document.getElementById("report-photo-error");
const photoPreview = document.getElementById("report-photo-preview");
const previewImage = photoPreview.querySelector("img");
const removePhoto = document.getElementById("report-photo-remove");
const savedPhoto = document.getElementById("report-saved-photo");
const maxPhotoSize = 5 * 1024 * 1024;
const allowedPhotoTypes = ["image/jpeg", "image/png", "image/webp"];
const checkedFields = ["type", "title", "category", "location", "date", "description"];
const missingMessages = {
  type: "Zgjidh nëse e ke humbur apo e ke gjetur sendin.",
  title: "Shkruaj emrin e sendit, p.sh. Telefon.",
  category: "Zgjidh kategorinë e sendit.",
  location: "Shkruaj ku e humbe ose ku e gjete sendin.",
  date: "Zgjidh datën kur e humbe ose e gjete sendin.",
  description: "Shkruaj një përshkrim të shkurtër të sendit.",
};
let pendingReport;
let previewUrl;

function updateReportStatus(element, message, state = "") {
  element.textContent = message;
  element.dataset.state = state;
}

// The radio buttons share one name, so a field can have several inputs.
function fieldInputs(name) {
  const field = reportForm.elements.namedItem(name);
  return field instanceof RadioNodeList ? [...field] : [field];
}

// Our own messages replace the browser's validation popups.
reportForm.noValidate = true;
for (const name of checkedFields) {
  const inputs = fieldInputs(name);
  const error = document.createElement("p");
  error.className = "report-error";
  error.id = `report-${name}-error`;
  inputs[0].closest(".report-field, .report-types").append(error);
  for (const input of inputs) {
    const describedBy = input.getAttribute("aria-describedby");
    input.setAttribute("aria-describedby", describedBy ? `${describedBy} ${error.id}` : error.id);
  }
}

function fieldError(name) {
  if (name === "date" && reportDate.validity.badInput) {
    return "Shkruaj një datë të plotë dhe të vlefshme.";
  }
  const value = reportForm.elements.namedItem(name).value.trim();
  if (!value) {
    return missingMessages[name];
  }
  if (name === "date" && value > reportDate.max) {
    return "Data nuk mund të jetë në të ardhmen.";
  }
  return "";
}

function showFieldError(name, message) {
  document.getElementById(`report-${name}-error`).textContent = message;
  for (const input of fieldInputs(name)) {
    if (message) {
      input.setAttribute("aria-invalid", "true");
    } else {
      input.removeAttribute("aria-invalid");
    }
  }
}

function validateReport() {
  let firstInvalid = null;
  for (const name of checkedFields) {
    const message = fieldError(name);
    showFieldError(name, message);
    if (message && !firstInvalid) {
      firstInvalid = fieldInputs(name)[0];
    }
  }
  // The photo checks below set this message when the photo is not usable.
  if (reportPhoto.validationMessage) {
    updateReportStatus(reportPhotoError, reportPhoto.validationMessage, "error");
    if (!firstInvalid) {
      firstInvalid = reportPhoto;
    }
  }
  firstInvalid?.focus();
  return !firstInvalid;
}

function resetPhotoPreview() {
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }
  previewImage.removeAttribute("src");
  photoPreview.hidden = true;
  reportPhoto.setCustomValidity("");
  updateReportStatus(reportPhotoError, "", "error");
}

function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result.split(",")[1]));
    reader.addEventListener("error", () => reject(new Error("Fotoja nuk mund të lexohej.")));
    reader.readAsDataURL(file);
  });
}

function showPhotoError(message) {
  reportPhoto.setCustomValidity(message);
  updateReportStatus(reportPhotoError, message, "error");
}

previewImage.addEventListener("load", () => {
  if (previewUrl) {
    photoPreview.hidden = false;
    reportPhoto.setCustomValidity("");
  }
});

previewImage.addEventListener("error", () => {
  if (previewUrl) {
    resetPhotoPreview();
    showPhotoError("Fotoja nuk mund të hapet. Zgjidh një skedar tjetër.");
  }
});

reportPhoto.addEventListener("change", () => {
  resetPhotoPreview();
  const file = reportPhoto.files[0];
  removePhoto.hidden = !file;
  if (!file) {
    return;
  }
  if (file.size > maxPhotoSize) {
    showPhotoError("Fotoja duhet të jetë deri në 5 MB.");
    return;
  }
  const fileTypeAllowed = allowedPhotoTypes.includes(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!fileTypeAllowed) {
    showPhotoError("Zgjidh një foto JPG, PNG ose WebP.");
    return;
  }
  reportPhoto.setCustomValidity("Po kontrollohet fotoja…");
  previewUrl = URL.createObjectURL(file);
  previewImage.src = previewUrl;
});

removePhoto.addEventListener("click", () => {
  reportPhoto.value = "";
  resetPhotoPreview();
  removePhoto.hidden = true;
  reportPhoto.focus();
});

reportDate.max = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Tirane" });
updateReportStatus(reportSession, "Po kontrollohet llogaria…");

initialSession
  .then(({ user }) => {
    updateReportStatus(reportSession, "");
    reportForm.hidden = !user;
    reportSignIn.hidden = Boolean(user);
  })
  .catch((error) => updateReportStatus(reportSession, error.message, "error"));

reportForm.addEventListener("input", () => {
  updateReportStatus(reportStatus, "");
  reportResultLinks.hidden = true;
  savedPhoto.hidden = true;
  savedPhoto.removeAttribute("href");
  // Update errors that are already shown, so they disappear once fixed.
  for (const name of checkedFields) {
    if (fieldInputs(name)[0].hasAttribute("aria-invalid")) {
      showFieldError(name, fieldError(name));
    }
  }
});

reportForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (reportSubmit.disabled || !validateReport()) {
    return;
  }

  const fields = Object.fromEntries(new FormData(reportForm));
  const photo = reportPhoto.files[0];
  delete fields.photo;
  const snapshot = JSON.stringify(fields);
  reportSubmit.disabled = true;
  reportFields.disabled = true;
  reportResultLinks.hidden = true;
  updateReportStatus(reportStatus, "Po ruhet raportimi…");

  try {
    if (pendingReport?.snapshot !== snapshot || pendingReport.photo !== photo) {
      const encodedPhoto = photo ? await readPhoto(photo) : undefined;
      pendingReport = { snapshot, photo, encodedPhoto, requestId: crypto.randomUUID() };
    }
    const result = await requestJson(reportForm.action, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...fields, requestId: pendingReport.requestId, photo: pendingReport.encodedPhoto }),
    });
    pendingReport = null;
    reportForm.reset();
    resetPhotoPreview();
    removePhoto.hidden = true;
    if (result.photoUrl) {
      savedPhoto.href = result.photoUrl;
      savedPhoto.hidden = false;
    }
    reportResultLinks.hidden = false;
    reportReauthenticate.hidden = true;
    const message = result.photoUrl ? "Raportimi dhe fotoja u ruajtën." : "Raportimi u ruajt.";
    updateReportStatus(reportStatus, message, "success");
  } catch (error) {
    reportReauthenticate.hidden = error.status !== 401;
    if (error.status === 401) {
      updateAccountLink(null);
    }
    updateReportStatus(reportStatus, error.message, "error");
  } finally {
    reportFields.disabled = false;
    reportSubmit.disabled = false;
  }
});
