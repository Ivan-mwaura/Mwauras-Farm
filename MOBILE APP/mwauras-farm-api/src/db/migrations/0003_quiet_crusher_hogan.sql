CREATE TABLE `cow` (
	`id` varchar(36) NOT NULL,
	`cost_centre_id` varchar(36) NOT NULL DEFAULT 'cc-herd',
	`tag` varchar(24) NOT NULL,
	`name` varchar(80) NOT NULL,
	`breed` varchar(40),
	`status` varchar(12) NOT NULL DEFAULT 'milking',
	`avg_daily_litres_milli` bigint NOT NULL DEFAULT 0,
	`ration_id` varchar(36),
	`active` boolean NOT NULL DEFAULT true,
	`carrying_minor` bigint NOT NULL DEFAULT 0,
	`acquisition_type` varchar(12) NOT NULL DEFAULT 'home-bred',
	`acquired_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `cow_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `crop_season` (
	`id` varchar(36) NOT NULL,
	`cost_centre_id` varchar(36) NOT NULL,
	`crop` varchar(16) NOT NULL,
	`name` varchar(120) NOT NULL,
	`year` int NOT NULL,
	`opened_at` datetime NOT NULL,
	`closed` boolean NOT NULL DEFAULT false,
	`cost_minor` bigint NOT NULL DEFAULT 0,
	`revenue_minor` bigint NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `crop_season_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `egg_record` (
	`id` varchar(36) NOT NULL,
	`flock_id` varchar(36) NOT NULL,
	`date` datetime NOT NULL,
	`eggs` int NOT NULL DEFAULT 0,
	`broken_eggs` int NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `egg_record_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `flock` (
	`id` varchar(36) NOT NULL,
	`cost_centre_id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`placed_at` datetime NOT NULL,
	`chick_count` int NOT NULL DEFAULT 0,
	`alive_count` int NOT NULL DEFAULT 0,
	`stage` varchar(12) NOT NULL DEFAULT 'brooding',
	`invested_minor` bigint NOT NULL DEFAULT 0,
	`revenue_minor` bigint NOT NULL DEFAULT 0,
	`break_even_week` int,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `flock_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `milk_record` (
	`id` varchar(36) NOT NULL,
	`cow_id` varchar(36),
	`date` datetime NOT NULL,
	`session` varchar(2) NOT NULL,
	`litres_milli` bigint NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `milk_record_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `mortality` (
	`id` varchar(36) NOT NULL,
	`flock_id` varchar(36) NOT NULL,
	`date` datetime NOT NULL,
	`count` int NOT NULL DEFAULT 0,
	`reason` varchar(120),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `mortality_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `ration_template` (
	`id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`category` varchar(16) NOT NULL DEFAULT 'milking',
	`lines` json NOT NULL DEFAULT ('[]'),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `ration_template_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `silage_batch` (
	`id` varchar(36) NOT NULL,
	`name` varchar(160) NOT NULL,
	`start_date` datetime NOT NULL,
	`total_cost_minor` bigint NOT NULL DEFAULT 0,
	`period_days` int NOT NULL DEFAULT 180,
	`daily_rate_minor` bigint NOT NULL DEFAULT 0,
	`per_session_rate_minor` bigint NOT NULL DEFAULT 0,
	`remaining_cost_minor` bigint NOT NULL DEFAULT 0,
	`end_date` datetime NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `silage_batch_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `cow_status_idx` ON `cow` (`status`);--> statement-breakpoint
CREATE INDEX `egg_flock_idx` ON `egg_record` (`flock_id`);--> statement-breakpoint
CREATE INDEX `flock_cc_idx` ON `flock` (`cost_centre_id`);--> statement-breakpoint
CREATE INDEX `milk_cow_idx` ON `milk_record` (`cow_id`);--> statement-breakpoint
CREATE INDEX `milk_date_idx` ON `milk_record` (`date`);--> statement-breakpoint
CREATE INDEX `mortality_flock_idx` ON `mortality` (`flock_id`);