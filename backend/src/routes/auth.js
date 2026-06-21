const crypto = require("crypto");
const express = require("express");
const jwt = require("jsonwebtoken");
const db = require("../db");
const { authenticate } = require("../middleware/auth");

const router = express.Router();

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || "").split(":");
  if (!salt || !hash) return false;
  const calculated = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hash, "hex");
  return expected.length === calculated.length && crypto.timingSafeEqual(expected, calculated);
}

function publicUser(user) {
  return {
    id: user.id,
    account: user.account,
    name: user.name,
    role: user.role,
    phone: user.phone,
    status: user.status
  };
}

router.post("/login", async (req, res, next) => {
  try {
    const { account, password, role } = req.body || {};
    if (!account || !password || !["student", "admin"].includes(role)) {
      return res.status(400).json({ message: "账号、密码和角色不能为空。" });
    }
    const rows = await db.query(
      `SELECT id, account, password_hash, name, role, phone, status
       FROM users
       WHERE account = ?
       LIMIT 1`,
      [String(account).trim()]
    );
    const user = rows[0];
    if (!user || user.role !== role || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ message: "账号、密码或角色选择不正确。" });
    }
    if (user.status !== "active") {
      return res.status(403).json({ message: "账号已被禁用，请联系管理员。" });
    }
    const token = jwt.sign(
      { sub: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );
    res.json({ token, user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

router.get("/me", authenticate, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

module.exports = router;
