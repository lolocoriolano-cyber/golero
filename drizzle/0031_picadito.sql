CREATE TABLE `picadito_partidos` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`por_equipo` int NOT NULL,
	`dificultad` varchar(10) NOT NULL,
	`club_id` int,
	`started_at` datetime NOT NULL,
	`finished_at` datetime,
	`goles_favor` int,
	`goles_contra` int,
	`puntos` int NOT NULL DEFAULT 0,
	CONSTRAINT `picadito_partidos_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `picadito_user_idx` ON `picadito_partidos` (`user_id`,`started_at`);