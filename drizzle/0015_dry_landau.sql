CREATE TABLE `career_results` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`goals` int NOT NULL,
	`peak` int NOT NULL,
	`clubs` int NOT NULL,
	`score` int NOT NULL,
	`ended_at` datetime NOT NULL,
	CONSTRAINT `career_results_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `career_runs` (
	`user_id` int NOT NULL,
	`state` text NOT NULL,
	`recorded` boolean NOT NULL DEFAULT false,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `career_runs_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE INDEX `career_results_score_idx` ON `career_results` (`score`);--> statement-breakpoint
CREATE INDEX `career_results_user_idx` ON `career_results` (`user_id`);