CREATE TABLE `api_budget` (
	`day` varchar(10) NOT NULL,
	`used` int NOT NULL DEFAULT 0,
	`daily_limit` int NOT NULL DEFAULT 100,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `api_budget_day` PRIMARY KEY(`day`)
);
--> statement-breakpoint
CREATE TABLE `competitions` (
	`id` int NOT NULL,
	`slug` varchar(80) NOT NULL,
	`name` varchar(120) NOT NULL,
	`country_name` varchar(80),
	`country_code` varchar(8),
	`logo_url` varchar(400),
	`season` int,
	`priority` int NOT NULL DEFAULT 100,
	`standings_synced_at` datetime,
	CONSTRAINT `competitions_id` PRIMARY KEY(`id`),
	CONSTRAINT `competitions_slug_idx` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `matches` (
	`id` int NOT NULL,
	`competition_id` int NOT NULL,
	`season` int,
	`round` varchar(120),
	`kickoff_at` datetime NOT NULL,
	`home_team_id` int NOT NULL,
	`away_team_id` int NOT NULL,
	`status` varchar(24) NOT NULL DEFAULT 'scheduled',
	`status_text` varchar(80),
	`clock` int,
	`home_goals` int,
	`away_goals` int,
	`penalties` varchar(40),
	`fetched_at` datetime NOT NULL,
	CONSTRAINT `matches_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `standings` (
	`competition_id` int NOT NULL,
	`season` int NOT NULL,
	`group_name` varchar(80) NOT NULL DEFAULT '',
	`team_id` int NOT NULL,
	`position` int NOT NULL,
	`points` int NOT NULL,
	`played` int NOT NULL,
	`wins` int NOT NULL,
	`draws` int NOT NULL,
	`losses` int NOT NULL,
	`goals_for` int NOT NULL,
	`goals_against` int NOT NULL,
	`fetched_at` datetime NOT NULL,
	CONSTRAINT `standings_competition_id_season_group_name_team_id_pk` PRIMARY KEY(`competition_id`,`season`,`group_name`,`team_id`)
);
--> statement-breakpoint
CREATE TABLE `sync_runs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`task` varchar(40) NOT NULL,
	`started_at` datetime NOT NULL,
	`finished_at` datetime,
	`ok` boolean NOT NULL DEFAULT false,
	`requests` int NOT NULL DEFAULT 0,
	`message` text,
	CONSTRAINT `sync_runs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `teams` (
	`id` int NOT NULL,
	`name` varchar(120) NOT NULL,
	`logo_url` varchar(400),
	`kind` varchar(40),
	`country_name` varchar(80),
	CONSTRAINT `teams_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `competitions_priority_idx` ON `competitions` (`priority`);--> statement-breakpoint
CREATE INDEX `matches_kickoff_idx` ON `matches` (`kickoff_at`);--> statement-breakpoint
CREATE INDEX `matches_status_kickoff_idx` ON `matches` (`status`,`kickoff_at`);--> statement-breakpoint
CREATE INDEX `matches_competition_kickoff_idx` ON `matches` (`competition_id`,`kickoff_at`);--> statement-breakpoint
CREATE INDEX `standings_order_idx` ON `standings` (`competition_id`,`season`,`position`);--> statement-breakpoint
CREATE INDEX `sync_runs_task_idx` ON `sync_runs` (`task`,`started_at`);--> statement-breakpoint
CREATE INDEX `teams_name_idx` ON `teams` (`name`);