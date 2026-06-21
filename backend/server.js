require("dotenv").config();

const express = require("express");
const cors = require("cors");
const db = require("./src/db");

if (!process.env.JWT_SECRET) {
  console.error("缺少 JWT_SECRET，请复制 .env.example 为 .env 并完成配置。");
  process.exit(1);
}

const app = express();
const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("该来源未被 CORS_ORIGIN 允许。"));
  }
}));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", async (req, res, next) => {
  try {
    await db.query("SELECT 1 AS ok");
    res.json({ status: "ok", database: "connected", time: new Date().toISOString() });
  } catch (error) {
    next(error);
  }
});

app.use("/api/auth", require("./src/routes/auth"));
app.use("/api/users", require("./src/routes/users"));
app.use("/api/items", require("./src/routes/items"));
app.use("/api/orders", require("./src/routes/orders"));
app.use("/api/disputes", require("./src/routes/disputes"));

app.use((req, res) => {
  res.status(404).json({ message: "接口不存在。" });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  console.error(error);
  const status = error.status || (error.code === "ER_DUP_ENTRY" ? 409 : 500);
  const message = status >= 500 && process.env.NODE_ENV === "production"
    ? "服务器内部错误。"
    : error.message || "服务器内部错误。";
  res.status(status).json({ message });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`Campus Market API running at http://localhost:${port}`);
});
