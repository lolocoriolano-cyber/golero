-- Los SVG de Commons cambian de color con el modo oscuro del navegador y sobre el fondo blanco quedaban invisibles: se usa la versión PNG que arma Commons.
UPDATE `competitions` SET `logo_url` = CONCAT(`logo_url`, '?width=120') WHERE `logo_url` LIKE 'https://commons.wikimedia.org/wiki/Special:FilePath/%.svg';
