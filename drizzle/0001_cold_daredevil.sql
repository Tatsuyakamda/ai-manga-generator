CREATE TABLE `manga_panels` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`panelIndex` int NOT NULL,
	`panelData` json,
	`imageUrl` text,
	`prompt` text,
	`status` enum('pending','generating','completed','failed') NOT NULL DEFAULT 'pending',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `manga_panels_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `manga_projects` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`title` varchar(255) NOT NULL DEFAULT '無題の漫画',
	`originalText` text NOT NULL,
	`status` enum('pending','analyzing','generating','compositing','exporting','completed','failed') NOT NULL DEFAULT 'pending',
	`errorMessage` text,
	`scenarioData` json,
	`pdfUrl` text,
	`pngZipUrl` text,
	`previewUrl` text,
	`totalPanels` int DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `manga_projects_id` PRIMARY KEY(`id`)
);
