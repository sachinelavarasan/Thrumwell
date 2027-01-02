CREATE TABLE `workout_routines` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`items_json` text NOT NULL,
	`last_used_at` integer,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	`updated_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
