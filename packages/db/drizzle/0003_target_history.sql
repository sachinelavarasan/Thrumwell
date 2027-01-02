CREATE TABLE `target_history` (
	`local_date` text PRIMARY KEY NOT NULL,
	`calorie_target` integer NOT NULL,
	`protein_target_g` integer NOT NULL,
	`carbs_target_g` integer NOT NULL,
	`fat_target_g` integer NOT NULL,
	`fiber_target_g` integer NOT NULL,
	`tdee_kcal` integer,
	`match_workout_days` integer DEFAULT false NOT NULL,
	`training_days` text NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
