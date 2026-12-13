const reportForm = document.getElementById("report-form");
const reportFields = document.getElementById("report-fields");
const reportDate = document.getElementById("report-date");
const reportStatus = document.getElementById("report-result");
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
let pendingReport;
let previewUrl;

function updateReportStatus(element, message, state = "") {
  element.textContent = message;
  element.dataset.state = state;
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
  savedPhoto.hidden = true;
  savedPhoto.removeAttribute("href");
});

reportForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (reportSubmit.disabled || !reportForm.reportValidity()) {
    return;
  }

  const fields = Object.fromEntries(new FormData(reportForm));
  const photo = reportPhoto.files[0];
  delete fields.photo;
  const snapshot = JSON.stringify(fields);
  reportSubmit.disabled = true;
  reportFields.disabled = true;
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
