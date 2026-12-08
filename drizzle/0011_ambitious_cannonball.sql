CREATE TABLE `duel_answers` (
	`duel_id` int NOT NULL,
	`n` int NOT NULL,
	`user_id` int NOT NULL,
	`answer` varchar(80) NOT NULL,
	`correct` boolean NOT NULL,
	`points` int NOT NULL DEFAULT 0,
	`answered_at` datetime(3) NOT NULL,
	CONSTRAINT `duel_answers_duel_id_n_user_id_pk` PRIMARY KEY(`duel_id`,`n`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `duel_rounds` (
	`duel_id` int NOT NULL,
	`n` int NOT NULL,
	`team_id` int NOT NULL,
	`team_name` varchar(120) NOT NULL,
	`logo_url` varchar(400) NOT NULL,
	CONSTRAINT `duel_rounds_duel_id_n_pk` PRIMARY KEY(`duel_id`,`n`)
);
--> statement-breakpoint
CREATE TABLE `duels` (
	`id` int AUTO_INCREMENT NOT NULL,
	`challenger_id` int NOT NULL,
	`opponent_id` int NOT NULL,
	`status` varchar(12) NOT NULL DEFAULT 'invitado',
	`total_rounds` int NOT NULL DEFAULT 10,
	`current_round` int NOT NULL DEFAULT 0,
	`round_started_at` datetime(3),
	`round_ended_at` datetime(3),
	`score_challenger` int NOT NULL DEFAULT 0,
	`score_opponent` int NOT NULL DEFAULT 0,
	`winner_id` int,
	`created_at` datetime NOT NULL,
	`started_at` datetime,
	`finished_at` datetime,
	`challenger_seen_at` datetime,
	`opponent_seen_at` datetime,
	CONSTRAINT `duels_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `friendships` (
	`user_low` int NOT NULL,
	`user_high` int NOT NULL,
	`requested_by` int NOT NULL,
	`status` varchar(12) NOT NULL DEFAULT 'pendiente',
	`created_at` datetime NOT NULL,
	`accepted_at` datetime,
	CONSTRAINT `friendships_user_low_user_high_pk` PRIMARY KEY(`user_low`,`user_high`)
);
--> statement-breakpoint
ALTER TABLE `users` ADD `username` varchar(20);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_username_idx` UNIQUE(`username`);--> statement-breakpoint
CREATE INDEX `duels_challenger_idx` ON `duels` (`challenger_id`,`status`);--> statement-breakpoint
CREATE INDEX `duels_opponent_idx` ON `duels` (`opponent_id`,`status`);--> statement-breakpoint
CREATE INDEX `friendships_high_idx` ON `friendships` (`user_high`);