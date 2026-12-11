CREATE TABLE `champion_crests` (
	`clave` varchar(140) NOT NULL,
	`nombre` varchar(160) NOT NULL,
	`logo` varchar(400),
	`team_id` int,
	`checked_at` datetime NOT NULL,
	CONSTRAINT `champion_crests_clave` PRIMARY KEY(`clave`)
);
--> statement-breakpoint
CREATE TABLE `player_profiles` (
	`player_id` int NOT NULL,
	`name` varchar(120),
	`full_name` varchar(160),
	`photo` varchar(400),
	`birth_date` varchar(20),
	`birth_place` varchar(160),
	`citizenship` varchar(160),
	`position` varchar(60),
	`height` varchar(20),
	`foot` varchar(20),
	`current_club` varchar(120),
	`joined_at` varchar(20),
	`contract_expiry` varchar(20),
	`transfers` text,
	`per_competition` text,
	`per_club` text,
	`fetched_at` datetime NOT NULL,
	`error` varchar(200),
	CONSTRAINT `player_profiles_player_id` PRIMARY KEY(`player_id`)
);
