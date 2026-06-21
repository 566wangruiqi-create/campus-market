const express = require("express");
const db = require("../db");
const { authenticate, optionalAuth, requireRole } = require("../middleware/auth");

const router = express.Router();

const VALID_CATEGORIES = ["书籍", "电子产品", "生活用品", "服饰", "运动", "其他"];
const ADMIN_ITEM_STATUSES = ["pending", "published", "withdrawn", "rejected"];

const ITEM_SELECT_FIELDS = `
  i.id,
  i.publisher_id AS publisherId,
  i.title,
  i.category,
  i.price,
  i.condition_label AS conditionLabel,
  i.description,
  i.pickup_location AS pickupLocation,
  i.contact,
  i.status,
  i.review_note AS reviewNote,
  i.reviewed_by AS reviewedBy,
  i.reviewed_at AS reviewedAt,
  i.views,
  i.created_at AS createdAt,
  i.updated_at AS updatedAt,
  u.name AS publisherName
`;

function normalizeText(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function hasFilter(value) {
  return value !== "" && value !== "全部";
}

function sanitizeParams(params) {
  return params.map((value) => (value === undefined ? null : value));
}

function hideContact(item, user, canSeeContact = false) {
  if (!item) return item;
  const isOwner = user && Number(user.id) === Number(item.publisherId);
  const canView = isOwner || user?.role === "admin" || canSeeContact;
  return { ...item, contact: canView ? item.contact : null };
}

async function findItemById(id) {
  const rows = await db.query(
    `SELECT ${ITEM_SELECT_FIELDS}
     FROM items i
     JOIN users u ON u.id = i.publisher_id
     WHERE i.id = ?
     LIMIT 1`,
    sanitizeParams([id])
  );
  return rows[0] || null;
}

// GET /api/items
router.get("/", optionalAuth, async (req, res, next) => {
  try {
    const status = normalizeText(req.query.status);
    const category = normalizeText(req.query.category);
    const keyword = normalizeText(req.query.keyword ?? req.query.search);
    const scope = normalizeText(req.query.scope);
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isInteger(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 100)
      : 100;

    const conditions = [];
    const params = [];

    if (req.user?.role === "admin") {
      if (hasFilter(status)) {
        conditions.push("i.status = ?");
        params.push(status);
      }
    } else if (req.user?.role === "student" && scope === "mine") {
      conditions.push("i.publisher_id = ?");
      params.push(req.user.id);

      if (hasFilter(status)) {
        conditions.push("i.status = ?");
        params.push(status);
      }
    } else if (req.user?.role === "student") {
      conditions.push("(i.status IN ('published', 'sold') OR i.publisher_id = ?)");
      params.push(req.user.id);

      if (hasFilter(status)) {
        conditions.push("i.status = ?");
        params.push(status);
      }
    } else {
      conditions.push("i.status IN ('published', 'sold')");

      if (hasFilter(status)) {
        conditions.push("i.status = ?");
        params.push(status);
      }
    }

    if (hasFilter(category)) {
      conditions.push("i.category = ?");
      params.push(category);
    }

    if (hasFilter(keyword)) {
      const likeKeyword = `%${keyword}%`;
      conditions.push(`(
        i.title LIKE ?
        OR i.category LIKE ?
        OR i.description LIKE ?
        OR i.pickup_location LIKE ?
        OR u.name LIKE ?
      )`);
      params.push(likeKeyword, likeKeyword, likeKeyword, likeKeyword, likeKeyword);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = await db.query(
      `SELECT ${ITEM_SELECT_FIELDS}
       FROM items i
       JOIN users u ON u.id = i.publisher_id
       ${whereClause}
       ORDER BY i.created_at DESC
       LIMIT ${limit}`,
      sanitizeParams(params)
    );

    res.json({
      items: rows.map((item) => hideContact(item, req.user))
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/items/:id
router.get("/:id", optionalAuth, async (req, res, next) => {
  try {
    const itemId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      return res.status(400).json({ message: "商品 ID 不合法。" });
    }

    const item = await findItemById(itemId);
    if (!item) {
      return res.status(404).json({ message: "商品不存在。" });
    }

    const isOwner = req.user && Number(req.user.id) === Number(item.publisherId);
    const isAdmin = req.user?.role === "admin";
    let isOrderParticipant = false;

    if (req.user?.role === "student") {
      const orders = await db.query(
        `SELECT id
         FROM orders
         WHERE item_id = ?
           AND (buyer_id = ? OR seller_id = ?)
           AND status NOT IN ('pending_payment', 'cancelled')
         LIMIT 1`,
        sanitizeParams([itemId, req.user.id, req.user.id])
      );
      isOrderParticipant = Boolean(orders[0]);
    }

    const isPublic = ["published", "sold"].includes(item.status);
    if (!isPublic && !isOwner && !isAdmin && !isOrderParticipant) {
      return res.status(404).json({ message: "商品不存在或暂无权限查看。" });
    }

    await db.query(
      "UPDATE items SET views = views + 1 WHERE id = ?",
      sanitizeParams([itemId])
    );
    item.views = Number(item.views || 0) + 1;

    res.json({
      item: hideContact(item, req.user, isOrderParticipant)
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/items
router.post("/", authenticate, requireRole("student"), async (req, res, next) => {
  try {
    const title = normalizeText(req.body?.title);
    const category = normalizeText(req.body?.category);
    const conditionLabel = normalizeText(req.body?.conditionLabel);
    const description = normalizeText(req.body?.description);
    const pickupLocation = normalizeText(req.body?.pickupLocation);
    const contact = normalizeText(req.body?.contact);
    const price = Number(req.body?.price);

    if (!title || !category || !conditionLabel || !pickupLocation || !contact) {
      return res.status(400).json({ message: "请完整填写商品必填信息。" });
    }
    if (!VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({ message: "商品分类不合法。" });
    }
    if (!Number.isFinite(price) || price <= 0 || price > 999999.99) {
      return res.status(400).json({ message: "商品价格不合法。" });
    }

    const result = await db.query(
      `INSERT INTO items (
        publisher_id,
        title,
        category,
        price,
        condition_label,
        description,
        pickup_location,
        contact,
        status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      sanitizeParams([
        req.user.id,
        title.slice(0, 120),
        category,
        price,
        conditionLabel.slice(0, 40),
        description.slice(0, 2000),
        pickupLocation.slice(0, 180),
        contact.slice(0, 100)
      ])
    );

    res.status(201).json({
      message: "商品已提交审核。",
      itemId: result.insertId
    });
  } catch (error) {
    next(error);
  }
});

// PATCH /api/items/:id/status
router.patch("/:id/status", authenticate, requireRole("admin"), async (req, res, next) => {
  try {
    const itemId = Number.parseInt(req.params.id, 10);
    const status = normalizeText(req.body?.status);
    const reviewNote = normalizeText(req.body?.reviewNote);

    if (!Number.isInteger(itemId) || itemId <= 0) {
      return res.status(400).json({ message: "商品 ID 不合法。" });
    }
    if (!ADMIN_ITEM_STATUSES.includes(status)) {
      return res.status(400).json({ message: "商品状态不合法。" });
    }

    const result = await db.query(
      `UPDATE items
       SET status = ?,
           review_note = ?,
           reviewed_by = ?,
           reviewed_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      sanitizeParams([
        status,
        reviewNote.slice(0, 500),
        req.user.id,
        itemId
      ])
    );

    if (!result.affectedRows) {
      return res.status(404).json({ message: "商品不存在。" });
    }

    res.json({ message: "商品状态已更新。" });
  } catch (error) {
    next(error);
  }
});

// 保留原有“学生撤销待审核商品”业务。
router.delete("/:id", authenticate, requireRole("student"), async (req, res, next) => {
  try {
    const itemId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      return res.status(400).json({ message: "商品 ID 不合法。" });
    }

    const result = await db.query(
      `UPDATE items
       SET status = 'withdrawn',
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?
         AND publisher_id = ?
         AND status = 'pending'`,
      sanitizeParams([itemId, req.user.id])
    );

    if (!result.affectedRows) {
      return res.status(400).json({ message: "只能撤销自己待审核的商品。" });
    }

    res.json({ message: "商品已撤销。" });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
