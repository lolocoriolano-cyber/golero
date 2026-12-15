-- Final del Clausura 2026, River 0-0 Rosario Central: ganó River 4-2 por penales,
-- pero la API mandaba los penales y las formaciones con local y visitante al revés
-- (ver lib/correcciones.ts). Se corrigen los datos ya guardados.
UPDATE `matches` SET `penalties` = '4-2' WHERE `id` = 1407961562 AND `penalties` = '2-4';
--> statement-breakpoint
UPDATE `match_lineups` SET `team_id` = 0 WHERE `match_id` = 1407961562 AND `team_id` = 370969;
--> statement-breakpoint
UPDATE `match_lineups` SET `team_id` = 370969 WHERE `match_id` = 1407961562 AND `team_id` = 372671;
--> statement-breakpoint
UPDATE `match_lineups` SET `team_id` = 372671 WHERE `match_id` = 1407961562 AND `team_id` = 0;
--> statement-breakpoint
-- Los planteles sumaron a los jugadores de esa final en el club equivocado: se
-- borran esas filas (las que solo salieron de esa final y cuyo jugador ya está en el otro club).
DELETE tp FROM `team_players` tp
  JOIN `matches` m ON m.`id` = 1407961562
  JOIN `team_players` o ON o.`player_id` = tp.`player_id`
    AND o.`team_id` = IF(tp.`team_id` = 370969, 372671, 370969)
WHERE tp.`team_id` IN (370969, 372671)
  AND tp.`convocatorias` = 1
  AND tp.`last_seen_at` = m.`kickoff_at`
  AND o.`last_seen_at` < m.`kickoff_at`;
