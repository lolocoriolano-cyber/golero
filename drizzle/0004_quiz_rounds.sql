CREATE TABLE `quiz_rounds` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`juego` varchar(40) NOT NULL,
	`ref` varchar(120) NOT NULL,
	`pregunta` text NOT NULL,
	`correcta` varchar(40) NOT NULL,
	`revelado` text NOT NULL,
	`servida_el` datetime NOT NULL,
	`vence_el` datetime NOT NULL,
	`respondida_el` datetime,
	`respuesta` varchar(40),
	`acerto` boolean,
	`elo_delta` int,
	`estado` varchar(20) NOT NULL DEFAULT 'abierta',
	CONSTRAINT `quiz_rounds_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `quiz_usuario_idx` ON `quiz_rounds` (`user_id`,`juego`,`estado`);--> statement-breakpoint
CREATE INDEX `quiz_vistas_idx` ON `quiz_rounds` (`user_id`,`juego`,`ref`);