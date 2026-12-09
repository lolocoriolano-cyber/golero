CREATE TABLE `match_predictions` (
	`user_id` int NOT NULL,
	`match_id` int NOT NULL,
	`home_goals` int NOT NULL,
	`away_goals` int NOT NULL,
	`created_at` datetime NOT NULL,
	`settled_at` datetime,
	`reward` int NOT NULL DEFAULT 0,
	CONSTRAINT `match_predictions_user_id_match_id_pk` PRIMARY KEY(`user_id`,`match_id`)
);
--> statement-breakpoint
CREATE INDEX `match_predictions_match_idx` ON `match_predictions` (`match_id`,`settled_at`);