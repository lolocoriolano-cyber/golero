// Generado por scripts/generar-migraciones.ts. No editar a mano.
// Para regenerarlo: npm run db:generate && npx tsx scripts/generar-migraciones.ts

export type Migracion = { nombre: string; sentencias: string[] };

export const migraciones: Migracion[] = [
  {
    nombre: "0000_blue_morbius.sql",
    sentencias: [
      "CREATE TABLE `api_budget` (\n\t`day` varchar(10) NOT NULL,\n\t`used` int NOT NULL DEFAULT 0,\n\t`daily_limit` int NOT NULL DEFAULT 100,\n\t`updated_at` datetime NOT NULL,\n\tCONSTRAINT `api_budget_day` PRIMARY KEY(`day`)\n);",
      "CREATE TABLE `competitions` (\n\t`id` int NOT NULL,\n\t`slug` varchar(80) NOT NULL,\n\t`name` varchar(120) NOT NULL,\n\t`country_name` varchar(80),\n\t`country_code` varchar(8),\n\t`logo_url` varchar(400),\n\t`season` int,\n\t`priority` int NOT NULL DEFAULT 100,\n\t`standings_synced_at` datetime,\n\tCONSTRAINT `competitions_id` PRIMARY KEY(`id`),\n\tCONSTRAINT `competitions_slug_idx` UNIQUE(`slug`)\n);",
      "CREATE TABLE `matches` (\n\t`id` int NOT NULL,\n\t`competition_id` int NOT NULL,\n\t`season` int,\n\t`round` varchar(120),\n\t`kickoff_at` datetime NOT NULL,\n\t`home_team_id` int NOT NULL,\n\t`away_team_id` int NOT NULL,\n\t`status` varchar(24) NOT NULL DEFAULT 'scheduled',\n\t`status_text` varchar(80),\n\t`clock` int,\n\t`home_goals` int,\n\t`away_goals` int,\n\t`penalties` varchar(40),\n\t`fetched_at` datetime NOT NULL,\n\tCONSTRAINT `matches_id` PRIMARY KEY(`id`)\n);",
      "CREATE TABLE `standings` (\n\t`competition_id` int NOT NULL,\n\t`season` int NOT NULL,\n\t`group_name` varchar(80) NOT NULL DEFAULT '',\n\t`team_id` int NOT NULL,\n\t`position` int NOT NULL,\n\t`points` int NOT NULL,\n\t`played` int NOT NULL,\n\t`wins` int NOT NULL,\n\t`draws` int NOT NULL,\n\t`losses` int NOT NULL,\n\t`goals_for` int NOT NULL,\n\t`goals_against` int NOT NULL,\n\t`fetched_at` datetime NOT NULL,\n\tCONSTRAINT `standings_competition_id_season_group_name_team_id_pk` PRIMARY KEY(`competition_id`,`season`,`group_name`,`team_id`)\n);",
      "CREATE TABLE `sync_runs` (\n\t`id` int AUTO_INCREMENT NOT NULL,\n\t`task` varchar(40) NOT NULL,\n\t`started_at` datetime NOT NULL,\n\t`finished_at` datetime,\n\t`ok` boolean NOT NULL DEFAULT false,\n\t`requests` int NOT NULL DEFAULT 0,\n\t`message` text,\n\tCONSTRAINT `sync_runs_id` PRIMARY KEY(`id`)\n);",
      "CREATE TABLE `teams` (\n\t`id` int NOT NULL,\n\t`name` varchar(120) NOT NULL,\n\t`logo_url` varchar(400),\n\t`kind` varchar(40),\n\t`country_name` varchar(80),\n\tCONSTRAINT `teams_id` PRIMARY KEY(`id`)\n);",
      "CREATE INDEX `competitions_priority_idx` ON `competitions` (`priority`);",
      "CREATE INDEX `matches_kickoff_idx` ON `matches` (`kickoff_at`);",
      "CREATE INDEX `matches_status_kickoff_idx` ON `matches` (`status`,`kickoff_at`);",
      "CREATE INDEX `matches_competition_kickoff_idx` ON `matches` (`competition_id`,`kickoff_at`);",
      "CREATE INDEX `standings_order_idx` ON `standings` (`competition_id`,`season`,`position`);",
      "CREATE INDEX `sync_runs_task_idx` ON `sync_runs` (`task`,`started_at`);",
      "CREATE INDEX `teams_name_idx` ON `teams` (`name`);",
    ],
  },
  {
    nombre: "0001_quiet_centennial.sql",
    sentencias: [
      "CREATE TABLE `date_syncs` (\n\t`day` varchar(10) NOT NULL,\n\t`synced_at` datetime NOT NULL,\n\t`saved` int NOT NULL DEFAULT 0,\n\t`seen` int NOT NULL DEFAULT 0,\n\tCONSTRAINT `date_syncs_day` PRIMARY KEY(`day`)\n);",
      "CREATE TABLE `match_details` (\n\t`match_id` int NOT NULL,\n\t`events_synced_at` datetime,\n\t`events_count` int NOT NULL DEFAULT 0,\n\tCONSTRAINT `match_details_match_id` PRIMARY KEY(`match_id`)\n);",
      "CREATE TABLE `match_events` (\n\t`id` int AUTO_INCREMENT NOT NULL,\n\t`match_id` int NOT NULL,\n\t`team_id` int,\n\t`minute` int,\n\t`kind` varchar(40) NOT NULL,\n\t`detail` varchar(80),\n\t`player_name` varchar(120),\n\t`assist_name` varchar(120),\n\t`fetched_at` datetime NOT NULL,\n\tCONSTRAINT `match_events_id` PRIMARY KEY(`id`),\n\tCONSTRAINT `match_events_unico_idx` UNIQUE(`match_id`,`minute`,`kind`,`player_name`)\n);",
      "CREATE INDEX `match_events_match_idx` ON `match_events` (`match_id`);",
      "CREATE INDEX `match_events_jugador_idx` ON `match_events` (`kind`,`player_name`);",
    ],
  },
  {
    nombre: "0002_melodic_mandarin.sql",
    sentencias: [
      "CREATE TABLE `login_attempts` (\n\t`clave` varchar(64) NOT NULL,\n\t`fallos` int NOT NULL DEFAULT 0,\n\t`desde` datetime NOT NULL,\n\tCONSTRAINT `login_attempts_clave` PRIMARY KEY(`clave`)\n);",
      "CREATE TABLE `sessions` (\n\t`id` varchar(64) NOT NULL,\n\t`user_id` int NOT NULL,\n\t`created_at` datetime NOT NULL,\n\t`expires_at` datetime NOT NULL,\n\tCONSTRAINT `sessions_id` PRIMARY KEY(`id`)\n);",
      "CREATE TABLE `users` (\n\t`id` int AUTO_INCREMENT NOT NULL,\n\t`email` varchar(190) NOT NULL,\n\t`password_hash` varchar(255) NOT NULL,\n\t`display_name` varchar(40),\n\t`fichas` int NOT NULL DEFAULT 0,\n\t`fichas_at` datetime NOT NULL,\n\t`created_at` datetime NOT NULL,\n\t`last_login_at` datetime,\n\tCONSTRAINT `users_id` PRIMARY KEY(`id`),\n\tCONSTRAINT `users_email_idx` UNIQUE(`email`)\n);",
      "CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);",
      "CREATE INDEX `sessions_expira_idx` ON `sessions` (`expires_at`);",
    ],
  },
];
