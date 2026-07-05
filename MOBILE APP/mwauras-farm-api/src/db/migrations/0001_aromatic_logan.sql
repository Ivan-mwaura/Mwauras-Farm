CREATE TABLE `account` (
	`id` varchar(36) NOT NULL,
	`code` varchar(16) NOT NULL,
	`name` varchar(120) NOT NULL,
	`type` varchar(16) NOT NULL,
	`is_control` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `account_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `business_partner` (
	`id` varchar(36) NOT NULL,
	`name` varchar(160) NOT NULL,
	`kind` varchar(12) NOT NULL DEFAULT 'customer',
	`phone` varchar(40),
	`email` varchar(160),
	`balance_minor` bigint NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `business_partner_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `cost_centre` (
	`id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`code` varchar(48) NOT NULL,
	`kind` varchar(16) NOT NULL DEFAULT 'general',
	`active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `cost_centre_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `document_line` (
	`id` varchar(36) NOT NULL,
	`document_id` varchar(36) NOT NULL,
	`item_id` varchar(36),
	`description` varchar(255),
	`cost_centre_id` varchar(36),
	`store_id` varchar(36),
	`qty_milli` bigint NOT NULL DEFAULT 0,
	`unit_price_minor` bigint NOT NULL DEFAULT 0,
	`amount_minor` bigint NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `document_line_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `document` (
	`id` varchar(36) NOT NULL,
	`doc_type` varchar(28) NOT NULL,
	`number` varchar(32) NOT NULL,
	`date` datetime NOT NULL,
	`partner_id` varchar(36),
	`cost_centre_id` varchar(36),
	`store_id` varchar(36),
	`status` varchar(12) NOT NULL DEFAULT 'posted',
	`total_minor` bigint NOT NULL DEFAULT 0,
	`memo` varchar(255),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `document_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `payment` (
	`id` varchar(36) NOT NULL,
	`document_id` varchar(36),
	`partner_id` varchar(36) NOT NULL,
	`date` datetime NOT NULL,
	`amount_minor` bigint NOT NULL,
	`method` varchar(12) NOT NULL,
	`direction` varchar(12) NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `payment_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `journal_entry` (
	`id` varchar(36) NOT NULL,
	`doc_id` varchar(36) NOT NULL,
	`date` datetime NOT NULL,
	`memo` varchar(255) NOT NULL,
	`reversed` varchar(36),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `journal_entry_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `journal_line` (
	`id` varchar(36) NOT NULL,
	`journal_id` varchar(36) NOT NULL,
	`account_id` varchar(36) NOT NULL,
	`account_code` varchar(16) NOT NULL,
	`account_name` varchar(120) NOT NULL,
	`dr_minor` bigint NOT NULL DEFAULT 0,
	`cr_minor` bigint NOT NULL DEFAULT 0,
	`partner_id` varchar(36),
	`cost_centre_id` varchar(36),
	`date` datetime NOT NULL,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `journal_line_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `account_code_idx` ON `account` (`code`);--> statement-breakpoint
CREATE INDEX `partner_kind_idx` ON `business_partner` (`kind`);--> statement-breakpoint
CREATE INDEX `cc_kind_idx` ON `cost_centre` (`kind`);--> statement-breakpoint
CREATE INDEX `line_doc_idx` ON `document_line` (`document_id`);--> statement-breakpoint
CREATE INDEX `doc_type_date_idx` ON `document` (`doc_type`,`date`);--> statement-breakpoint
CREATE INDEX `doc_partner_idx` ON `document` (`partner_id`);--> statement-breakpoint
CREATE INDEX `doc_number_idx` ON `document` (`number`);--> statement-breakpoint
CREATE INDEX `payment_partner_idx` ON `payment` (`partner_id`);--> statement-breakpoint
CREATE INDEX `je_doc_idx` ON `journal_entry` (`doc_id`);--> statement-breakpoint
CREATE INDEX `jl_journal_idx` ON `journal_line` (`journal_id`);--> statement-breakpoint
CREATE INDEX `jl_account_idx` ON `journal_line` (`account_code`);--> statement-breakpoint
CREATE INDEX `jl_partner_idx` ON `journal_line` (`partner_id`);