CREATE TABLE `mission_claims` (
	`user_id` int NOT NULL,
	`mision_id` varchar(40) NOT NULL,
	`periodo` varchar(12) NOT NULL,
	`fichas` int NOT NULL,
	`claimed_at` datetime NOT NULL,
	CONSTRAINT `mission_claims_user_id_mision_id_periodo_pk` PRIMARY KEY(`user_id`,`mision_id`,`periodo`)
);
