CREATE TABLE `match_lineups` (
	`match_id` int NOT NULL,
	`team_id` int NOT NULL,
	`formation` varchar(20),
	`titulares` text NOT NULL,
	`suplentes` text NOT NULL,
	`fetched_at` datetime NOT NULL,
	CONSTRAINT `match_lineups_match_id_team_id_pk` PRIMARY KEY(`match_id`,`team_id`)
);
