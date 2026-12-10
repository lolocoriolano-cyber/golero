CREATE TABLE `picadito_lugares` (
	`codigo` varchar(8) NOT NULL,
	`lugar` int NOT NULL,
	`user_id` int NOT NULL,
	`oferta` text,
	`respuesta` text,
	`resultado` varchar(10),
	`unido` datetime NOT NULL,
	CONSTRAINT `picadito_lugares_codigo_lugar_pk` PRIMARY KEY(`codigo`,`lugar`)
);
--> statement-breakpoint
ALTER TABLE `picadito_salas` ADD `capacidad` int DEFAULT 2 NOT NULL;--> statement-breakpoint
CREATE INDEX `picadito_lugares_user_idx` ON `picadito_lugares` (`user_id`);