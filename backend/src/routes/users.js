const express = require("express");
const db = require("../db");
const { authenticate, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate, requireRole("admin"));

router.get("/admin/stats", async (req, res, next) => {
  try {
    const rows = await db.query(`
      SELECT
        (SELECT COUNT(*) FROM users) AS users,
        (SELECT COUNT(*) FROM items WHERE status = 'pending') AS pendingItems,
        (SELECT COUNT(*) FROM orders WHERE status IN ('waiting_place','placed','picked','disputed')) AS activeOrders,
        (SELECT COUNT(*) FROM disputes WHERE status = 'pending') AS pendingDisputes
    `);
    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const users = await db.query(
      `SELECT id, account, name, role, phone, status, created_at AS createdAt
       FROM users
       ORDER BY role = 'admin' DESC, created_at ASC`
    );
    res.json({ users });
  } catch (error) {
    next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const rows = await db.query(
      `SELECT u.id, u.account, u.name, u.role, u.phone, u.status, u.created_at AS createdAt,
        (SELECT COUNT(*) FROM items i WHERE i.publisher_id = u.id) AS publishCount,
        (SELECT COUNT(*) FROM orders o WHERE o.buyer_id = u.id) AS buyCount,
        (SELECT COUNT(*) FROM orders o WHERE o.seller_id = u.id) AS sellCount
       FROM users u
       WHERE u.id = ?
       LIMIT 1`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ message: "用户不存在。" });
    res.json({ user: rows[0] });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id/status", async (req, res, next) => {
  try {
    const status = req.body?.status;
    if (!["active", "disabled"].includes(status)) {
      return res.status(400).json({ message: "用户状态不合法。" });
    }
    const users = await db.query("SELECT id, role FROM users WHERE id = ? LIMIT 1", [req.params.id]);
    if (!users[0]) return res.status(404).json({ message: "用户不存在。" });
    if (users[0].role === "admin") return res.status(400).json({ message: "管理员账号不可禁用。" });
    await db.query("UPDATE users SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [status, req.params.id]);
    res.json({ message: status === "active" ? "用户已启用。" : "用户已禁用。" });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
