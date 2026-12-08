CREATE TABLE `signup_limits` (
	`clave` varchar(64) NOT NULL,
	`cuentas` int NOT NULL DEFAULT 0,
	`dia` varchar(10) NOT NULL,
	CONSTRAINT `signup_limits_clave` PRIMARY KEY(`clave`)
);
