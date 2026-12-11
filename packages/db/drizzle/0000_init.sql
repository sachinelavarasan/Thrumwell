CREATE TABLE `activity_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`local_date` text NOT NULL,
	`kind` text NOT NULL,
	`value` real NOT NULL,
	`source` text NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `activity_logs_day_kind_source_uq` ON `activity_logs` (`local_date`,`kind`,`source`);--> statement-breakpoint
CREATE TABLE `ai_analysis_history` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`status` text NOT NULL,
	`model` text,
	`hint_text` text,
	`response_json` text,
	`error` text,
	`latency_ms` integer,
	`photo_path` text,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ai_history_created_idx` ON `ai_analysis_history` (`created_at`);--> statement-breakpoint
CREATE TABLE `app_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `body_measurements` (
	`id` text PRIMARY KEY NOT NULL,
	`local_date` text NOT NULL,
	`measured_at` integer NOT NULL,
	`waist_cm` real,
	`hip_cm` real,
	`chest_cm` real,
	`arm_cm` real,
	`thigh_cm` real,
	`note` text,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `body_measurements_measured_idx` ON `body_measurements` (`measured_at`);--> statement-breakpoint
CREATE TABLE `bodyweight_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`local_date` text NOT NULL,
	`measured_at` integer NOT NULL,
	`weight_kg` real NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`note` text,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `bodyweight_measured_idx` ON `bodyweight_entries` (`measured_at`);--> statement-breakpoint
CREATE INDEX `bodyweight_date_idx` ON `bodyweight_entries` (`local_date`);--> statement-breakpoint
CREATE TABLE `daily_summaries` (
	`local_date` text PRIMARY KEY NOT NULL,
	`calories_in` integer DEFAULT 0 NOT NULL,
	`protein_g` real DEFAULT 0 NOT NULL,
	`carbs_g` real DEFAULT 0 NOT NULL,
	`fat_g` real DEFAULT 0 NOT NULL,
	`fiber_g` real DEFAULT 0 NOT NULL,
	`calories_out` integer DEFAULT 0 NOT NULL,
	`workout_minutes` integer DEFAULT 0 NOT NULL,
	`meals_count` integer DEFAULT 0 NOT NULL,
	`workouts_count` integer DEFAULT 0 NOT NULL,
	`computed_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`kind` text NOT NULL,
	`met_key` text,
	`is_custom` integer DEFAULT false NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exercises_name_uq` ON `exercises` (`name`);--> statement-breakpoint
CREATE TABLE `food_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `food_categories_slug_unique` ON `food_categories` (`slug`);--> statement-breakpoint
CREATE TABLE `food_favorites` (
	`id` text PRIMARY KEY NOT NULL,
	`food_item_id` text,
	`product_id` text,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	FOREIGN KEY (`food_item_id`) REFERENCES `food_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`product_id`) REFERENCES `food_products`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "food_favorites_one_target" CHECK(("food_favorites"."food_item_id" IS NOT NULL) <> ("food_favorites"."product_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `food_favorites_item_uq` ON `food_favorites` (`food_item_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `food_favorites_product_uq` ON `food_favorites` (`product_id`);--> statement-breakpoint
CREATE TABLE `food_items` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`alt_names` text DEFAULT '' NOT NULL,
	`category_id` text,
	`serving_unit` text DEFAULT 'g' NOT NULL,
	`serving_grams` real DEFAULT 100 NOT NULL,
	`kcal_100g` real NOT NULL,
	`protein_100g` real NOT NULL,
	`carbs_100g` real NOT NULL,
	`fat_100g` real NOT NULL,
	`fiber_100g` real DEFAULT 0 NOT NULL,
	`sugar_100g` real,
	`sodium_mg_100g` real,
	`source` text NOT NULL,
	`verification` text NOT NULL,
	`is_custom` integer DEFAULT false NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `food_categories`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `food_items_name_idx` ON `food_items` (`name`);--> statement-breakpoint
CREATE INDEX `food_items_category_idx` ON `food_items` (`category_id`);--> statement-breakpoint
CREATE TABLE `food_log_items` (
	`id` text PRIMARY KEY NOT NULL,
	`food_log_id` text NOT NULL,
	`food_item_id` text,
	`product_id` text,
	`name` text NOT NULL,
	`quantity` real NOT NULL,
	`unit` text DEFAULT 'g' NOT NULL,
	`grams` real NOT NULL,
	`calories` integer NOT NULL,
	`protein_g` real NOT NULL,
	`carbs_g` real NOT NULL,
	`fat_g` real NOT NULL,
	`fiber_g` real DEFAULT 0 NOT NULL,
	`confidence` real,
	`verification` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`food_log_id`) REFERENCES `food_logs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`food_item_id`) REFERENCES `food_items`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`product_id`) REFERENCES `food_products`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `food_log_items_log_idx` ON `food_log_items` (`food_log_id`);--> statement-breakpoint
CREATE INDEX `food_log_items_food_idx` ON `food_log_items` (`food_item_id`);--> statement-breakpoint
CREATE TABLE `food_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`local_date` text NOT NULL,
	`eaten_at` integer NOT NULL,
	`meal_type` text NOT NULL,
	`source` text NOT NULL,
	`photo_path` text,
	`thumb_path` text,
	`note` text,
	`ai_analysis_id` text,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	FOREIGN KEY (`ai_analysis_id`) REFERENCES `ai_analysis_history`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `food_logs_date_idx` ON `food_logs` (`local_date`,`meal_type`);--> statement-breakpoint
CREATE INDEX `food_logs_eaten_idx` ON `food_logs` (`eaten_at`);--> statement-breakpoint
CREATE TABLE `food_products` (
	`id` text PRIMARY KEY NOT NULL,
	`barcode` text NOT NULL,
	`name` text NOT NULL,
	`brand` text,
	`serving_grams` real,
	`kcal_100g` real NOT NULL,
	`protein_100g` real NOT NULL,
	`carbs_100g` real NOT NULL,
	`fat_100g` real NOT NULL,
	`fiber_100g` real DEFAULT 0 NOT NULL,
	`sugar_100g` real,
	`sodium_mg_100g` real,
	`image_url` text,
	`source` text NOT NULL,
	`fetched_at` integer,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `food_products_barcode_unique` ON `food_products` (`barcode`);--> statement-breakpoint
CREATE TABLE `goals` (
	`id` text PRIMARY KEY NOT NULL,
	`profile_id` text NOT NULL,
	`goal_type` text NOT NULL,
	`start_weight_kg` real,
	`target_weight_kg` real,
	`calorie_target` integer NOT NULL,
	`protein_target_g` integer NOT NULL,
	`carbs_target_g` integer NOT NULL,
	`fat_target_g` integer NOT NULL,
	`fiber_target_g` integer NOT NULL,
	`targets_source` text NOT NULL,
	`bmr_kcal` integer,
	`tdee_kcal` integer,
	`started_at` integer,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `goals_profile_uq` ON `goals` (`profile_id`);--> statement-breakpoint
CREATE TABLE `health_sync_records` (
	`id` text PRIMARY KEY NOT NULL,
	`platform` text NOT NULL,
	`external_id` text NOT NULL,
	`record_type` text NOT NULL,
	`local_table` text NOT NULL,
	`local_id` text NOT NULL,
	`synced_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `health_sync_external_uq` ON `health_sync_records` (`platform`,`external_id`);--> statement-breakpoint
CREATE INDEX `health_sync_local_idx` ON `health_sync_records` (`local_table`,`local_id`);--> statement-breakpoint
CREATE TABLE `meal_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`meal_type` text,
	`items_json` text NOT NULL,
	`servings` integer DEFAULT 1 NOT NULL,
	`is_favorite` integer DEFAULT false NOT NULL,
	`last_used_at` integer,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`sex` text NOT NULL,
	`birth_year` integer NOT NULL,
	`height_cm` real NOT NULL,
	`activity_level` text NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `reminders` (
	`kind` text PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT false NOT NULL,
	`times_json` text DEFAULT '[]' NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workout_sets` (
	`id` text PRIMARY KEY NOT NULL,
	`workout_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`set_index` integer NOT NULL,
	`reps` integer,
	`weight_kg` real,
	`rest_sec` integer,
	`duration_sec` integer,
	`distance_km` real,
	`intensity` text,
	`avg_heart_rate` integer,
	FOREIGN KEY (`workout_id`) REFERENCES `workouts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `workout_sets_workout_idx` ON `workout_sets` (`workout_id`,`set_index`);--> statement-breakpoint
CREATE INDEX `workout_sets_exercise_idx` ON `workout_sets` (`exercise_id`);--> statement-breakpoint
CREATE TABLE `workouts` (
	`id` text PRIMARY KEY NOT NULL,
	`local_date` text NOT NULL,
	`started_at` integer NOT NULL,
	`type` text NOT NULL,
	`title` text,
	`duration_min` integer,
	`est_calories` integer DEFAULT 0 NOT NULL,
	`notes` text,
	`source` text DEFAULT 'manual' NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `workouts_date_idx` ON `workouts` (`local_date`);--> statement-breakpoint
CREATE INDEX `workouts_started_idx` ON `workouts` (`started_at`);