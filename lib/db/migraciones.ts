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
  {
    nombre: "0003_glamorous_ender_wiggin.sql",
    sentencias: [
      "CREATE TABLE `game_period_scores` (\n\t`user_id` int NOT NULL,\n\t`juego` varchar(40) NOT NULL,\n\t`tipo` varchar(10) NOT NULL,\n\t`clave` varchar(12) NOT NULL,\n\t`elo` int NOT NULL DEFAULT 0,\n\t`jugadas` int NOT NULL DEFAULT 0,\n\t`aciertos` int NOT NULL DEFAULT 0,\n\tCONSTRAINT `game_period_scores_user_id_juego_tipo_clave_pk` PRIMARY KEY(`user_id`,`juego`,`tipo`,`clave`)\n);",
      "CREATE TABLE `game_rounds` (\n\t`id` int AUTO_INCREMENT NOT NULL,\n\t`user_id` int NOT NULL,\n\t`juego` varchar(40) NOT NULL DEFAULT 'resultado',\n\t`trivia_match_id` int NOT NULL,\n\t`dificultad` int NOT NULL,\n\t`equipo_filtro` varchar(80),\n\t`servida_el` datetime NOT NULL,\n\t`vence_el` datetime NOT NULL,\n\t`respondida_el` datetime,\n\t`respuesta_a` int,\n\t`respuesta_b` int,\n\t`acerto` boolean,\n\t`elo_delta` int,\n\t`estado` varchar(20) NOT NULL DEFAULT 'abierta',\n\tCONSTRAINT `game_rounds_id` PRIMARY KEY(`id`)\n);",
      "CREATE TABLE `game_scores` (\n\t`user_id` int NOT NULL,\n\t`juego` varchar(40) NOT NULL,\n\t`elo` int NOT NULL DEFAULT 1000,\n\t`jugadas` int NOT NULL DEFAULT 0,\n\t`aciertos` int NOT NULL DEFAULT 0,\n\t`actualizado_el` datetime NOT NULL,\n\tCONSTRAINT `game_scores_user_id_juego_pk` PRIMARY KEY(`user_id`,`juego`)\n);",
      "CREATE TABLE `trivia_matches` (\n\t`id` int AUTO_INCREMENT NOT NULL,\n\t`clave` varchar(190) NOT NULL,\n\t`anio` int NOT NULL,\n\t`competicion` varchar(80) NOT NULL,\n\t`instancia` varchar(60) NOT NULL,\n\t`equipo_a` varchar(80) NOT NULL,\n\t`goles_a` int NOT NULL,\n\t`goles_b` int NOT NULL,\n\t`equipo_b` varchar(80) NOT NULL,\n\t`dificultad` int NOT NULL,\n\t`sede` varchar(80),\n\t`nota` varchar(160),\n\t`fecha` varchar(10),\n\t`fuente` varchar(40) NOT NULL,\n\tCONSTRAINT `trivia_matches_id` PRIMARY KEY(`id`),\n\tCONSTRAINT `trivia_clave_idx` UNIQUE(`clave`)\n);",
      "CREATE INDEX `periodo_ranking_idx` ON `game_period_scores` (`juego`,`tipo`,`clave`,`elo`);",
      "CREATE INDEX `rounds_usuario_idx` ON `game_rounds` (`user_id`,`juego`,`servida_el`);",
      "CREATE INDEX `rounds_abiertas_idx` ON `game_rounds` (`estado`,`vence_el`);",
      "CREATE INDEX `rounds_vistas_idx` ON `game_rounds` (`user_id`,`trivia_match_id`);",
      "CREATE INDEX `scores_ranking_idx` ON `game_scores` (`juego`,`elo`);",
      "CREATE INDEX `trivia_dificultad_idx` ON `trivia_matches` (`dificultad`);",
      "CREATE INDEX `trivia_equipo_a_idx` ON `trivia_matches` (`equipo_a`);",
      "CREATE INDEX `trivia_equipo_b_idx` ON `trivia_matches` (`equipo_b`);",
    ],
  },
  {
    nombre: "0004_quiz_rounds.sql",
    sentencias: [
      "CREATE TABLE `quiz_rounds` (\n\t`id` int AUTO_INCREMENT NOT NULL,\n\t`user_id` int NOT NULL,\n\t`juego` varchar(40) NOT NULL,\n\t`ref` varchar(120) NOT NULL,\n\t`pregunta` text NOT NULL,\n\t`correcta` varchar(40) NOT NULL,\n\t`revelado` text NOT NULL,\n\t`servida_el` datetime NOT NULL,\n\t`vence_el` datetime NOT NULL,\n\t`respondida_el` datetime,\n\t`respuesta` varchar(40),\n\t`acerto` boolean,\n\t`elo_delta` int,\n\t`estado` varchar(20) NOT NULL DEFAULT 'abierta',\n\tCONSTRAINT `quiz_rounds_id` PRIMARY KEY(`id`)\n);",
      "CREATE INDEX `quiz_usuario_idx` ON `quiz_rounds` (`user_id`,`juego`,`estado`);",
      "CREATE INDEX `quiz_vistas_idx` ON `quiz_rounds` (`user_id`,`juego`,`ref`);",
    ],
  },
  {
    nombre: "0005_temporada.sql",
    sentencias: [
      "ALTER TABLE `competitions` ADD `matches_synced_at` datetime;",
    ],
  },
  {
    nombre: "0006_clubes_y_censo.sql",
    sentencias: [
      "CREATE TABLE `team_players` (\n\t`team_id` int NOT NULL,\n\t`player_id` int NOT NULL,\n\t`name` varchar(120) NOT NULL,\n\t`number` int,\n\t`position` varchar(40),\n\t`convocatorias` int NOT NULL DEFAULT 0,\n\t`titularidades` int NOT NULL DEFAULT 0,\n\t`last_seen_at` datetime NOT NULL,\n\tCONSTRAINT `team_players_team_id_player_id_pk` PRIMARY KEY(`team_id`,`player_id`)\n);",
      "CREATE TABLE `team_venues` (\n\t`team_id` int NOT NULL,\n\t`name` varchar(160),\n\t`city` varchar(120),\n\t`country` varchar(80),\n\t`capacity` int,\n\t`match_id` int NOT NULL,\n\t`seen_at` datetime NOT NULL,\n\tCONSTRAINT `team_venues_team_id` PRIMARY KEY(`team_id`)\n);",
      "ALTER TABLE `match_details` ADD `lineups_synced_at` datetime;",
      "ALTER TABLE `users` ADD `favorite_team_id` int;",
      "CREATE INDEX `team_players_equipo_idx` ON `team_players` (`team_id`,`last_seen_at`);",
      "CREATE INDEX `users_equipo_idx` ON `users` (`favorite_team_id`);",
    ],
  },
  {
    nombre: "0007_wikidata.sql",
    sentencias: [
      "CREATE TABLE `team_wikidata` (\n\t`team_id` int NOT NULL,\n\t`qid` varchar(20),\n\t`founded` varchar(10),\n\t`venue_name` varchar(160),\n\t`venue_opened` varchar(10),\n\t`checked_at` datetime NOT NULL,\n\tCONSTRAINT `team_wikidata_team_id` PRIMARY KEY(`team_id`)\n);",
    ],
  },
  {
    nombre: "0008_limite_registros.sql",
    sentencias: [
      "CREATE TABLE `signup_limits` (\n\t`clave` varchar(64) NOT NULL,\n\t`cuentas` int NOT NULL DEFAULT 0,\n\t`dia` varchar(10) NOT NULL,\n\tCONSTRAINT `signup_limits_clave` PRIMARY KEY(`clave`)\n);",
    ],
  },
  {
    nombre: "0009_formaciones.sql",
    sentencias: [
      "CREATE TABLE `match_lineups` (\n\t`match_id` int NOT NULL,\n\t`team_id` int NOT NULL,\n\t`formation` varchar(20),\n\t`titulares` text NOT NULL,\n\t`suplentes` text NOT NULL,\n\t`fetched_at` datetime NOT NULL,\n\tCONSTRAINT `match_lineups_match_id_team_id_pk` PRIMARY KEY(`match_id`,`team_id`)\n);",
    ],
  },
  {
    nombre: "0010_descripciones.sql",
    sentencias: [
      "ALTER TABLE `team_wikidata` ADD `description` text;",
      "ALTER TABLE `team_wikidata` ADD `wiki_url` varchar(300);",
      "ALTER TABLE `team_wikidata` ADD `desc_checked_at` datetime;",
    ],
  },
  {
    nombre: "0011_ambitious_cannonball.sql",
    sentencias: [
      "CREATE TABLE `duel_answers` (\n\t`duel_id` int NOT NULL,\n\t`n` int NOT NULL,\n\t`user_id` int NOT NULL,\n\t`answer` varchar(80) NOT NULL,\n\t`correct` boolean NOT NULL,\n\t`points` int NOT NULL DEFAULT 0,\n\t`answered_at` datetime(3) NOT NULL,\n\tCONSTRAINT `duel_answers_duel_id_n_user_id_pk` PRIMARY KEY(`duel_id`,`n`,`user_id`)\n);",
      "CREATE TABLE `duel_rounds` (\n\t`duel_id` int NOT NULL,\n\t`n` int NOT NULL,\n\t`team_id` int NOT NULL,\n\t`team_name` varchar(120) NOT NULL,\n\t`logo_url` varchar(400) NOT NULL,\n\tCONSTRAINT `duel_rounds_duel_id_n_pk` PRIMARY KEY(`duel_id`,`n`)\n);",
      "CREATE TABLE `duels` (\n\t`id` int AUTO_INCREMENT NOT NULL,\n\t`challenger_id` int NOT NULL,\n\t`opponent_id` int NOT NULL,\n\t`status` varchar(12) NOT NULL DEFAULT 'invitado',\n\t`total_rounds` int NOT NULL DEFAULT 10,\n\t`current_round` int NOT NULL DEFAULT 0,\n\t`round_started_at` datetime(3),\n\t`round_ended_at` datetime(3),\n\t`score_challenger` int NOT NULL DEFAULT 0,\n\t`score_opponent` int NOT NULL DEFAULT 0,\n\t`winner_id` int,\n\t`created_at` datetime NOT NULL,\n\t`started_at` datetime,\n\t`finished_at` datetime,\n\t`challenger_seen_at` datetime,\n\t`opponent_seen_at` datetime,\n\tCONSTRAINT `duels_id` PRIMARY KEY(`id`)\n);",
      "CREATE TABLE `friendships` (\n\t`user_low` int NOT NULL,\n\t`user_high` int NOT NULL,\n\t`requested_by` int NOT NULL,\n\t`status` varchar(12) NOT NULL DEFAULT 'pendiente',\n\t`created_at` datetime NOT NULL,\n\t`accepted_at` datetime,\n\tCONSTRAINT `friendships_user_low_user_high_pk` PRIMARY KEY(`user_low`,`user_high`)\n);",
      "ALTER TABLE `users` ADD `username` varchar(20);",
      "ALTER TABLE `users` ADD CONSTRAINT `users_username_idx` UNIQUE(`username`);",
      "CREATE INDEX `duels_challenger_idx` ON `duels` (`challenger_id`,`status`);",
      "CREATE INDEX `duels_opponent_idx` ON `duels` (`opponent_id`,`status`);",
      "CREATE INDEX `friendships_high_idx` ON `friendships` (`user_high`);",
    ],
  },
  {
    nombre: "0012_broken_trauma.sql",
    sentencias: [
      "CREATE TABLE `mission_claims` (\n\t`user_id` int NOT NULL,\n\t`mision_id` varchar(40) NOT NULL,\n\t`periodo` varchar(12) NOT NULL,\n\t`fichas` int NOT NULL,\n\t`claimed_at` datetime NOT NULL,\n\tCONSTRAINT `mission_claims_user_id_mision_id_periodo_pk` PRIMARY KEY(`user_id`,`mision_id`,`periodo`)\n);",
    ],
  },
  {
    nombre: "0013_perfect_liz_osborn.sql",
    sentencias: [
      "ALTER TABLE `duel_rounds` MODIFY COLUMN `team_id` int;",
      "ALTER TABLE `duel_rounds` MODIFY COLUMN `team_name` varchar(120);",
      "ALTER TABLE `duel_rounds` MODIFY COLUMN `logo_url` varchar(400);",
      "ALTER TABLE `duel_rounds` ADD `question` text;",
      "ALTER TABLE `duel_rounds` ADD `correct_id` varchar(40);",
      "ALTER TABLE `duel_rounds` ADD `reveal` text;",
      "ALTER TABLE `duels` ADD `kind` varchar(16) DEFAULT 'escudos' NOT NULL;",
    ],
  },
  {
    nombre: "0014_reflective_old_lace.sql",
    sentencias: [
      "CREATE TABLE `match_predictions` (\n\t`user_id` int NOT NULL,\n\t`match_id` int NOT NULL,\n\t`home_goals` int NOT NULL,\n\t`away_goals` int NOT NULL,\n\t`created_at` datetime NOT NULL,\n\t`settled_at` datetime,\n\t`reward` int NOT NULL DEFAULT 0,\n\tCONSTRAINT `match_predictions_user_id_match_id_pk` PRIMARY KEY(`user_id`,`match_id`)\n);",
      "CREATE INDEX `match_predictions_match_idx` ON `match_predictions` (`match_id`,`settled_at`);",
    ],
  },
  {
    nombre: "0015_dry_landau.sql",
    sentencias: [
      "CREATE TABLE `career_results` (\n\t`id` int AUTO_INCREMENT NOT NULL,\n\t`user_id` int NOT NULL,\n\t`goals` int NOT NULL,\n\t`peak` int NOT NULL,\n\t`clubs` int NOT NULL,\n\t`score` int NOT NULL,\n\t`ended_at` datetime NOT NULL,\n\tCONSTRAINT `career_results_id` PRIMARY KEY(`id`)\n);",
      "CREATE TABLE `career_runs` (\n\t`user_id` int NOT NULL,\n\t`state` text NOT NULL,\n\t`recorded` boolean NOT NULL DEFAULT false,\n\t`updated_at` datetime NOT NULL,\n\tCONSTRAINT `career_runs_user_id` PRIMARY KEY(`user_id`)\n);",
      "CREATE INDEX `career_results_score_idx` ON `career_results` (`score`);",
      "CREATE INDEX `career_results_user_idx` ON `career_results` (`user_id`);",
    ],
  },
  {
    nombre: "0016_busy_shriek.sql",
    sentencias: [
      "ALTER TABLE `career_results` ADD `country` varchar(40) DEFAULT '' NOT NULL;",
      "ALTER TABLE `career_results` ADD `position` varchar(16) DEFAULT '' NOT NULL;",
      "ALTER TABLE `career_results` ADD `trophies` int DEFAULT 0 NOT NULL;",
      "ALTER TABLE `career_results` ADD `ballons` int DEFAULT 0 NOT NULL;",
    ],
  },
  {
    nombre: "0017_curious_crystal.sql",
    sentencias: [
      "CREATE TABLE `fantasy_settled` (\n\t`user_id` int NOT NULL,\n\t`match_id` int NOT NULL,\n\t`player_id` int NOT NULL,\n\t`points` int NOT NULL,\n\tCONSTRAINT `fantasy_settled_user_id_match_id_player_id_pk` PRIMARY KEY(`user_id`,`match_id`,`player_id`)\n);",
      "CREATE TABLE `fantasy_teams` (\n\t`user_id` int NOT NULL,\n\t`squad` text NOT NULL,\n\t`points` int NOT NULL DEFAULT 0,\n\t`updated_at` datetime NOT NULL,\n\tCONSTRAINT `fantasy_teams_user_id` PRIMARY KEY(`user_id`)\n);",
      "CREATE INDEX `fantasy_teams_points_idx` ON `fantasy_teams` (`points`);",
    ],
  },
  {
    nombre: "0018_strong_molecule_man.sql",
    sentencias: [
      "CREATE TABLE `fantasy_resultados` (\n\t`id` int AUTO_INCREMENT NOT NULL,\n\t`user_id` int NOT NULL,\n\t`valoracion` int NOT NULL,\n\t`rondas` int NOT NULL,\n\t`campeon` boolean NOT NULL DEFAULT false,\n\t`ended_at` datetime NOT NULL,\n\tCONSTRAINT `fantasy_resultados_id` PRIMARY KEY(`id`)\n);",
      "CREATE TABLE `fantasy_torneos` (\n\t`user_id` int NOT NULL,\n\t`state` text NOT NULL,\n\t`recorded` boolean NOT NULL DEFAULT false,\n\t`updated_at` datetime NOT NULL,\n\tCONSTRAINT `fantasy_torneos_user_id` PRIMARY KEY(`user_id`)\n);",
      "CREATE INDEX `fantasy_resultados_user_idx` ON `fantasy_resultados` (`user_id`);",
    ],
  },
  {
    nombre: "0019_quiet_the_leader.sql",
    sentencias: [
      "CREATE TABLE `password_resets` (\n\t`token_hash` varchar(64) NOT NULL,\n\t`user_id` int NOT NULL,\n\t`created_at` datetime NOT NULL,\n\t`expires_at` datetime NOT NULL,\n\t`used_at` datetime,\n\tCONSTRAINT `password_resets_token_hash` PRIMARY KEY(`token_hash`)\n);",
      "CREATE INDEX `password_resets_user_idx` ON `password_resets` (`user_id`,`created_at`);",
    ],
  },
  {
    nombre: "0020_limpiar_recuperar.sql",
    sentencias: [
      "-- Los pedidos de recuperación del 9/12/2026 fallaron por la configuración del correo y ninguno llegó; se borran para que no cuenten en el tope por hora.\nDELETE FROM `password_resets`;",
    ],
  },
  {
    nombre: "0021_corregir_sedes.sql",
    sentencias: [
      "-- Sedes guardadas en otro país que el del club (venían de partidos de copa o en cancha neutral): se borran junto con lo que se buscó en Wikidata a partir de ellas, para que se vuelva a buscar bien.\nDELETE tw FROM `team_wikidata` tw JOIN `team_venues` tv ON tv.`team_id` = tw.`team_id` JOIN `teams` t ON t.`id` = tv.`team_id` WHERE t.`country_name` IS NOT NULL AND tv.`country` IS NOT NULL AND LOWER(t.`country_name`) <> LOWER(tv.`country`) AND LOWER(t.`country_name`) NOT IN ('england','scotland','wales','northern ireland','united kingdom','usa','united states','united states of america','canada') AND (t.`kind` IS NULL OR t.`kind` = 'club');",
      "DELETE tv FROM `team_venues` tv JOIN `teams` t ON t.`id` = tv.`team_id` WHERE t.`country_name` IS NOT NULL AND tv.`country` IS NOT NULL AND LOWER(t.`country_name`) <> LOWER(tv.`country`) AND LOWER(t.`country_name`) NOT IN ('england','scotland','wales','northern ireland','united kingdom','usa','united states','united states of america','canada') AND (t.`kind` IS NULL OR t.`kind` = 'club');",
    ],
  },
  {
    nombre: "0022_recuperar_sedes.sql",
    sentencias: [
      "-- La limpieza anterior también borró la sede de los clubes que la API marca con país «World». Para recuperarlas se vuelve a pedir el último partido de local de cada club sin sede (el detalle trae la sede).\nUPDATE `match_details` md JOIN `matches` m ON m.`id` = md.`match_id` JOIN (SELECT `home_team_id`, MAX(`kickoff_at`) AS k FROM `matches` WHERE `status` = 'finished' AND `home_team_id` NOT IN (SELECT `team_id` FROM `team_venues`) GROUP BY `home_team_id`) x ON x.`home_team_id` = m.`home_team_id` AND x.k = m.`kickoff_at` SET md.`events_synced_at` = NULL;",
    ],
  },
  {
    nombre: "0023_estadisticas_historial.sql",
    sentencias: [
      "CREATE TABLE `head_to_head` (\n\t`team_low` int NOT NULL,\n\t`team_high` int NOT NULL,\n\t`data` text NOT NULL,\n\t`fetched_at` datetime NOT NULL,\n\tCONSTRAINT `head_to_head_team_low_team_high_pk` PRIMARY KEY(`team_low`,`team_high`)\n);",
      "CREATE TABLE `match_stats` (\n\t`match_id` int NOT NULL,\n\t`team_id` int NOT NULL,\n\t`stats` text NOT NULL,\n\t`fetched_at` datetime NOT NULL,\n\tCONSTRAINT `match_stats_match_id_team_id_pk` PRIMARY KEY(`match_id`,`team_id`)\n);",
      "UPDATE `match_details` md JOIN `matches` m ON m.`id` = md.`match_id` SET md.`events_synced_at` = NULL WHERE m.`status` = 'finished' AND m.`kickoff_at` >= NOW() - INTERVAL 3 DAY;",
    ],
  },
  {
    nombre: "0024_logos_faltantes.sql",
    sentencias: [
      "-- Las competiciones sin logo (o con la marca vacía) toman la dirección de Highlightly armada con su id.\nUPDATE `competitions` SET `logo_url` = CONCAT('https://highlightly.net/soccer/images/leagues/', `id`, '.png') WHERE `logo_url` IS NULL OR `logo_url` = '';",
    ],
  },
  {
    nombre: "0025_logos_por_id.sql",
    sentencias: [
      "-- Las competiciones sin logo (o con la marca vacía) toman la dirección de Highlightly armada con su id.\nUPDATE `competitions` SET `logo_url` = CONCAT('https://highlightly.net/soccer/images/leagues/', `id`, '.png') WHERE `logo_url` IS NULL OR `logo_url` = '';",
    ],
  },
  {
    nombre: "0026_logos_commons.sql",
    sentencias: [
      "-- Logos que Highlightly no tiene: se usan los de Wikimedia Commons (archivos de uso libre).\nUPDATE `competitions` SET `logo_url` = 'https://commons.wikimedia.org/wiki/Special:FilePath/Campeonato_Brasileiro_S%C3%A9rie_A_logo_(2026).svg' WHERE `slug` = 'brasileirao';",
      "UPDATE `competitions` SET `logo_url` = 'https://commons.wikimedia.org/wiki/Special:FilePath/Campeonato_Brasileiro_S%C3%A9rie_B_logo_(2026).svg' WHERE `slug` = 'brasileirao-serie-b';",
      "UPDATE `competitions` SET `logo_url` = 'https://commons.wikimedia.org/wiki/Special:FilePath/2026_FIFA_World_Cup_emblem.svg' WHERE `slug` = 'mundial';",
    ],
  },
  {
    nombre: "0027_logos_commons_png.sql",
    sentencias: [
      "-- Los SVG de Commons cambian de color con el modo oscuro del navegador y sobre el fondo blanco quedaban invisibles: se usa la versión PNG que arma Commons.\nUPDATE `competitions` SET `logo_url` = CONCAT(`logo_url`, '?width=120') WHERE `logo_url` LIKE 'https://commons.wikimedia.org/wiki/Special:FilePath/%.svg';",
    ],
  },
  {
    nombre: "0028_noticias.sql",
    sentencias: [
      "CREATE TABLE `news` (\n\t`id` varchar(64) NOT NULL,\n\t`source` varchar(60) NOT NULL,\n\t`title` varchar(300) NOT NULL,\n\t`link` varchar(600) NOT NULL,\n\t`published_at` datetime NOT NULL,\n\t`fichaje` boolean NOT NULL DEFAULT false,\n\t`fetched_at` datetime NOT NULL,\n\tCONSTRAINT `news_id` PRIMARY KEY(`id`)\n);",
      "CREATE INDEX `news_fecha_idx` ON `news` (`published_at`);",
    ],
  },
  {
    nombre: "0029_sacar_primera_d.sql",
    sentencias: [
      "DELETE FROM `standings` WHERE `competition_id` IN (SELECT `id` FROM (SELECT `id` FROM `competitions` WHERE `slug` = 'primera-d') AS c);",
      "DELETE FROM `matches` WHERE `competition_id` IN (SELECT `id` FROM (SELECT `id` FROM `competitions` WHERE `slug` = 'primera-d') AS c);",
      "DELETE FROM `competitions` WHERE `slug` = 'primera-d';",
    ],
  },
  {
    nombre: "0030_carrera_asistencias.sql",
    sentencias: [
      "ALTER TABLE `career_results` ADD `assists` int DEFAULT 0 NOT NULL;",
    ],
  },
  {
    nombre: "0031_picadito.sql",
    sentencias: [
      "CREATE TABLE `picadito_partidos` (\n\t`id` int AUTO_INCREMENT NOT NULL,\n\t`user_id` int NOT NULL,\n\t`por_equipo` int NOT NULL,\n\t`dificultad` varchar(10) NOT NULL,\n\t`club_id` int,\n\t`started_at` datetime NOT NULL,\n\t`finished_at` datetime,\n\t`goles_favor` int,\n\t`goles_contra` int,\n\t`puntos` int NOT NULL DEFAULT 0,\n\tCONSTRAINT `picadito_partidos_id` PRIMARY KEY(`id`)\n);",
      "CREATE INDEX `picadito_user_idx` ON `picadito_partidos` (`user_id`,`started_at`);",
    ],
  },
  {
    nombre: "0032_picadito_salas.sql",
    sentencias: [
      "CREATE TABLE `picadito_salas` (\n\t`codigo` varchar(8) NOT NULL,\n\t`host_id` int NOT NULL,\n\t`invitado_id` int,\n\t`estado` varchar(12) NOT NULL,\n\t`publica` boolean NOT NULL DEFAULT true,\n\t`oferta` text,\n\t`respuesta` text,\n\t`creada` datetime NOT NULL,\n\t`actualizada` datetime NOT NULL,\n\t`empezada` datetime,\n\t`resultado_host` varchar(10),\n\t`resultado_invitado` varchar(10),\n\tCONSTRAINT `picadito_salas_codigo` PRIMARY KEY(`codigo`)\n);",
      "CREATE INDEX `picadito_salas_estado_idx` ON `picadito_salas` (`estado`,`actualizada`);",
    ],
  },
  {
    nombre: "0033_picadito_lugares.sql",
    sentencias: [
      "CREATE TABLE `picadito_lugares` (\n\t`codigo` varchar(8) NOT NULL,\n\t`lugar` int NOT NULL,\n\t`user_id` int NOT NULL,\n\t`oferta` text,\n\t`respuesta` text,\n\t`resultado` varchar(10),\n\t`unido` datetime NOT NULL,\n\tCONSTRAINT `picadito_lugares_codigo_lugar_pk` PRIMARY KEY(`codigo`,`lugar`)\n);",
      "ALTER TABLE `picadito_salas` ADD `capacidad` int DEFAULT 2 NOT NULL;",
      "CREATE INDEX `picadito_lugares_user_idx` ON `picadito_lugares` (`user_id`);",
    ],
  },
  {
    nombre: "0034_cargar_eurocopa_copa_america.sql",
    sentencias: [
      "-- Eurocopa y Copa América: se pedían las temporadas 2026 y 2025, que vienen\n-- vacías. Ya se pide la edición 2024 (lib/site.ts, edicionCada); esto las marca\n-- como nunca intentadas para que el cron las cargue primero, sin esperar la rotación.\nUPDATE `competitions` SET `season` = NULL, `standings_synced_at` = NULL, `matches_synced_at` = NULL WHERE `slug` IN ('eurocopa', 'copa-america');",
    ],
  },
  {
    nombre: "0034_fichas_de_jugadores.sql",
    sentencias: [
      "CREATE TABLE `champion_crests` (\n\t`clave` varchar(140) NOT NULL,\n\t`nombre` varchar(160) NOT NULL,\n\t`logo` varchar(400),\n\t`team_id` int,\n\t`checked_at` datetime NOT NULL,\n\tCONSTRAINT `champion_crests_clave` PRIMARY KEY(`clave`)\n);",
      "CREATE TABLE `player_profiles` (\n\t`player_id` int NOT NULL,\n\t`name` varchar(120),\n\t`full_name` varchar(160),\n\t`photo` varchar(400),\n\t`birth_date` varchar(20),\n\t`birth_place` varchar(160),\n\t`citizenship` varchar(160),\n\t`position` varchar(60),\n\t`height` varchar(20),\n\t`foot` varchar(20),\n\t`current_club` varchar(120),\n\t`joined_at` varchar(20),\n\t`contract_expiry` varchar(20),\n\t`transfers` text,\n\t`per_competition` text,\n\t`per_club` text,\n\t`fetched_at` datetime NOT NULL,\n\t`error` varchar(200),\n\tCONSTRAINT `player_profiles_player_id` PRIMARY KEY(`player_id`)\n);",
    ],
  },
  {
    nombre: "0035_descripcion_de_jugadores.sql",
    sentencias: [
      "ALTER TABLE `player_profiles` ADD `qid` varchar(20);",
      "ALTER TABLE `player_profiles` ADD `description` text;",
      "ALTER TABLE `player_profiles` ADD `wiki_url` varchar(300);",
    ],
  },
  {
    nombre: "0035_quitar_clubes_repetidos.sql",
    sentencias: [
      "-- Equipos distintos que habían quedado vinculados al mismo club de Wikidata\n-- (Estudiantes de Caseros con el de La Plata): se desvinculan todos los de cada\n-- grupo para que la búsqueda los vuelva a revisar, ahora con la regla de un\n-- club por equipo (lib/wikidata.ts).\nUPDATE `team_wikidata` tw JOIN (SELECT `qid` FROM `team_wikidata` WHERE `qid` IS NOT NULL GROUP BY `qid` HAVING COUNT(*) > 1) d ON tw.`qid` = d.`qid` SET tw.`qid` = NULL, tw.`description` = NULL, tw.`wiki_url` = NULL, tw.`founded` = NULL, tw.`venue_name` = NULL, tw.`venue_opened` = NULL, tw.`checked_at` = '2000-01-01 00:00:00', tw.`desc_checked_at` = NULL;",
    ],
  },
  {
    nombre: "0036_visitantes.sql",
    sentencias: [
      "CREATE TABLE `site_visitors` (\n\t`visitor_id` varchar(36) NOT NULL,\n\t`day` varchar(10) NOT NULL,\n\t`user_id` int,\n\t`first_at` datetime NOT NULL,\n\t`last_at` datetime NOT NULL,\n\t`path` varchar(190),\n\t`pages` int NOT NULL DEFAULT 1,\n\t`device` varchar(12),\n\tCONSTRAINT `site_visitors_visitor_id_day_pk` PRIMARY KEY(`visitor_id`,`day`)\n);",
      "CREATE INDEX `site_visitors_last_idx` ON `site_visitors` (`last_at`);",
      "CREATE INDEX `site_visitors_day_idx` ON `site_visitors` (`day`);",
    ],
  },
  {
    nombre: "0037_final_clausura_2026.sql",
    sentencias: [
      "-- Final del Clausura 2026, River 0-0 Rosario Central: ganó River 4-2 por penales,\n-- pero la API mandaba los penales y las formaciones con local y visitante al revés\n-- (ver lib/correcciones.ts). Se corrigen los datos ya guardados.\nUPDATE `matches` SET `penalties` = '4-2' WHERE `id` = 1407961562 AND `penalties` = '2-4';",
      "UPDATE `match_lineups` SET `team_id` = 0 WHERE `match_id` = 1407961562 AND `team_id` = 370969;",
      "UPDATE `match_lineups` SET `team_id` = 370969 WHERE `match_id` = 1407961562 AND `team_id` = 372671;",
      "UPDATE `match_lineups` SET `team_id` = 372671 WHERE `match_id` = 1407961562 AND `team_id` = 0;",
      "-- Los planteles sumaron a los jugadores de esa final en el club equivocado: se\n-- borran esas filas (las que solo salieron de esa final y cuyo jugador ya está en el otro club).\nDELETE tp FROM `team_players` tp\n  JOIN `matches` m ON m.`id` = 1407961562\n  JOIN `team_players` o ON o.`player_id` = tp.`player_id`\n    AND o.`team_id` = IF(tp.`team_id` = 370969, 372671, 370969)\nWHERE tp.`team_id` IN (370969, 372671)\n  AND tp.`convocatorias` = 1\n  AND tp.`last_seen_at` = m.`kickoff_at`\n  AND o.`last_seen_at` < m.`kickoff_at`;",
    ],
  },
  {
    nombre: "0038_final_clausura_2026_penales.sql",
    sentencias: [
      "-- La 0037 buscaba «2-4», pero la API guarda los penales como «2 - 4» y los\n-- penales no cambiaron (las formaciones sí). Esta corrige solo los penales de la\n-- final del Clausura 2026 (ganó River 4-2), comparando sin espacios.\nUPDATE `matches` SET `penalties` = '4 - 2' WHERE `id` = 1407961562 AND REPLACE(`penalties`, ' ', '') = '2-4';",
    ],
  },
  {
    nombre: "0039_instagram.sql",
    sentencias: [
      "-- Publicaciones automáticas en Instagram (lib/instagram). Una fila por cosa\n-- publicada (o intentada): la clave evita publicar dos veces lo mismo.\nCREATE TABLE `instagram_posts` (\n\t`clave` varchar(120) NOT NULL,\n\t`tipo` varchar(20) NOT NULL,\n\t`formato` varchar(10) NOT NULL,\n\t`creado_el` datetime NOT NULL,\n\t`media_id` varchar(40),\n\t`error` varchar(300),\n\tCONSTRAINT `instagram_posts_clave` PRIMARY KEY(`clave`)\n);",
      "CREATE INDEX `instagram_posts_creado_idx` ON `instagram_posts` (`creado_el`);",
      "-- Valores sueltos que el sitio necesita recordar (por ejemplo, el token de\n-- Instagram renovado).\nCREATE TABLE `ajustes` (\n\t`clave` varchar(60) NOT NULL,\n\t`valor` text,\n\t`actualizado_el` datetime NOT NULL,\n\tCONSTRAINT `ajustes_clave` PRIMARY KEY(`clave`)\n);",
    ],
  },
];
