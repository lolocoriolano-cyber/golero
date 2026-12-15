-- Publicaciones automáticas en Instagram (lib/instagram). Una fila por cosa
-- publicada (o intentada): la clave evita publicar dos veces lo mismo.
CREATE TABLE `instagram_posts` (
	`clave` varchar(120) NOT NULL,
	`tipo` varchar(20) NOT NULL,
	`formato` varchar(10) NOT NULL,
	`creado_el` datetime NOT NULL,
	`media_id` varchar(40),
	`error` varchar(300),
	CONSTRAINT `instagram_posts_clave` PRIMARY KEY(`clave`)
);
--> statement-breakpoint
CREATE INDEX `instagram_posts_creado_idx` ON `instagram_posts` (`creado_el`);
--> statement-breakpoint
-- Valores sueltos que el sitio necesita recordar (por ejemplo, el token de
-- Instagram renovado).
CREATE TABLE `ajustes` (
	`clave` varchar(60) NOT NULL,
	`valor` text,
	`actualizado_el` datetime NOT NULL,
	CONSTRAINT `ajustes_clave` PRIMARY KEY(`clave`)
);
