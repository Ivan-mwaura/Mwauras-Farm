CREATE TABLE `stock_count` (
	`id` varchar(36) NOT NULL,
	`item_id` varchar(36) NOT NULL,
	`store_id` varchar(36) NOT NULL,
	`booked_milli` bigint NOT NULL DEFAULT 0,
	`counted_milli` bigint NOT NULL DEFAULT 0,
	`variance_milli` bigint NOT NULL DEFAULT 0,
	`date` datetime NOT NULL,
	`doc_id` varchar(36),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `stock_count_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `count_item_store_idx` ON `stock_count` (`item_id`,`store_id`);