-- Eurocopa y Copa América: se pedían las temporadas 2026 y 2025, que vienen
-- vacías. Ya se pide la edición 2024 (lib/site.ts, edicionCada); esto las marca
-- como nunca intentadas para que el cron las cargue primero, sin esperar la rotación.
UPDATE `competitions` SET `season` = NULL, `standings_synced_at` = NULL, `matches_synced_at` = NULL WHERE `slug` IN ('eurocopa', 'copa-america');
