CREATE TABLE `app_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`completed` integer DEFAULT false NOT NULL,
	`created_by_name` text DEFAULT 'Влада' NOT NULL,
	`source` text DEFAULT 'dashboard' NOT NULL,
	`source_user_id` text,
	`source_chat_id` text,
	`source_message_id` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`completed_at` text
);
--> statement-breakpoint
CREATE INDEX `tasks_completed_created_idx` ON `tasks` (`completed`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `tasks_source_message_idx` ON `tasks` (`source_chat_id`,`source_message_id`);