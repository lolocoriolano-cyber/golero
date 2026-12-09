CREATE TABLE `picadito_salas` (
	`codigo` varchar(8) NOT NULL,
	`host_id` int NOT NULL,
	`invitado_id` int,
	`estado` varchar(12) NOT NULL,
	`publica` boolean NOT NULL DEFAULT true,
	`oferta` text,
	`respuesta` text,
	`creada` datetime NOT NULL,
	`actualizada` datetime NOT NULL,
	`empezada` datetime,
	`resultado_host` varchar(10),
	`resultado_invitado` varchar(10),
	CONSTRAINT `picadito_salas_codigo` PRIMARY KEY(`codigo`)
);
--> statement-breakpoint
CREATE INDEX `picadito_salas_estado_idx` ON `picadito_salas` (`estado`,`actualizada`);