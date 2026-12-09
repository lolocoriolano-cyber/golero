CREATE TABLE `fantasy_resultados` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`valoracion` int NOT NULL,
	`rondas` int NOT NULL,
	`campeon` boolean NOT NULL DEFAULT false,
	`ended_at` datetime NOT NULL,
	CONSTRAINT `fantasy_resultados_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `fantasy_torneos` (
	`user_id` int NOT NULL,
	`state` text NOT NULL,
	`recorded` boolean NOT NULL DEFAULT false,
	`updated_at` datetime NOT NULL,
	CONSTRAINT `fantasy_torneos_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE INDEX `fantasy_resultados_user_idx` ON `fantasy_resultados` (`user_id`);