// Fills the database with demo accounts and reports: npm run seed
// Running it again does nothing, because it stops when the demo accounts exist.
const { randomBytes, randomUUID } = require("node:crypto");
const { hashPassword } = require("../auth");
require("../reports"); // creates the reports table and its columns
const { database, withTransaction } = require("../database");

const demoPassword = "demo1234";

const demoUsers = [
  { name: "Arta Krasniqi", email: "arta@demo.test", faculty: "computer-science", role: "student" },
  { name: "Blerim Gashi", email: "blerim@demo.test", faculty: "economics", role: "student" },
  { name: "Era Hoxha", email: "era@demo.test", faculty: "law", role: "staff" },
];

// daysAgo: when the item was lost or found. hoursAgo: when the report was posted.
const demoReports = [
  {
    owner: 0, type: "found", category: "documents", daysAgo: 0, hoursAgo: 1,
    title: "Kuletë kafe me dokumente",
    location: "Korridori i katit të parë",
    description: "Brenda ka letërnjoftim. Pronari mund ta marrë te recepsioni duke treguar emrin.",
  },
  {
    owner: 1, type: "lost", category: "electronics", daysAgo: 1, hoursAgo: 5,
    title: "Kufje bluetooth të bardha",
    location: "Biblioteka, salla e leximit",
    description: "Kufje në kuti të bardhë, me një ngjitëse të vogël blu në kuti.",
  },
  {
    owner: 2, type: "found", category: "documents", daysAgo: 1, hoursAgo: 9,
    title: "Kartelë studenti",
    location: "Kafeteria e fakultetit",
    description: "U gjet pranë arkës. E kam dorëzuar te recepsioni.",
  },
  {
    owner: 0, type: "lost", category: "keys", daysAgo: 2, hoursAgo: 26,
    title: "Tufë çelësash me varëse të kuqe",
    location: "Parkingu para fakultetit",
    description: "Tre çelësa dhe një varëse e kuqe në formë zemre.",
  },
  {
    owner: 1, type: "found", category: "electronics", daysAgo: 2, hoursAgo: 30,
    title: "Karikues laptopi USB-C",
    location: "Laboratori i kompjuterëve, kati 2",
    description: "Karikues 65W, i lënë në prizë pas ligjëratës së fundit.",
  },
  {
    owner: 2, type: "found", category: "clothing", daysAgo: 3, hoursAgo: 50,
    title: "Xhaketë e zezë dimërore",
    location: "Amfiteatri 1",
    description: "Madhësia M, me një shall gri në xhep.",
  },
  {
    owner: 0, type: "lost", category: "bags", daysAgo: 4, hoursAgo: 75,
    title: "Çantë shpine gri",
    location: "Stacioni i autobusit pranë fakultetit",
    description: "Brenda ka një fletore matematike dhe një kuti me lapsa.",
  },
  {
    owner: 1, type: "lost", category: "other", daysAgo: 5, hoursAgo: 100,
    title: "Shishe uji metalike e gjelbër",
    location: "Salla e sportit",
    description: "Ka disa ngjitëse me logo. Ka vlerë sentimentale për mua.",
  },
  {
    owner: 2, type: "lost", category: "electronics", daysAgo: 6, hoursAgo: 130, status: "resolved",
    title: "Telefon me mbështjellës të zi",
    location: "Salla 204",
    description: "U gjet dhe m'u kthye. Faleminderit!",
  },
];

const findUser = database.prepare("SELECT id FROM users WHERE email = ?");
const addUser = database.prepare(`
  INSERT INTO users (name, email, faculty, role, salt, password_hash) VALUES (?, ?, ?, ?, ?, ?)
`);
const addReport = database.prepare(`
  INSERT INTO reports (owner_id, request_id, type, category, status, title, location,
    incident_date, description, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))
`);

// A date some days back, in the same time zone the server uses for "today".
function dateDaysAgo(days) {
  const date = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return date.toLocaleDateString("sv-SE", { timeZone: "Europe/Tirane" });
}

async function seed() {
  if (findUser.get(demoUsers[0].email)) {
    console.log("Të dhënat demo ekzistojnë tashmë. Asgjë nuk u shtua.");
    return;
  }

  // Hashing is slow, so it happens before the transaction starts.
  const hashedUsers = await Promise.all(demoUsers.map(async (user) => {
    const salt = randomBytes(16).toString("hex");
    const hash = await hashPassword(demoPassword, salt);
    return { ...user, salt, hash: hash.toString("hex") };
  }));

  withTransaction(() => {
    const userIds = hashedUsers.map((user) =>
      addUser.run(user.name, user.email, user.faculty, user.role, user.salt, user.hash).lastInsertRowid);

    for (const report of demoReports) {
      addReport.run(
        userIds[report.owner], randomUUID(), report.type, report.category,
        report.status || "open", report.title, report.location,
        dateDaysAgo(report.daysAgo), report.description, `-${report.hoursAgo} hours`,
      );
    }
  });

  console.log(`U shtuan ${demoUsers.length} llogari dhe ${demoReports.length} njoftime.`);
  console.log(`Hyr me ${demoUsers.map((user) => user.email).join(", ")} dhe fjalëkalimin ${demoPassword}`);
}

seed().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
