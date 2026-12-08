CREATE TABLE `date_syncs` (
	`day` varchar(10) NOT NULL,
	`synced_at` datetime NOT NULL,
	`saved` int NOT NULL DEFAULT 0,
	`seen` int NOT NULL DEFAULT 0,
	CONSTRAINT `date_syncs_day` PRIMARY KEY(`day`)
);
--> statement-breakpoint
CREATE TABLE `match_details` (
	`match_id` int NOT NULL,
	`events_synced_at` datetime,
	`events_count` int NOT NULL DEFAULT 0,
	CONSTRAINT `match_details_match_id` PRIMARY KEY(`match_id`)
);
--> statement-breakpoint
CREATE TABLE `match_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`match_id` int NOT NULL,
	`team_id` int,
	`minute` int,
	`kind` varchar(40) NOT NULL,
	`detail` varchar(80),
	`player_name` varchar(120),
	`assist_name` varchar(120),
	`fetched_at` datetime NOT NULL,
	CONSTRAINT `match_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `match_events_unico_idx` UNIQUE(`match_id`,`minute`,`kind`,`player_name`)
);
--> statement-breakpoint
CREATE INDEX `match_events_match_idx` ON `match_events` (`match_id`);--> statement-breakpoint
CREATE INDEX `match_events_jugador_idx` ON `match_events` (`kind`,`player_name`);