CREATE TABLE `login_attempts` (
	`clave` varchar(64) NOT NULL,
	`fallos` int NOT NULL DEFAULT 0,
	`desde` datetime NOT NULL,
	CONSTRAINT `login_attempts_clave` PRIMARY KEY(`clave`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` varchar(64) NOT NULL,
	`user_id` int NOT NULL,
	`created_at` datetime NOT NULL,
	`expires_at` datetime NOT NULL,
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(190) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`display_name` varchar(40),
	`fichas` int NOT NULL DEFAULT 0,
	`fichas_at` datetime NOT NULL,
	`created_at` datetime NOT NULL,
	`last_login_at` datetime,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_idx` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_expira_idx` ON `sessions` (`expires_at`);