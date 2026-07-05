CREATE TABLE `system_setting` (
	`id` varchar(64) NOT NULL,
	`value` varchar(255),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `system_setting_id` PRIMARY KEY(`id`)
);
