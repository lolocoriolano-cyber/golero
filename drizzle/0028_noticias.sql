CREATE TABLE `news` (
	`id` varchar(64) NOT NULL,
	`source` varchar(60) NOT NULL,
	`title` varchar(300) NOT NULL,
	`link` varchar(600) NOT NULL,
	`published_at` datetime NOT NULL,
	`fichaje` boolean NOT NULL DEFAULT false,
	`fetched_at` datetime NOT NULL,
	CONSTRAINT `news_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `news_fecha_idx` ON `news` (`published_at`);