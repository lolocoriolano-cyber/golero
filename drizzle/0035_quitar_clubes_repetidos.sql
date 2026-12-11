-- Equipos distintos que habían quedado vinculados al mismo club de Wikidata
-- (Estudiantes de Caseros con el de La Plata): se desvinculan todos los de cada
-- grupo para que la búsqueda los vuelva a revisar, ahora con la regla de un
-- club por equipo (lib/wikidata.ts).
UPDATE `team_wikidata` tw JOIN (SELECT `qid` FROM `team_wikidata` WHERE `qid` IS NOT NULL GROUP BY `qid` HAVING COUNT(*) > 1) d ON tw.`qid` = d.`qid` SET tw.`qid` = NULL, tw.`description` = NULL, tw.`wiki_url` = NULL, tw.`founded` = NULL, tw.`venue_name` = NULL, tw.`venue_opened` = NULL, tw.`checked_at` = '2000-01-01 00:00:00', tw.`desc_checked_at` = NULL;
