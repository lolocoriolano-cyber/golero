-- Las competiciones sin logo (o con la marca vacía) toman la dirección de Highlightly armada con su id.
UPDATE `competitions` SET `logo_url` = CONCAT('https://highlightly.net/soccer/images/leagues/', `id`, '.png') WHERE `logo_url` IS NULL OR `logo_url` = '';
