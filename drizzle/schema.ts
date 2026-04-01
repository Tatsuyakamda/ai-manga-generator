import { int, mysqlEnum, mysqlTable, text, timestamp, varchar, json, bigint } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// 漫画プロジェクト（1回の生成 = 1プロジェクト）
export const mangaProjects = mysqlTable("manga_projects", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  title: varchar("title", { length: 255 }).notNull().default("無題の漫画"),
  originalText: text("originalText").notNull(),
  status: mysqlEnum("status", ["pending", "analyzing", "generating", "compositing", "exporting", "completed", "failed"]).default("pending").notNull(),
  errorMessage: text("errorMessage"),
  // LLMが解析したシナリオデータ（JSON）
  scenarioData: json("scenarioData"),
  // 完成した漫画のS3 URL（PDF）
  pdfUrl: text("pdfUrl"),
  // 完成した漫画のS3 URL（PNG ZIP）
  pngZipUrl: text("pngZipUrl"),
  // 完成した漫画プレビュー画像URL
  previewUrl: text("previewUrl"),
  totalPanels: int("totalPanels").default(0),
  genre: varchar("genre", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type MangaProject = typeof mangaProjects.$inferSelect;
export type InsertMangaProject = typeof mangaProjects.$inferInsert;

// 各コマの情報
export const mangaPanels = mysqlTable("manga_panels", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("projectId").notNull(),
  panelIndex: int("panelIndex").notNull(),
  // コマのメタ情報（JSON）: キャラクター、表情、背景、セリフなど
  panelData: json("panelData"),
  // 生成された画像のS3 URL
  imageUrl: text("imageUrl"),
  // 生成プロンプト
  prompt: text("prompt"),
  status: mysqlEnum("status", ["pending", "generating", "completed", "failed"]).default("pending").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type MangaPanel = typeof mangaPanels.$inferSelect;
export type InsertMangaPanel = typeof mangaPanels.$inferInsert;
