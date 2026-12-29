CREATE TABLE `water_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`local_date` text NOT NULL,
	`logged_at` integer NOT NULL,
	`amount_ml` integer NOT NULL,
	`created_at` integer DEFAULT (CAST(unixepoch('subsec') * 1000 AS INTEGER)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `water_logs_date_idx` ON `water_logs` (`local_date`);