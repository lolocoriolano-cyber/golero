CREATE TABLE `team_players` (
	`team_id` int NOT NULL,
	`player_id` int NOT NULL,
	`name` varchar(120) NOT NULL,
	`number` int,
	`position` varchar(40),
	`convocatorias` int NOT NULL DEFAULT 0,
	`titularidades` int NOT NULL DEFAULT 0,
	`last_seen_at` datetime NOT NULL,
	CONSTRAINT `team_players_team_id_player_id_pk` PRIMARY KEY(`team_id`,`player_id`)
);
--> statement-breakpoint
CREATE TABLE `team_venues` (
	`team_id` int NOT NULL,
	`name` varchar(160),
	`city` varchar(120),
	`country` varchar(80),
	`capacity` int,
	`match_id` int NOT NULL,
	`seen_at` datetime NOT NULL,
	CONSTRAINT `team_venues_team_id` PRIMARY KEY(`team_id`)
);
--> statement-breakpoint
ALTER TABLE `match_details` ADD `lineups_synced_at` datetime;--> statement-breakpoint
ALTER TABLE `users` ADD `favorite_team_id` int;--> statement-breakpoint
CREATE INDEX `team_players_equipo_idx` ON `team_players` (`team_id`,`last_seen_at`);--> statement-breakpoint
CREATE INDEX `users_equipo_idx` ON `users` (`favorite_team_id`);