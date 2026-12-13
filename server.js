const express = require("express");
const path = require("node:path");

const app = express();
const port = process.env.PORT || 3000;

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.use(express.static(path.join(__dirname, "public")));

app.listen(port, "127.0.0.1", () => {
  console.log(`Lost and Found: http://127.0.0.1:${port}`);
});
