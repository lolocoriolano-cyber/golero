CREATE TABLE `team_wikidata` (
	`team_id` int NOT NULL,
	`qid` varchar(20),
	`founded` varchar(10),
	`venue_name` varchar(160),
	`venue_opened` varchar(10),
	`checked_at` datetime NOT NULL,
	CONSTRAINT `team_wikidata_team_id` PRIMARY KEY(`team_id`)
);
