DELETE FROM `standings` WHERE `competition_id` IN (SELECT `id` FROM (SELECT `id` FROM `competitions` WHERE `slug` = 'primera-d') AS c);
--> statement-breakpoint
DELETE FROM `matches` WHERE `competition_id` IN (SELECT `id` FROM (SELECT `id` FROM `competitions` WHERE `slug` = 'primera-d') AS c);
--> statement-breakpoint
DELETE FROM `competitions` WHERE `slug` = 'primera-d';
