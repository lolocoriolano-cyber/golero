ALTER TABLE `users` ADD `google_sub` varchar(64);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_google_idx` UNIQUE(`google_sub`);