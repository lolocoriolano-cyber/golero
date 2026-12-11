CREATE TABLE `site_visitors` (
	`visitor_id` varchar(36) NOT NULL,
	`day` varchar(10) NOT NULL,
	`user_id` int,
	`first_at` datetime NOT NULL,
	`last_at` datetime NOT NULL,
	`path` varchar(190),
	`pages` int NOT NULL DEFAULT 1,
	`device` varchar(12),
	CONSTRAINT `site_visitors_visitor_id_day_pk` PRIMARY KEY(`visitor_id`,`day`)
);
--> statement-breakpoint
CREATE INDEX `site_visitors_last_idx` ON `site_visitors` (`last_at`);--> statement-breakpoint
CREATE INDEX `site_visitors_day_idx` ON `site_visitors` (`day`);