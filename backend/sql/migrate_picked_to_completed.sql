USE campus_market;

START TRANSACTION;

-- 先同步商品状态，再把旧版 picked 订单统一迁移为 completed。
UPDATE items i
JOIN orders o ON o.item_id = i.id
SET i.status = 'sold',
    i.updated_at = CURRENT_TIMESTAMP
WHERE o.status = 'picked';

UPDATE orders
SET status = 'completed',
    updated_at = CURRENT_TIMESTAMP
WHERE status = 'picked';

COMMIT;
