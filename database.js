const { mkdirSync } = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const defaultDatabase = path.join(__dirname, "data", "lost-found.sqlite");
const databasePath = process.env.LOST_FOUND_DB || defaultDatabase;
if (databasePath !== ":memory:") {
  mkdirSync(path.dirname(databasePath), { recursive: true });
}

const database = new DatabaseSync(databasePath);
database.exec("PRAGMA busy_timeout = 5000");

// CREATE TABLE IF NOT EXISTS does not change a table that already exists,
// so new columns are added here for databases created before them.
// Only call this with table and column names written in the code.
function addColumnIfMissing(table, column, definition) {
  const columns = database.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((info) => info.name === column)) {
    database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

// Turns ["a", "b"] into 'a', 'b' for CHECK (column IN (...)).
// Only call this with values written in the code.
function sqlList(values) {
  return values.map((value) => `'${value}'`).join(", ");
}

function withTransaction(operation, { immediate = false } = {}) {
  database.exec(immediate ? "BEGIN IMMEDIATE" : "BEGIN");
  try {
    const result = operation();
    database.exec("COMMIT");
    return result;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

module.exports = { database, addColumnIfMissing, sqlList, withTransaction };
