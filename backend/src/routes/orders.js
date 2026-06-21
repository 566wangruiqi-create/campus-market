const crypto = require("crypto");
const express = require("express");
const db = require("../db");
const { authenticate, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate, requireRole("student"));

const orderColumns = `
  o.id, o.order_no AS orderNo, o.item_id AS itemId, o.amount,
  o.buyer_id AS buyerId, buyer.name AS buyerName, o.buyer_contact AS buyerContact,
  o.seller_id AS sellerId, seller.name AS sellerName, o.seller_contact AS sellerContact,
  o.pickup_location AS pickupLocation, o.note, o.status,
  o.paid_at AS paidAt, o.created_at AS createdAt, o.updated_at AS updatedAt,
  i.title AS itemTitle, i.category AS itemCategory`;

async function getOrder(id, userId) {
  const rows = await db.query(
    `SELECT ${orderColumns}
     FROM orders o
     JOIN items i ON i.id = o.item_id
     JOIN users buyer ON buyer.id = o.buyer_id
     JOIN users seller ON seller.id = o.seller_id
     WHERE o.id = ? AND (o.buyer_id = ? OR o.seller_id = ?)
     LIMIT 1`,
    [id, userId, userId]
  );
  const order = rows[0];
  if (order && order.status === "pending_payment" && Number(order.buyerId) !== Number(userId)) {
    return null;
  }
  return order;
}

function createOrderNo() {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `CM${date}${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

router.get("/", async (req, res, next) => {
  try {
    const scope = req.query.scope || "all";
    const conditions = ["(o.buyer_id = ? OR (o.seller_id = ? AND o.status <> 'pending_payment'))"];
    const params = [req.user.id, req.user.id];

    if (scope === "buying") {
      conditions.push("o.buyer_id = ?");
      params.push(req.user.id);
    } else if (scope === "selling") {
      conditions.push("o.seller_id = ?", "o.status <> 'pending_payment'");
      params.push(req.user.id);
    } else if (scope === "doing") {
      conditions.push("o.status NOT IN ('completed','cancelled')");
    } else if (scope === "completed") {
      conditions.push("o.status = 'completed'");
    }

    const orders = await db.query(
      `SELECT ${orderColumns}
       FROM orders o
       JOIN items i ON i.id = o.item_id
       JOIN users buyer ON buyer.id = o.buyer_id
       JOIN users seller ON seller.id = o.seller_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY o.created_at DESC`,
      params
    );
    res.json({
      orders: orders.map((order) => ({
        ...order,
        sellerContact: order.status === "pending_payment" ? null : order.sellerContact
      }))
    });
  } catch (error) {
    next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const { itemId, buyerContact, note = "" } = req.body || {};
    if (!Number(itemId) || !String(buyerContact || "").trim()) {
      return res.status(400).json({ message: "商品和买家联系方式不能为空。" });
    }

    const orderId = await db.transaction(async (connection) => {
      const [items] = await connection.execute(
        `SELECT i.id, i.publisher_id AS publisherId, i.price, i.pickup_location AS pickupLocation,
                i.contact, i.status, u.status AS sellerStatus
         FROM items i
         JOIN users u ON u.id = i.publisher_id
         WHERE i.id = ?
         FOR UPDATE`,
        [itemId]
      );
      const item = items[0];
      if (!item || item.status !== "published" || item.sellerStatus !== "active") {
        const error = new Error("该商品当前不可购买。");
        error.status = 409;
        throw error;
      }
      if (Number(item.publisherId) === Number(req.user.id)) {
        const error = new Error("不能购买自己发布的商品。");
        error.status = 400;
        throw error;
      }
      const [existing] = await connection.execute(
        `SELECT id FROM orders
         WHERE item_id = ? AND buyer_id = ? AND status = 'pending_payment'
         LIMIT 1`,
        [itemId, req.user.id]
      );
      if (existing[0]) return existing[0].id;

      const [result] = await connection.execute(
        `INSERT INTO orders
         (order_no, item_id, buyer_id, seller_id, amount, buyer_contact, seller_contact, pickup_location, note, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_payment')`,
        [
          createOrderNo(),
          item.id,
          req.user.id,
          item.publisherId,
          item.price,
          String(buyerContact).trim().slice(0, 100),
          item.contact,
          item.pickupLocation,
          String(note).trim().slice(0, 500)
        ]
      );
      return result.insertId;
    });

    const order = await getOrder(orderId, req.user.id);
    res.status(201).json({ message: "待支付订单已创建。", order: { ...order, sellerContact: null } });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/pay", async (req, res, next) => {
  try {
    await db.transaction(async (connection) => {
      const [orders] = await connection.execute(
        "SELECT id, item_id AS itemId, buyer_id AS buyerId, status FROM orders WHERE id = ? FOR UPDATE",
        [req.params.id]
      );
      const order = orders[0];
      if (!order || Number(order.buyerId) !== Number(req.user.id)) {
        const error = new Error("订单不存在。");
        error.status = 404;
        throw error;
      }
      if (order.status !== "pending_payment") {
        if (order.status === "waiting_place") return;
        const error = new Error("订单当前不可支付。");
        error.status = 409;
        throw error;
      }

      const [items] = await connection.execute("SELECT id, status FROM items WHERE id = ? FOR UPDATE", [order.itemId]);
      if (!items[0] || items[0].status !== "published") {
        const error = new Error("商品已被购买或状态发生变化，支付失败。");
        error.status = 409;
        throw error;
      }
      await connection.execute(
        "UPDATE orders SET status = 'waiting_place', paid_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [order.id]
      );
      await connection.execute(
        "UPDATE items SET status = 'trading', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [order.itemId]
      );
      await connection.execute(
        "UPDATE orders SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE item_id = ? AND id <> ? AND status = 'pending_payment'",
        [order.itemId, order.id]
      );
    });

    const order = await getOrder(req.params.id, req.user.id);
    res.json({ message: "模拟支付成功。", order });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id/status", async (req, res, next) => {
  try {
    const nextStatus = req.body?.status;
    const order = await getOrder(req.params.id, req.user.id);
    if (!order) return res.status(404).json({ message: "订单不存在。" });

    const isBuyer = Number(order.buyerId) === Number(req.user.id);
    const isSeller = Number(order.sellerId) === Number(req.user.id);
    const allowed =
      (isSeller && order.status === "waiting_place" && nextStatus === "placed") ||
      (isBuyer && order.status === "placed" && nextStatus === "picked") ||
      (isSeller && order.status === "picked" && nextStatus === "completed");
    if (!allowed) return res.status(400).json({ message: "订单状态流转不合法或当前角色无权操作。" });

    await db.transaction(async (connection) => {
      const [locked] = await connection.execute("SELECT status, item_id AS itemId FROM orders WHERE id = ? FOR UPDATE", [order.id]);
      if (!locked[0] || locked[0].status !== order.status) {
        const error = new Error("订单状态已变化，请刷新后重试。");
        error.status = 409;
        throw error;
      }
      await connection.execute(
        "UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [nextStatus, order.id]
      );
      if (nextStatus === "completed") {
        await connection.execute(
          "UPDATE items SET status = 'sold', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          [locked[0].itemId]
        );
      }
    });
    res.json({ message: "订单状态已更新。", status: nextStatus });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
