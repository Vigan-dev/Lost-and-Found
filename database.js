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

function withTransaction(operation) {
  database.exec("BEGIN");
  try {
    const result = operation();
    database.exec("COMMIT");
    return result;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

module.exports = { database, withTransaction };
