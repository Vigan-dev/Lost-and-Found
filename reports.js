const express = require("express");
const { getSessionUser } = require("./auth");
const { database, addColumnIfMissing, sqlList, withTransaction } = require("./database");

const categories = ["electronics", "documents", "keys", "clothing", "bags", "other"];
// "resolved" means the item has been returned to its owner.
const statuses = ["open", "resolved"];
const categoryColumn = `TEXT NOT NULL DEFAULT 'other' CHECK (category IN (${sqlList(categories)}))`;
const statusColumn = `TEXT NOT NULL DEFAULT 'open' CHECK (status IN (${sqlList(statuses)}))`;

const reportSchema = `
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('lost', 'found')),
    title TEXT NOT NULL,
    location TEXT NOT NULL,
    incident_date TEXT NOT NULL,
    description TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    category ${categoryColumn},
    status ${statusColumn},
    UNIQUE (owner_id, request_id)
`;

database.exec(`
  CREATE TABLE IF NOT EXISTS reports (${reportSchema});
  CREATE TABLE IF NOT EXISTS report_photos (
    report_id INTEGER PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE,
    mime_type TEXT NOT NULL,
    content BLOB NOT NULL
  );
`);

const reportTableDefinition = database.prepare("SELECT sql FROM sqlite_schema WHERE type = 'table' AND name = 'reports'");

function migrateReportIds() {
  if (/\bAUTOINCREMENT\b/i.test(reportTableDefinition.get().sql)) {
    return;
  }

  // Preserve the child photo rows while replacing the reports table.
  const { foreign_keys: foreignKeys } = database.prepare("PRAGMA foreign_keys").get();
  if (foreignKeys) {
    database.exec("PRAGMA foreign_keys = OFF");
  }

  try {
    withTransaction(() => {
      // A second startup can have completed the migration while this one waited.
      if (/\bAUTOINCREMENT\b/i.test(reportTableDefinition.get().sql)) {
        return;
      }

      addColumnIfMissing("reports", "category", categoryColumn);
      addColumnIfMissing("reports", "status", statusColumn);
      const columns = "id, owner_id, request_id, type, title, location, incident_date, description, created_at, category, status";
      database.exec(`
        CREATE TABLE reports_with_stable_ids (${reportSchema});
        INSERT INTO reports_with_stable_ids (${columns})
          SELECT ${columns} FROM reports;
        DROP TABLE reports;
        ALTER TABLE reports_with_stable_ids RENAME TO reports;
      `);

      const invalidReport = database.prepare("PRAGMA foreign_key_check(reports)").get();
      const invalidPhoto = database.prepare("PRAGMA foreign_key_check(report_photos)").get();
      if (invalidReport || invalidPhoto) {
        throw new Error("Report IDs could not be migrated without breaking database relationships.");
      }
    }, { immediate: true });
  } finally {
    if (foreignKeys) {
      database.exec("PRAGMA foreign_keys = ON");
    }
  }
}

migrateReportIds();

const insertReport = database.prepare(`
  INSERT INTO reports (owner_id, request_id, type, category, title, location, incident_date, description)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT (owner_id, request_id) DO NOTHING
  RETURNING id
`);

const findExistingReport = database.prepare(`
  SELECT reports.id,
    type = ? AND category = ? AND title = ? AND location = ? AND incident_date = ?
      AND description = ? AND report_photos.content IS ? AS matches
  FROM reports
  LEFT JOIN report_photos ON report_photos.report_id = reports.id
  WHERE owner_id = ? AND request_id = ?
`);

const insertPhoto = database.prepare(`
  INSERT INTO report_photos (report_id, mime_type, content) VALUES (?, ?, ?)
`);

const findPhoto = database.prepare(`
  SELECT mime_type, content FROM report_photos WHERE report_id = ?
`);

// Every endpoint that returns reports uses the same public fields.
const publicReportQuery = `
  SELECT reports.id, reports.type, reports.category, reports.status, reports.title,
    reports.location, reports.incident_date AS date, reports.description, reports.created_at,
    users.name AS reporter, report_photos.report_id IS NOT NULL AS has_photo
  FROM reports
  JOIN users ON users.id = reports.owner_id
  LEFT JOIN report_photos ON report_photos.report_id = reports.id
`;

const findReport = database.prepare(`${publicReportQuery} WHERE reports.id = ?`);

function searchText(value) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

database.function("report_search_text", { deterministic: true }, searchText);

const listReports = database.prepare(`${publicReportQuery}
  WHERE reports.status = :status
    AND (:type IS NULL OR reports.type = :type)
    AND (:category IS NULL OR reports.category = :category)
    AND (:search IS NULL
      OR report_search_text(reports.title) LIKE :search ESCAPE '\\'
      OR report_search_text(reports.description) LIKE :search ESCAPE '\\')
  ORDER BY reports.created_at DESC, reports.id DESC
  LIMIT :limit OFFSET :offset
`);

const listOwnReports = database.prepare(`${publicReportQuery}
  WHERE reports.owner_id = ?
  ORDER BY reports.created_at DESC, reports.id DESC
  LIMIT 100
`);

// Both statements only touch a report when it belongs to the signed-in user.
const updateStatus = database.prepare(`
  UPDATE reports SET status = ? WHERE id = ? AND owner_id = ?
`);

const deleteReport = database.prepare(`
  DELETE FROM reports WHERE id = ? AND owner_id = ?
`);

const requestIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const maxPhotoBytes = 5 * 1024 * 1024;
const maxEncodedPhoto = Math.ceil(maxPhotoBytes / 3) * 4;
const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const jpegHeader = Buffer.from([255, 216, 255]);
const pageSize = 12;
const maxPage = 1000;

function reportText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function isValidDate(value) {
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Tirane" });
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && value <= today;
}

function readPhoto(encoded) {
  if (typeof encoded !== "string" || !encoded) {
    return null;
  }
  const bytes = Buffer.from(encoded, "base64");
  return bytes.toString("base64") === encoded ? bytes : null;
}

function photoMimeType(bytes) {
  if (bytes.subarray(0, pngHeader.length).equals(pngHeader)) {
    return "image/png";
  }
  if (bytes.subarray(0, jpegHeader.length).equals(jpegHeader)) {
    return "image/jpeg";
  }
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

function reportResult(id, hasPhoto) {
  return hasPhoto ? { id, photoUrl: photoUrl(id) } : { id };
}

function photoUrl(id) {
  return `/api/njoftimet/${id}/foto`;
}

function publicReport(row) {
  const report = {
    id: row.id,
    type: row.type,
    category: row.category,
    status: row.status,
    title: row.title,
    location: row.location,
    date: row.date,
    description: row.description,
    createdAt: `${row.created_at.replace(" ", "T")}Z`,
    reporter: row.reporter.split(/\s+/)[0],
  };
  return row.has_photo ? { ...report, photoUrl: photoUrl(row.id) } : report;
}

function readListQuery(query) {
  const { lloji, kategoria, statusi, q, faqja } = query;
  if (lloji !== undefined && lloji !== "lost" && lloji !== "found") {
    return null;
  }
  if (statusi !== undefined && !statuses.includes(statusi)) {
    return null;
  }
  if (kategoria !== undefined && !categories.includes(kategoria)) {
    return null;
  }
  if (q !== undefined && (typeof q !== "string" || q.length > 100)) {
    return null;
  }
  const page = faqja === undefined ? 1 : Number(faqja);
  if ((faqja !== undefined && typeof faqja !== "string") || !Number.isSafeInteger(page)
    || page < 1 || page > maxPage) {
    return null;
  }

  const text = searchText(q?.trim() ?? "");
  return {
    type: lloji ?? null,
    category: kategoria ?? null,
    status: statusi ?? "open",
    search: text ? `%${text.replace(/[\\%_]/g, "\\$&")}%` : null,
    page,
  };
}

function readReportId(value) {
  const id = /^[1-9]\d*$/.test(value) ? Number(value) : 0;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function requireReportUser(request, response, next) {
  response.set("Cache-Control", "no-store");
  const user = getSessionUser(request);
  if (!user) {
    return response.status(401).json({ message: "Hyr në llogari për të përdorur raportimet." });
  }
  response.locals.reportUser = user;
  next();
}

const router = express.Router();

router.get("/", (request, response) => {
  const filters = readListQuery(request.query);
  if (!filters) {
    return response.status(400).json({ message: "Filtrat e kërkimit nuk janë të vlefshëm." });
  }

  const rows = listReports.all({
    type: filters.type,
    category: filters.category,
    status: filters.status,
    search: filters.search,
    limit: pageSize + 1,
    offset: (filters.page - 1) * pageSize,
  });
  response.set("Cache-Control", "no-cache");
  response.json({
    items: rows.slice(0, pageSize).map(publicReport),
    page: filters.page,
    hasMore: rows.length > pageSize,
  });
});

router.post("/", requireReportUser, express.json({ limit: "7mb" }), (request, response) => {
  const user = response.locals.reportUser;
  const input = request.body || {};
  const requestId = reportText(input.requestId).toLowerCase();
  const type = input.type;
  const category = input.category;
  const title = reportText(input.title);
  const location = reportText(input.location);
  const date = reportText(input.date);
  const description = reportText(input.description);

  if (!requestIdPattern.test(requestId)) {
    return response.status(400).json({ message: "Raportimi nuk është i vlefshëm. Rifresko faqen dhe provo përsëri." });
  }
  if (type !== "lost" && type !== "found") {
    return response.status(400).json({ message: "Zgjidh nëse e ke humbur ose e ke gjetur sendin." });
  }
  if (!categories.includes(category)) {
    return response.status(400).json({ message: "Zgjidh kategorinë e sendit." });
  }
  if (!title || title.length > 100) {
    return response.status(400).json({ message: "Shkruaj emrin e sendit me deri në 100 karaktere." });
  }
  if (!location || location.length > 140) {
    return response.status(400).json({ message: "Shkruaj vendin me deri në 140 karaktere." });
  }
  if (!isValidDate(date)) {
    return response.status(400).json({ message: "Zgjidh një datë të vlefshme deri në ditën e sotme." });
  }
  if (!description || description.length > 600) {
    return response.status(400).json({ message: "Shkruaj një përshkrim me deri në 600 karaktere." });
  }

  if (typeof input.photo === "string" && input.photo.length > maxEncodedPhoto) {
    return response.status(413).json({ message: "Fotoja duhet të jetë deri në 5 MB." });
  }
  const photo = input.photo == null ? null : readPhoto(input.photo);
  if (photo && photo.length > maxPhotoBytes) {
    return response.status(413).json({ message: "Fotoja duhet të jetë deri në 5 MB." });
  }
  const mimeType = photo ? photoMimeType(photo) : null;
  if (input.photo != null && !mimeType) {
    return response.status(400).json({ message: "Zgjidh një foto JPG, PNG ose WebP." });
  }

  const values = [type, category, title, location, date, description];
  const report = withTransaction(() => {
    const created = insertReport.get(user.id, requestId, ...values);
    if (created && photo) {
      insertPhoto.run(created.id, mimeType, photo);
    }
    return created;
  });
  if (report) {
    return response.status(201).json(reportResult(report.id, Boolean(photo)));
  }

  const existing = findExistingReport.get(...values, photo, user.id, requestId);
  if (existing?.matches) {
    return response.json(reportResult(existing.id, Boolean(photo)));
  }

  response.status(409).json({ message: "Kjo kërkesë është përdorur për një raportim tjetër. Rifresko faqen dhe provo përsëri." });
});

// Registered before "/:id" so "te-miat" is not read as a report id.
router.get("/te-miat", requireReportUser, (_request, response) => {
  const rows = listOwnReports.all(response.locals.reportUser.id);
  response.json({ items: rows.map(publicReport) });
});

router.patch("/:id", requireReportUser, express.json({ limit: "1kb" }), (request, response) => {
  const id = readReportId(request.params.id);
  const { resolved } = request.body || {};
  if (typeof resolved !== "boolean") {
    return response.status(400).json({ message: "Zgjidh nëse sendi është kthyer te pronari." });
  }

  const status = resolved ? "resolved" : "open";
  const result = id ? updateStatus.run(status, id, response.locals.reportUser.id) : null;
  if (!result?.changes) {
    return response.status(404).json({ message: "Ky njoftim nuk u gjet te njoftimet e tua." });
  }
  response.json(publicReport(findReport.get(id)));
});

router.delete("/:id", requireReportUser, (request, response) => {
  const id = readReportId(request.params.id);
  // The photo is deleted with the report (ON DELETE CASCADE).
  const result = id ? deleteReport.run(id, response.locals.reportUser.id) : null;
  if (!result?.changes) {
    return response.status(404).json({ message: "Ky njoftim nuk u gjet te njoftimet e tua." });
  }
  response.sendStatus(204);
});

router.get("/:id", (request, response) => {
  const id = readReportId(request.params.id);
  const report = id ? findReport.get(id) : null;
  if (!report) {
    return response.status(404).json({ message: "Ky njoftim nuk u gjet." });
  }

  response.set("Cache-Control", "no-cache");
  response.json(publicReport(report));
});

router.get("/:id/foto", (request, response) => {
  const id = readReportId(request.params.id);
  const photo = id ? findPhoto.get(id) : null;
  if (!photo) {
    return response.sendStatus(404);
  }

  response.set({
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
  });
  response.type(photo.mime_type).send(Buffer.from(photo.content));
});

router.use((error, _request, response, _next) => {
  if (error.status === 413) {
    return response.status(413).json({ message: "Fotoja duhet të jetë deri në 5 MB." });
  }
  if (error.status === 400) {
    return response.status(error.status).json({ message: "Të dhënat e raportimit nuk janë të vlefshme." });
  }

  console.error(error);
  response.status(500).json({ message: "Raportimi nuk u ruajt. Provo përsëri." });
});

module.exports = router;
