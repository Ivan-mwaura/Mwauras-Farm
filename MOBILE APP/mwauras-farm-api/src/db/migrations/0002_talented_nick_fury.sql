CREATE TABLE `bom` (
	`id` varchar(36) NOT NULL,
	`name` varchar(160) NOT NULL,
	`output_item_id` varchar(36) NOT NULL,
	`output_qty_milli` bigint NOT NULL DEFAULT 0,
	`lines` json NOT NULL DEFAULT ('[]'),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `bom_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `dimension` (
	`id` varchar(36) NOT NULL,
	`name` varchar(80) NOT NULL,
	`kind` varchar(16) NOT NULL DEFAULT 'general',
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `dimension_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `gl_rule` (
	`id` varchar(36) NOT NULL,
	`name` varchar(160) NOT NULL,
	`role` varchar(16) NOT NULL,
	`item_group_id` varchar(36),
	`store_id` varchar(36),
	`cost_centre_id` varchar(36),
	`account_id` varchar(36) NOT NULL,
	`account_code` varchar(16) NOT NULL,
	`account_name` varchar(120) NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `gl_rule_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `item_group` (
	`id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`income_account_id` varchar(36),
	`cogs_account_id` varchar(36),
	`inventory_account_id` varchar(36),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `item_group_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `item` (
	`id` varchar(36) NOT NULL,
	`sku` varchar(48) NOT NULL,
	`name` varchar(160) NOT NULL,
	`kind` varchar(16) NOT NULL DEFAULT 'product',
	`item_group_id` varchar(36),
	`uom_group_id` varchar(36),
	`base_uom` varchar(24) NOT NULL DEFAULT 'each',
	`price_minor` bigint,
	`track_batches` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `item_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `store` (
	`id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`location` varchar(160),
	`inventory_account_id` varchar(36),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `store_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `uom_group` (
	`id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`base_uom` varchar(24) NOT NULL,
	`units` json NOT NULL DEFAULT ('[]'),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `uom_group_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stock_batch` (
	`id` varchar(36) NOT NULL,
	`item_id` varchar(36) NOT NULL,
	`store_id` varchar(36) NOT NULL,
	`number` varchar(32) NOT NULL,
	`qty_milli` bigint NOT NULL DEFAULT 0,
	`received_qty_milli` bigint NOT NULL DEFAULT 0,
	`unit_cost_minor` bigint NOT NULL DEFAULT 0,
	`received_at` datetime NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `stock_batch_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stock_movement` (
	`id` varchar(36) NOT NULL,
	`item_id` varchar(36) NOT NULL,
	`store_id` varchar(36) NOT NULL,
	`batch_id` varchar(36),
	`qty_milli` bigint NOT NULL,
	`direction` varchar(4) NOT NULL,
	`unit_cost_minor` bigint NOT NULL DEFAULT 0,
	`doc_id` varchar(36),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `stock_movement_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `glrule_role_idx` ON `gl_rule` (`role`);--> statement-breakpoint
CREATE INDEX `item_sku_idx` ON `item` (`sku`);--> statement-breakpoint
CREATE INDEX `item_group_idx` ON `item` (`item_group_id`);--> statement-breakpoint
CREATE INDEX `batch_item_store_idx` ON `stock_batch` (`item_id`,`store_id`);--> statement-breakpoint
CREATE INDEX `mv_item_idx` ON `stock_movement` (`item_id`);--> statement-breakpoint
CREATE INDEX `mv_doc_idx` ON `stock_movement` (`doc_id`);