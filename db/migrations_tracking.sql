UPDATE orders SET status='Order Placed' WHERE status IS NULL;
UPDATE orders SET status='Confirmed' WHERE status='Order Confirmed';
UPDATE order_status_history SET status='Confirmed' WHERE status='Order Confirmed';
UPDATE orders SET status='Confirmed' WHERE status='Processing';
UPDATE order_status_history SET status='Confirmed' WHERE status='Processing';

INSERT INTO order_status_history(order_id,status)
SELECT o.id,o.status
FROM orders o
WHERE NOT EXISTS (
    SELECT 1
    FROM order_status_history h
    WHERE h.order_id=o.id
      AND h.id=(SELECT MAX(h2.id) FROM order_status_history h2 WHERE h2.order_id=o.id)
      AND h.status=o.status
);
