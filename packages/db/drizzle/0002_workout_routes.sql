CREATE TABLE `workout_routes` (
	`workout_id` text PRIMARY KEY NOT NULL,
	`points` text NOT NULL,
	`point_count` integer NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL,
	FOREIGN KEY (`workout_id`) REFERENCES `workouts`(`id`) ON UPDATE no action ON DELETE cascade
);
