-- Logos que Highlightly no tiene: se usan los de Wikimedia Commons (archivos de uso libre).
UPDATE `competitions` SET `logo_url` = 'https://commons.wikimedia.org/wiki/Special:FilePath/Campeonato_Brasileiro_S%C3%A9rie_A_logo_(2026).svg' WHERE `slug` = 'brasileirao';
--> statement-breakpoint
UPDATE `competitions` SET `logo_url` = 'https://commons.wikimedia.org/wiki/Special:FilePath/Campeonato_Brasileiro_S%C3%A9rie_B_logo_(2026).svg' WHERE `slug` = 'brasileirao-serie-b';
--> statement-breakpoint
UPDATE `competitions` SET `logo_url` = 'https://commons.wikimedia.org/wiki/Special:FilePath/2026_FIFA_World_Cup_emblem.svg' WHERE `slug` = 'mundial';
