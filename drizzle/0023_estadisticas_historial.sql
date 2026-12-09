CREATE TABLE `head_to_head` (
	`team_low` int NOT NULL,
	`team_high` int NOT NULL,
	`data` text NOT NULL,
	`fetched_at` datetime NOT NULL,
	CONSTRAINT `head_to_head_team_low_team_high_pk` PRIMARY KEY(`team_low`,`team_high`)
);
--> statement-breakpoint
CREATE TABLE `match_stats` (
	`match_id` int NOT NULL,
	`team_id` int NOT NULL,
	`stats` text NOT NULL,
	`fetched_at` datetime NOT NULL,
	CONSTRAINT `match_stats_match_id_team_id_pk` PRIMARY KEY(`match_id`,`team_id`)
);
--> statement-breakpoint
UPDATE `match_details` md JOIN `matches` m ON m.`id` = md.`match_id` SET md.`events_synced_at` = NULL WHERE m.`status` = 'finished' AND m.`kickoff_at` >= NOW() - INTERVAL 3 DAY;
