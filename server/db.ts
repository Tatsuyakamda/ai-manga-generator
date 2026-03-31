import { eq, desc } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, mangaProjects, mangaPanels, InsertMangaProject, InsertMangaPanel } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) { console.warn("[Database] Cannot upsert user: database not available"); return; }
  try {
    const values: InsertUser = { openId: user.openId };
    const updateSet: Record<string, unknown> = {};
    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];
    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.lastSignedIn !== undefined) { values.lastSignedIn = user.lastSignedIn; updateSet.lastSignedIn = user.lastSignedIn; }
    if (user.role !== undefined) { values.role = user.role; updateSet.role = user.role; }
    else if (user.openId === ENV.ownerOpenId) { values.role = 'admin'; updateSet.role = 'admin'; }
    if (!values.lastSignedIn) values.lastSignedIn = new Date();
    if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
    await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
  } catch (error) { console.error("[Database] Failed to upsert user:", error); throw error; }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) { console.warn("[Database] Cannot get user: database not available"); return undefined; }
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// --- Manga Project helpers ---

export async function createMangaProject(data: InsertMangaProject) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(mangaProjects).values(data);
  return result.insertId as number;
}

export async function getMangaProjectById(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.select().from(mangaProjects).where(eq(mangaProjects.id, id)).limit(1);
  return result[0] ?? null;
}

export async function getMangaProjectsByUserId(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.select().from(mangaProjects).where(eq(mangaProjects.userId, userId)).orderBy(desc(mangaProjects.createdAt));
}

export async function updateMangaProject(id: number, data: Partial<InsertMangaProject>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(mangaProjects).set(data).where(eq(mangaProjects.id, id));
}

// --- Manga Panel helpers ---

export async function createMangaPanel(data: InsertMangaPanel) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(mangaPanels).values(data);
  return result.insertId as number;
}

export async function getMangaPanelsByProjectId(projectId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.select().from(mangaPanels).where(eq(mangaPanels.projectId, projectId)).orderBy(mangaPanels.panelIndex);
}

export async function updateMangaPanel(id: number, data: Partial<InsertMangaPanel>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(mangaPanels).set(data).where(eq(mangaPanels.id, id));
}
