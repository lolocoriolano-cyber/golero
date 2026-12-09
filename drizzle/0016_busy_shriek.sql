ALTER TABLE `career_results` ADD `country` varchar(40) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `career_results` ADD `position` varchar(16) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `career_results` ADD `trophies` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `career_results` ADD `ballons` int DEFAULT 0 NOT NULL;