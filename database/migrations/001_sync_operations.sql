-- ==============================================================================
-- Pulse Fitness Hub - Migration 001: Sync Operations Idempotency Table
--
-- SAFETY NOTES:
--   * Additive only: does NOT alter, drop, truncate, or overwrite any existing
--     table or user record.
--   * Compatible with MySQL 8.0 and TiDB Cloud.
--   * Review carefully before running manually against your database.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS `sync_operations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `operation_id` VARCHAR(64) NOT NULL,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `operation_type` VARCHAR(50) NOT NULL,
  `entity_id` VARCHAR(64) DEFAULT NULL,
  `status` ENUM('completed', 'failed') NOT NULL DEFAULT 'completed',
  `response_status` SMALLINT UNSIGNED NOT NULL DEFAULT 200,
  `response_payload` MEDIUMTEXT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sync_operations_op_id` (`operation_id`),
  KEY `idx_sync_operations_user_created` (`user_id`, `created_at`),
  CONSTRAINT `fk_sync_operations_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
