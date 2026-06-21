const jwt = require("jsonwebtoken");
const db = require("../db");

function readToken(req) {
  const authorization = req.headers.authorization || "";
  return authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
}

async function loadUser(token) {
  const payload = jwt.verify(token, process.env.JWT_SECRET);
  const rows = await db.query(
    `SELECT id, account, name, role, phone, status
     FROM users
     WHERE id = ?
     LIMIT 1`,
    [payload.sub]
  );
  const user = rows[0];
  if (!user || user.status !== "active") {
    const error = new Error("账号不存在或已被禁用。");
    error.status = 401;
    throw error;
  }
  return user;
}

async function authenticate(req, res, next) {
  const token = readToken(req);
  if (!token) return res.status(401).json({ message: "请先登录。" });
  try {
    req.user = await loadUser(token);
    next();
  } catch (error) {
    return res.status(401).json({ message: error.name === "TokenExpiredError" ? "登录已过期，请重新登录。" : "登录凭证无效。" });
  }
}

async function optionalAuth(req, res, next) {
  const token = readToken(req);
  if (!token) return next();
  try {
    req.user = await loadUser(token);
    next();
  } catch {
    return res.status(401).json({ message: "登录凭证无效或账号已禁用。" });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "没有权限执行该操作。" });
    }
    next();
  };
}

module.exports = { authenticate, optionalAuth, requireRole };
