const express = require("express");
const db = require("../db");
const { authenticate, optionalAuth, requireRole } = require("../middleware/auth");

const router = express.Router();

const itemColumns = `
  i.id, i.title, i.category, i.price, i.condition_label AS conditionLabel,
  i.description, i.pickup_location AS pickupLocation, i.contact,
  i.status, i.review_note AS reviewNote, i.views,
  i.publisher_id AS publisherId, u.name AS publisherName,
  i.created_at AS createdAt, i.updated_at AS updatedAt`;

function cleanItem(item, user, canSeeContact = false) {
  if (!item) return item;
  const owner = user && Number(user.id) === Number(item.publisherId);
  return {
    ...item,
    contact: owner || user?.role === "admin" || canSeeContact ? item.contact : null
  };
}

router.get("/", optionalAuth, async (req, res, next) => {
  try {
    const { status = "", category = "", search = "", scope = "" } = req.query;
    const limit = Math.min(Math.max(Number(req.query.limit || 100), 1), 100);
    const conditions = [];
    const params = [];
    const user = req.user;

    if (user?.role === "admin") {
      if (status) {
        conditions.push("i.status = ?");
        params.push(status);
      }
    } else if (user?.role === "student" && scope === "mine") {
      conditions.push("i.publisher_id = ?");
      params.push(user.id);
      if (status) {
        conditions.push("i.status = ?");
        params.push(status);
      }
    } else if (user?.role === "student") {
      conditions.push("(i.status IN ('published','sold') OR i.publisher_id = ?)");
      params.push(user.id);
      if (status) {
        conditions.push("i.status = ?");
        params.push(status);
      }
    } else {
      conditions.push("i.status IN ('published','sold')");
      if (status) {
        conditions.push("i.status = ?");
        params.push(status);
      }
    }

    if (category && category !== "全部") {
      conditions.push("i.category = ?");
      params.push(category);
    }
    if (search) {
      conditions.push("(i.title LIKE ? OR i.category LIKE ? OR i.description LIKE ? OR i.pickup_location LIKE ? OR u.name LIKE ?)");
      const keyword = `%${String(search).trim()}%`;
      params.push(keyword, keyword, keyword, keyword, keyword);
    }

    params.push(limit);
    const items = await db.query(
      `SELECT ${itemColumns}
       FROM items i
       JOIN users u ON u.id = i.publisher_id
       ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
       ORDER BY i.created_at DESC
       LIMIT ?`,
      params
    );
    res.json({ items: items.map((item) => cleanItem(item, user)) });
  } catch (error) {
    next(error);
  }
});

router.get("/:id", optionalAuth, async (req, res, next) => {
  try {
    const rows = await db.query(
      `SELECT ${itemColumns}
       FROM items i
       JOIN users u ON u.id = i.publisher_id
       WHERE i.id = ?
       LIMIT 1`,
      [req.params.id]
    );
    const item = rows[0];
    if (!item) return res.status(404).json({ message: "商品不存在。" });

    const owner = req.user && Number(req.user.id) === Number(item.publisherId);
    let participant = false;
    if (req.user?.role === "student") {
      const orders = await db.query(
        `SELECT id
         FROM orders
         WHERE item_id = ?
           AND (buyer_id = ? OR seller_id = ?)
           AND status NOT IN ('pending_payment', 'cancelled')
         LIMIT 1`,
        [item.id, req.user.id, req.user.id]
      );
      participant = Boolean(orders[0]);
    }
    const publicVisible = ["published", "sold"].includes(item.status);
    if (!publicVisible && !owner && !participant && req.user?.role !== "admin") {
      return res.status(404).json({ message: "商品不存在或暂无权限查看。" });
    }

    await db.query("UPDATE items SET views = views + 1 WHERE id = ?", [item.id]);
    item.views += 1;
    res.json({ item: cleanItem(item, req.user, participant) });
  } catch (error) {
    next(error);
  }
});

router.post("/", authenticate, requireRole("student"), async (req, res, next) => {
  try {
    const { title, category, price, conditionLabel, description = "", pickupLocation, contact } = req.body || {};
    const validCategories = ["书籍", "电子产品", "生活用品", "服饰", "运动", "其他"];
    if (!title || !validCategories.includes(category) || !conditionLabel || !pickupLocation || !contact) {
      return res.status(400).json({ message: "请完整填写商品必填信息。" });
    }
    if (!Number.isFinite(Number(price)) || Number(price) <= 0 || Number(price) > 999999.99) {
      return res.status(400).json({ message: "商品价格不合法。" });
    }
    const result = await db.query(
      `INSERT INTO items
       (publisher_id, title, category, price, condition_label, description, pickup_location, contact, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        req.user.id,
        String(title).trim().slice(0, 120),
        category,
        Number(price),
        String(conditionLabel).trim().slice(0, 40),
        String(description).trim().slice(0, 2000),
        String(pickupLocation).trim().slice(0, 180),
        String(contact).trim().slice(0, 100)
      ]
    );
    res.status(201).json({ message: "商品已提交审核。", itemId: result.insertId });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id/status", authenticate, requireRole("admin"), async (req, res, next) => {
  try {
    const { status, reviewNote = "" } = req.body || {};
    if (!["pending", "published", "withdrawn", "rejected"].includes(status)) {
      return res.status(400).json({ message: "管理员设置的商品状态不合法。" });
    }
    const result = await db.query(
      `UPDATE items
       SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [status, String(reviewNote).slice(0, 500), req.user.id, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ message: "商品不存在。" });
    res.json({ message: "商品状态已更新。" });
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", authenticate, requireRole("student"), async (req, res, next) => {
  try {
    const result = await db.query(
      `UPDATE items
       SET status = 'withdrawn', updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND publisher_id = ? AND status = 'pending'`,
      [req.params.id, req.user.id]
    );
    if (!result.affectedRows) return res.status(400).json({ message: "只能撤销自己待审核的商品。" });
    res.json({ message: "商品已撤销。" });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
