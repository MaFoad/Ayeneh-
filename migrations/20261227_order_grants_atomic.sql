-- Ensure an order can grant at most one subscription, including concurrent admin approvals.
-- Apply after confirming there are no duplicate order_id values.
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_order_unique ON subscriptions(order_id);
