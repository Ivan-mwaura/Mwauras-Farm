CREATE TABLE `animal_asset` (
	`id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`kind` varchar(12) NOT NULL,
	`carrying_minor` bigint NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `animal_asset_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `fixed_asset` (
	`id` varchar(36) NOT NULL,
	`name` varchar(160) NOT NULL,
	`category` varchar(40) NOT NULL DEFAULT 'equipment',
	`cost_minor` bigint NOT NULL DEFAULT 0,
	`accumulated_depn_minor` bigint NOT NULL DEFAULT 0,
	`book_value_minor` bigint NOT NULL DEFAULT 0,
	`acquired_at` datetime,
	`useful_life_years` int NOT NULL DEFAULT 5,
	`method` varchar(20) NOT NULL DEFAULT 'straight-line',
	`salvage_minor` bigint NOT NULL DEFAULT 0,
	`status` varchar(12) NOT NULL DEFAULT 'active',
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `fixed_asset_id` PRIMARY KEY(`id`)
);
