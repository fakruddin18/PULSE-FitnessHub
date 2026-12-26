-- ==============================================================================
-- Pulse Fitness Hub - MySQL 8.0 Normalized Database Schema
-- Import directly in MySQL Workbench:
--   File -> Open SQL Script -> Select database/schema.sql -> Execute (lightning icon)
-- ==============================================================================

CREATE DATABASE IF NOT EXISTS `pulse_fitness_hub`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `pulse_fitness_hub`;

-- ------------------------------------------------------------------------------
-- 1. Users (Authentication Credentials)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(255) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 2. User Profiles (1:1 with users)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `user_profiles` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `display_name` VARCHAR(80) NOT NULL,
  `streak_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `last_exercise_date` DATE DEFAULT NULL,
  `height_cm` DECIMAL(5,2) DEFAULT NULL,
  `age` TINYINT UNSIGNED DEFAULT NULL,
  `gender` ENUM('male', 'female', 'other', 'prefer_not_to_say') DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_user_profiles_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 3. User Settings (1:1 with users)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `user_settings` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `accent_theme` ENUM('emerald', 'cyan', 'purple', 'rose') NOT NULL DEFAULT 'emerald',
  `measurement_system` ENUM('metric', 'imperial') NOT NULL DEFAULT 'metric',
  `notifications_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_user_settings_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 4. Fitness Goals (1:1 with users)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `fitness_goals` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `calories_burn_goal` INT UNSIGNED NOT NULL DEFAULT 2200,
  `calories_intake_goal` INT UNSIGNED NOT NULL DEFAULT 2200,
  `water_goal_ml` INT UNSIGNED NOT NULL DEFAULT 2500,
  `steps_goal` INT UNSIGNED NOT NULL DEFAULT 10000,
  `active_mins_goal` INT UNSIGNED NOT NULL DEFAULT 45,
  `protein_goal_g` SMALLINT UNSIGNED NOT NULL DEFAULT 150,
  `carbs_goal_g` SMALLINT UNSIGNED NOT NULL DEFAULT 220,
  `fat_goal_g` SMALLINT UNSIGNED NOT NULL DEFAULT 65,
  `target_weight_kg` DECIMAL(5,2) DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_fitness_goals_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 5. Daily Activity Rollups (1 row per user per date)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `daily_activity` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `activity_date` DATE NOT NULL,
  `steps` INT UNSIGNED NOT NULL DEFAULT 0,
  `calories_burned` INT UNSIGNED NOT NULL DEFAULT 0,
  `water_ml` INT UNSIGNED NOT NULL DEFAULT 0,
  `active_mins` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_daily_activity_user_date` (`user_id`, `activity_date`),
  KEY `idx_daily_activity_date` (`activity_date`),
  CONSTRAINT `fk_daily_activity_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 6. Water Intake Logs (granular events for timeline & daily total)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `water_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `activity_date` DATE NOT NULL,
  `amount_ml` SMALLINT UNSIGNED NOT NULL,
  `logged_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_water_logs_user_date` (`user_id`, `activity_date`),
  CONSTRAINT `fk_water_logs_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 7. Workout Sessions (completed workouts logged by users)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `workout_sessions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `activity_date` DATE NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `category` VARCHAR(50) NOT NULL DEFAULT 'Fitness',
  `duration_mins` SMALLINT UNSIGNED NOT NULL,
  `calories_burned` INT UNSIGNED NOT NULL DEFAULT 0,
  `icon` VARCHAR(16) NOT NULL DEFAULT '⚡',
  `notes` VARCHAR(500) DEFAULT NULL,
  `logged_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_workout_sessions_user_date` (`user_id`, `activity_date`),
  KEY `idx_workout_sessions_logged_at` (`logged_at`),
  CONSTRAINT `fk_workout_sessions_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 8. Custom Workouts (user-created reusable workout templates)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `custom_workouts` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `category` VARCHAR(50) NOT NULL DEFAULT 'HIIT',
  `difficulty` VARCHAR(30) NOT NULL DEFAULT 'Intermediate',
  `equipment` VARCHAR(100) NOT NULL DEFAULT 'No equipment',
  `duration_mins` SMALLINT UNSIGNED NOT NULL DEFAULT 15,
  `est_calories` INT UNSIGNED NOT NULL DEFAULT 150,
  `icon` VARCHAR(16) NOT NULL DEFAULT '⚡',
  `description` VARCHAR(500) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_custom_workouts_user` (`user_id`),
  CONSTRAINT `fk_custom_workouts_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 9. Workout Exercises (exercises belonging to custom workouts or sessions)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `workout_exercises` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `custom_workout_id` BIGINT UNSIGNED DEFAULT NULL,
  `workout_session_id` BIGINT UNSIGNED DEFAULT NULL,
  `name` VARCHAR(120) NOT NULL,
  `duration_sec` SMALLINT UNSIGNED DEFAULT NULL,
  `rest_sec` SMALLINT UNSIGNED DEFAULT 0,
  `sets_count` TINYINT UNSIGNED DEFAULT NULL,
  `reps_count` SMALLINT UNSIGNED DEFAULT NULL,
  `equipment` VARCHAR(100) DEFAULT 'None',
  `instructions` VARCHAR(500) DEFAULT NULL,
  `sort_order` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_workout_exercises_custom` (`custom_workout_id`),
  KEY `idx_workout_exercises_session` (`workout_session_id`),
  CONSTRAINT `fk_workout_exercises_custom`
    FOREIGN KEY (`custom_workout_id`) REFERENCES `custom_workouts` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_workout_exercises_session`
    FOREIGN KEY (`workout_session_id`) REFERENCES `workout_sessions` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 10. Custom Foods (user-saved reusable food nutrition profiles)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `custom_foods` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `base_qty` DECIMAL(8,2) NOT NULL DEFAULT 100.00,
  `unit` VARCHAR(20) NOT NULL DEFAULT 'g',
  `calories` INT UNSIGNED NOT NULL DEFAULT 0,
  `protein_g` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `carbs_g` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `fat_g` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_custom_foods_user_name` (`user_id`, `name`),
  CONSTRAINT `fk_custom_foods_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 11. Nutrition Entries (logged meals)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `nutrition_entries` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `entry_date` DATE NOT NULL,
  `meal_type` ENUM('Breakfast', 'Lunch', 'Dinner', 'Snack') NOT NULL,
  `food_name` VARCHAR(150) NOT NULL,
  `serving_qty` DECIMAL(8,2) NOT NULL DEFAULT 1.00,
  `serving_unit` VARCHAR(20) NOT NULL DEFAULT 'serving',
  `calories` INT UNSIGNED NOT NULL DEFAULT 0,
  `protein_g` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `carbs_g` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `fat_g` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `logged_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_nutrition_entries_user_date` (`user_id`, `entry_date`),
  KEY `idx_nutrition_entries_meal_type` (`meal_type`),
  CONSTRAINT `fk_nutrition_entries_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 12. Weight History
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `weight_history` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `recorded_date` DATE NOT NULL,
  `weight_kg` DECIMAL(5,2) NOT NULL,
  `notes` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_weight_history_user_date` (`user_id`, `recorded_date`),
  CONSTRAINT `fk_weight_history_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 13. Express MySQL Sessions (managed by express-mysql-session)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `sessions` (
  `session_id` VARCHAR(128) COLLATE utf8mb4_bin NOT NULL,
  `expires` INT UNSIGNED NOT NULL,
  `data` MEDIUMTEXT COLLATE utf8mb4_bin,
  PRIMARY KEY (`session_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 14. Sync Operations (server-side idempotency for offline sync replays)
-- ------------------------------------------------------------------------------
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
