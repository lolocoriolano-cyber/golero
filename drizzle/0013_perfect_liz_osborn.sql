ALTER TABLE `duel_rounds` MODIFY COLUMN `team_id` int;--> statement-breakpoint
ALTER TABLE `duel_rounds` MODIFY COLUMN `team_name` varchar(120);--> statement-breakpoint
ALTER TABLE `duel_rounds` MODIFY COLUMN `logo_url` varchar(400);--> statement-breakpoint
ALTER TABLE `duel_rounds` ADD `question` text;--> statement-breakpoint
ALTER TABLE `duel_rounds` ADD `correct_id` varchar(40);--> statement-breakpoint
ALTER TABLE `duel_rounds` ADD `reveal` text;--> statement-breakpoint
ALTER TABLE `duels` ADD `kind` varchar(16) DEFAULT 'escudos' NOT NULL;