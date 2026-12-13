const express = require("express");
const path = require("node:path");
const { authRouter } = require("./auth");
const reportsRouter = require("./reports");

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.use("/api/auth", authRouter);
app.use("/api/njoftimet", reportsRouter);
app.use(express.static(path.join(__dirname, "public")));

const server = app.listen(port, "127.0.0.1");
server.on("listening", () => {
  console.log(`Lost and Found: http://127.0.0.1:${server.address().port}`);
});
server.on("error", (error) => {
  console.error(`Serveri nuk u hap: ${error.message}`);
  process.exitCode = 1;
});
