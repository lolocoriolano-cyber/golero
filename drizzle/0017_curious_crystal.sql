CREATE TABLE `fantasy_settled` (
	`user_id` int NOT NULL,
	`match_id` int NOT NULL,
	`player_id` int NOT NULL,
	`points` int NOT NULL,
	CONSTRAINT `fantasy_settled_user_id_match_id_player_id_pk` PRIMARY KEY(`user_id`,`match_id`,`player_id`)
);
--> statement-breakpoint
CREATE TABLE `fantasy_teams` (
	`user_id` int NOT NULL,
	`squad` text NOT NULL,
	`points` int NOT NULL DEFAULT 0,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `fantasy_teams_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE INDEX `fantasy_teams_points_idx` ON `fantasy_teams` (`points`);