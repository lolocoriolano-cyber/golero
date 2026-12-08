CREATE TABLE `game_period_scores` (
	`user_id` int NOT NULL,
	`juego` varchar(40) NOT NULL,
	`tipo` varchar(10) NOT NULL,
	`clave` varchar(12) NOT NULL,
	`elo` int NOT NULL DEFAULT 0,
	`jugadas` int NOT NULL DEFAULT 0,
	`aciertos` int NOT NULL DEFAULT 0,
	CONSTRAINT `game_period_scores_user_id_juego_tipo_clave_pk` PRIMARY KEY(`user_id`,`juego`,`tipo`,`clave`)
);
--> statement-breakpoint
CREATE TABLE `game_rounds` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`juego` varchar(40) NOT NULL DEFAULT 'resultado',
	`trivia_match_id` int NOT NULL,
	`dificultad` int NOT NULL,
	`equipo_filtro` varchar(80),
	`servida_el` datetime NOT NULL,
	`vence_el` datetime NOT NULL,
	`respondida_el` datetime,
	`respuesta_a` int,
	`respuesta_b` int,
	`acerto` boolean,
	`elo_delta` int,
	`estado` varchar(20) NOT NULL DEFAULT 'abierta',
	CONSTRAINT `game_rounds_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `game_scores` (
	`user_id` int NOT NULL,
	`juego` varchar(40) NOT NULL,
	`elo` int NOT NULL DEFAULT 1000,
	`jugadas` int NOT NULL DEFAULT 0,
	`aciertos` int NOT NULL DEFAULT 0,
	`actualizado_el` datetime NOT NULL,
	CONSTRAINT `game_scores_user_id_juego_pk` PRIMARY KEY(`user_id`,`juego`)
);
--> statement-breakpoint
CREATE TABLE `trivia_matches` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clave` varchar(190) NOT NULL,
	`anio` int NOT NULL,
	`competicion` varchar(80) NOT NULL,
	`instancia` varchar(60) NOT NULL,
	`equipo_a` varchar(80) NOT NULL,
	`goles_a` int NOT NULL,
	`goles_b` int NOT NULL,
	`equipo_b` varchar(80) NOT NULL,
	`dificultad` int NOT NULL,
	`sede` varchar(80),
	`nota` varchar(160),
	`fecha` varchar(10),
	`fuente` varchar(40) NOT NULL,
	CONSTRAINT `trivia_matches_id` PRIMARY KEY(`id`),
	CONSTRAINT `trivia_clave_idx` UNIQUE(`clave`)
);
--> statement-breakpoint
CREATE INDEX `periodo_ranking_idx` ON `game_period_scores` (`juego`,`tipo`,`clave`,`elo`);--> statement-breakpoint
CREATE INDEX `rounds_usuario_idx` ON `game_rounds` (`user_id`,`juego`,`servida_el`);--> statement-breakpoint
CREATE INDEX `rounds_abiertas_idx` ON `game_rounds` (`estado`,`vence_el`);--> statement-breakpoint
CREATE INDEX `rounds_vistas_idx` ON `game_rounds` (`user_id`,`trivia_match_id`);--> statement-breakpoint
CREATE INDEX `scores_ranking_idx` ON `game_scores` (`juego`,`elo`);--> statement-breakpoint
CREATE INDEX `trivia_dificultad_idx` ON `trivia_matches` (`dificultad`);--> statement-breakpoint
CREATE INDEX `trivia_equipo_a_idx` ON `trivia_matches` (`equipo_a`);--> statement-breakpoint
CREATE INDEX `trivia_equipo_b_idx` ON `trivia_matches` (`equipo_b`);