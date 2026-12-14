const { createHash, randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const { promisify } = require("node:util");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { database, addColumnIfMissing, sqlList, withTransaction } = require("./database");

const faculties = [
  "computer-science", "engineering", "economics", "law",
  "medicine", "languages", "arts", "other",
];
const roles = ["student", "staff"];

database.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
`);
addColumnIfMissing("users", "faculty",
  `TEXT NOT NULL DEFAULT 'other' CHECK (faculty IN (${sqlList(faculties)}))`);
addColumnIfMissing("users", "role",
  `TEXT NOT NULL DEFAULT 'student' CHECK (role IN (${sqlList(roles)}))`);

const addUser = database.prepare(`
  INSERT INTO users (name, email, faculty, role, salt, password_hash) VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT (email) DO NOTHING
`);
const findUser = database.prepare("SELECT * FROM users WHERE email = ?");
const addSession = database.prepare("INSERT INTO sessions VALUES (?, ?, ?)");
const deleteSession = database.prepare("DELETE FROM sessions WHERE token_hash = ?");
const deleteExpired = database.prepare("DELETE FROM sessions WHERE expires_at <= ?");
const findSessionUser = database.prepare(`
  SELECT users.id, users.name, users.email, users.faculty, users.role FROM sessions
  JOIN users ON users.id = sessions.user_id
  WHERE sessions.token_hash = ? AND sessions.expires_at > ?
`);

const sessionCookie = "lost_found_session";
const sessionLifetime = 8 * 60 * 60 * 1000;
const rememberedLifetime = 30 * 24 * 60 * 60 * 1000;
const scryptAsync = promisify(scrypt);
const scryptOptions = { N: 2 ** 14, r: 8, p: 5, maxmem: 32 * 1024 * 1024 };
const dummySalt = randomBytes(16).toString("hex");
const dummyHash = Buffer.alloc(64);
const loginError = { message: "Emaili ose fjalëkalimi nuk është i saktë." };

function hashPassword(password, salt) {
  return scryptAsync(password, salt, 64, scryptOptions);
}

function getTokenHash(request) {
  const match = (request.headers.cookie || "").match(
    /(?:^|;\s*)lost_found_session=([a-f0-9]{64})(?=;|$)/
  );
  return match ? createHash("sha256").update(match[1]).digest("hex") : null;
}

// The account fields the browser is allowed to see.
function publicUser(user) {
  return { name: user.name, email: user.email, faculty: user.faculty, role: user.role };
}

function getSessionUser(request) {
  return findSessionUser.get(getTokenHash(request), Date.now());
}

function cookieOptions(request) {
  return { httpOnly: true, sameSite: "strict", secure: request.secure, path: "/" };
}

// "Remember me" keeps the session for 30 days. Without it the cookie has no
// maxAge, so the browser drops it when it closes, and the server ends the
// session after 8 hours at the latest.
function createSession(request, userId, remember = false) {
  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const now = Date.now();
  const lifetime = remember ? rememberedLifetime : sessionLifetime;

  deleteExpired.run(now);
  deleteSession.run(getTokenHash(request));
  addSession.run(tokenHash, userId, now + lifetime);
  return token;
}

function setSessionCookie(request, response, token, remember = false) {
  const options = cookieOptions(request);
  response.cookie(sessionCookie, token, remember ? { ...options, maxAge: rememberedLifetime } : options);
}

const router = express.Router();
const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Ke bërë shumë përpjekje. Provo sërish pas disa minutash." },
});

router.use((_request, response, next) => {
  response.set("Cache-Control", "no-store");
  next();
});
router.use(express.json({ limit: "8kb" }));

router.post("/register", authLimit, async (request, response) => {
  const { name, email, faculty, role, terms, password } = request.body || {};
  const fullName = typeof name === "string" ? name.trim() : "";
  const address = typeof email === "string" ? email.trim().toLowerCase() : "";

  if (fullName.length < 2 || fullName.length > 80) {
    return response.status(400).json({ message: "Shkruaj një emër prej 2 deri në 80 karaktere." });
  }
  if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    return response.status(400).json({ message: "Shkruaj një adresë emaili të vlefshme." });
  }
  if (!faculties.includes(faculty)) {
    return response.status(400).json({ message: "Zgjidh fakultetin." });
  }
  if (!roles.includes(role)) {
    return response.status(400).json({ message: "Zgjidh nëse je student apo staf." });
  }
  if (terms !== true) {
    return response.status(400).json({ message: "Duhet të pranosh që emri yt të shfaqet te njoftimet." });
  }
  if (typeof password !== "string" || password.length < 6 || password.length > 128) {
    return response.status(400).json({ message: "Fjalëkalimi duhet të ketë nga 6 deri në 128 karaktere." });
  }

  const salt = randomBytes(16).toString("hex");
  const passwordHash = await hashPassword(password, salt);
  const token = withTransaction(() => {
    const result = addUser.run(fullName, address, faculty, role, salt, passwordHash.toString("hex"));
    return result.changes === 0 ? null : createSession(request, result.lastInsertRowid);
  });
  if (!token) {
    return response.status(409).json({ message: "Ky email është regjistruar tashmë. Mund të hysh me të." });
  }

  setSessionCookie(request, response, token);
  response.status(201).json({ message: "Llogaria u krijua." });
});

router.post("/login", authLimit, async (request, response) => {
  const { email, password, remember } = request.body || {};
  const address = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!address || address.length > 254 || typeof password !== "string" || !password || password.length > 128) {
    return response.status(400).json(loginError);
  }

  const user = findUser.get(address);
  const expected = user ? Buffer.from(user.password_hash, "hex") : dummyHash;
  const actual = await hashPassword(password, user?.salt || dummySalt);
  if (!timingSafeEqual(actual, expected) || !user) {
    return response.status(401).json(loginError);
  }

  const rememberUser = remember === true;
  const token = withTransaction(() => createSession(request, user.id, rememberUser));
  setSessionCookie(request, response, token, rememberUser);
  response.json({ user: publicUser(user) });
});

router.get("/session", (request, response) => {
  const user = getSessionUser(request);
  response.json({ user: user ? publicUser(user) : null });
});

router.delete("/session", (request, response) => {
  deleteSession.run(getTokenHash(request));
  response.clearCookie(sessionCookie, cookieOptions(request));
  response.sendStatus(204);
});

router.use((error, _request, response, _next) => {
  if (error.status === 400 || error.status === 413) {
    return response.status(error.status).json({ message: "Të dhënat e formularit nuk janë të vlefshme." });
  }

  console.error(error);
  response.status(500).json({ message: "Pati një problem me serverin. Provo sërish." });
});

module.exports = { authRouter: router, getSessionUser, hashPassword };
