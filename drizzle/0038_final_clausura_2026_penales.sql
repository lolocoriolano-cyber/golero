-- La 0037 buscaba «2-4», pero la API guarda los penales como «2 - 4» y los
-- penales no cambiaron (las formaciones sí). Esta corrige solo los penales de la
-- final del Clausura 2026 (ganó River 4-2), comparando sin espacios.
UPDATE `matches` SET `penalties` = '4 - 2' WHERE `id` = 1407961562 AND REPLACE(`penalties`, ' ', '') = '2-4';
