CREATE TABLE `document_link` (
	`id` varchar(36) NOT NULL,
	`base_doc_id` varchar(36) NOT NULL,
	`base_doc_type` varchar(28) NOT NULL,
	`target_doc_id` varchar(36) NOT NULL,
	`target_doc_type` varchar(28) NOT NULL,
	`qty_milli` bigint NOT NULL DEFAULT 0,
	`amount_minor` bigint NOT NULL DEFAULT 0,
	`kind` varchar(12) NOT NULL DEFAULT 'flow',
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `document_link_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `document` ADD `settled_minor` bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `link_base_idx` ON `document_link` (`base_doc_id`);--> statement-breakpoint
CREATE INDEX `link_target_idx` ON `document_link` (`target_doc_id`);