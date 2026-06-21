const express = require("express");
const db = require("../db");
const { authenticate, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate);

router.post("/", requireRole("student"), async (req, res, next) => {
  try {
    const { orderId, type, description } = req.body || {};
    if (!Number(orderId) || !String(type || "").trim() || !String(description || "").trim()) {
      return res.status(400).json({ message: "请完整填写争议信息。" });
    }

    const disputeId = await db.transaction(async (connection) => {
      const [orders] = await connection.execute(
        `SELECT id, buyer_id AS buyerId, seller_id AS sellerId, status
         FROM orders
         WHERE id = ?
         FOR UPDATE`,
        [orderId]
      );
      const order = orders[0];
      const participant = order && [Number(order.buyerId), Number(order.sellerId)].includes(Number(req.user.id));
      if (!participant) {
        const error = new Error("订单不存在或您不是交易参与者。");
        error.status = 404;
        throw error;
      }
      if (!["waiting_place", "placed"].includes(order.status)) {
        const error = new Error("当前订单状态不能申请争议。");
        error.status = 400;
        throw error;
      }
      const [existing] = await connection.execute(
        "SELECT id FROM disputes WHERE order_id = ? AND status = 'pending' LIMIT 1",
        [orderId]
      );
      if (existing[0]) {
        const error = new Error("该订单已有待处理争议。");
        error.status = 409;
        throw error;
      }
      const [result] = await connection.execute(
        `INSERT INTO disputes
         (order_id, applicant_id, type, description, status, previous_order_status)
         VALUES (?, ?, ?, ?, 'pending', ?)`,
        [
          orderId,
          req.user.id,
          String(type).trim().slice(0, 80),
          String(description).trim().slice(0, 2000),
          order.status
        ]
      );
      await connection.execute(
        "UPDATE orders SET status = 'disputed', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [orderId]
      );
      return result.insertId;
    });
    res.status(201).json({ message: "争议已提交。", disputeId });
  } catch (error) {
    next(error);
  }
});

router.get("/", requireRole("admin"), async (req, res, next) => {
  try {
    const disputes = await db.query(
      `SELECT d.id, d.order_id AS orderId, d.type, d.description, d.status, d.result,
              d.previous_order_status AS previousOrderStatus,
              d.created_at AS createdAt, d.resolved_at AS resolvedAt,
              applicant.name AS applicantName, resolver.name AS resolverName,
              o.order_no AS orderNo, i.title AS itemTitle
       FROM disputes d
       JOIN users applicant ON applicant.id = d.applicant_id
       LEFT JOIN users resolver ON resolver.id = d.resolved_by
       JOIN orders o ON o.id = d.order_id
       JOIN items i ON i.id = o.item_id
       ORDER BY d.status = 'pending' DESC, d.created_at DESC`
    );
    res.json({ disputes });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id/resolve", requireRole("admin"), async (req, res, next) => {
  try {
    const { result, orderStatus } = req.body || {};
    if (!String(result || "").trim()) {
      return res.status(400).json({ message: "处理意见不能为空。" });
    }

    await db.transaction(async (connection) => {
      const [disputes] = await connection.execute(
        `SELECT d.id, d.order_id AS orderId, d.status, d.previous_order_status AS previousOrderStatus,
                o.item_id AS itemId
         FROM disputes d
         JOIN orders o ON o.id = d.order_id
         WHERE d.id = ?
         FOR UPDATE`,
        [req.params.id]
      );
      const dispute = disputes[0];
      if (!dispute) {
        const error = new Error("争议不存在。");
        error.status = 404;
        throw error;
      }
      if (dispute.status !== "pending") {
        const error = new Error("该争议已经处理。");
        error.status = 409;
        throw error;
      }
      const targetStatus = orderStatus === "cancelled"
        ? "cancelled"
        : dispute.previousOrderStatus === "picked"
          ? "completed"
          : dispute.previousOrderStatus;
      if (!["waiting_place", "placed", "completed", "cancelled"].includes(targetStatus)) {
        const error = new Error("处理后的订单状态不合法。");
        error.status = 400;
        throw error;
      }
      await connection.execute(
        `UPDATE disputes
         SET status = 'resolved', result = ?, resolved_by = ?, resolved_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [String(result).trim().slice(0, 1000), req.user.id, dispute.id]
      );
      await connection.execute(
        "UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [targetStatus, dispute.orderId]
      );
      if (targetStatus === "completed") {
        await connection.execute(
          "UPDATE items SET status = 'sold', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          [dispute.itemId]
        );
      } else if (targetStatus === "cancelled") {
        await connection.execute(
          "UPDATE items SET status = 'published', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'trading'",
          [dispute.itemId]
        );
      }
    });
    res.json({ message: "争议已处理。" });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
