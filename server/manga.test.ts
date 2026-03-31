import { describe, expect, it, vi, beforeEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// DB helpers をモック
vi.mock("./db", () => ({
  createMangaProject: vi.fn().mockResolvedValue(42),
  getMangaProjectById: vi.fn().mockResolvedValue({
    id: 42,
    userId: 1,
    title: "テスト漫画",
    status: "completed",
    pdfUrl: "https://example.com/test.pdf",
    pngZipUrl: "https://example.com/test.zip",
    previewUrl: "https://example.com/preview.png",
    totalPanels: 4,
    originalText: "テスト原稿",
    errorMessage: null,
    scenarioData: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }),
  getMangaProjectsByUserId: vi.fn().mockResolvedValue([
    {
      id: 1,
      userId: 1,
      title: "過去の漫画",
      status: "completed",
      pdfUrl: "https://example.com/old.pdf",
      pngZipUrl: null,
      previewUrl: null,
      totalPanels: 6,
      originalText: "過去の原稿",
      errorMessage: null,
      scenarioData: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]),
  getMangaPanelsByProjectId: vi.fn().mockResolvedValue([
    { id: 1, projectId: 42, panelIndex: 0, imageUrl: "https://example.com/panel1.png", status: "completed", panelData: null, prompt: "test", createdAt: new Date() },
  ]),
  upsertUser: vi.fn(),
  getUserByOpenId: vi.fn(),
}));

// mangaGenerator をモック（バックグラウンド実行なので）
vi.mock("./mangaGenerator", () => ({
  runMangaGeneration: vi.fn().mockResolvedValue(undefined),
}));

function createMockContext(userId = 1): TrpcContext {
  return {
    user: {
      id: userId,
      openId: "test-user",
      email: "test@example.com",
      name: "テストユーザー",
      loginMethod: "manus",
      role: "user",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: vi.fn() } as unknown as TrpcContext["res"],
  };
}

describe("manga.generate", () => {
  it("有効なテキストでプロジェクトIDを返す", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.manga.generate({ text: "これはテスト用の原稿テキストです。" });
    expect(result).toHaveProperty("projectId");
    expect(typeof result.projectId).toBe("number");
  });

  it("10文字未満のテキストはエラーになる", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.manga.generate({ text: "短い" })).rejects.toThrow();
  });
});

describe("manga.getProject", () => {
  it("自分のプロジェクトを取得できる", async () => {
    const ctx = createMockContext(1);
    const caller = appRouter.createCaller(ctx);
    const result = await caller.manga.getProject({ projectId: 42 });
    expect(result.project.id).toBe(42);
    expect(result.project.title).toBe("テスト漫画");
    expect(result.panels).toHaveLength(1);
  });

  it("他人のプロジェクトはエラーになる", async () => {
    const ctx = createMockContext(999); // 別ユーザー
    const caller = appRouter.createCaller(ctx);
    // getMangaProjectByIdはuserIdが1のプロジェクトを返すので、userId=999ではエラー
    await expect(caller.manga.getProject({ projectId: 42 })).rejects.toThrow("プロジェクトが見つかりません");
  });
});

describe("manga.listProjects", () => {
  it("ユーザーのプロジェクト一覧を返す", async () => {
    const ctx = createMockContext(1);
    const caller = appRouter.createCaller(ctx);
    const result = await caller.manga.listProjects();
    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBeGreaterThan(0);
    expect(result[0]).toHaveProperty("title");
  });
});

describe("auth.logout", () => {
  it("ログアウトでsuccess:trueを返す", async () => {
    const ctx = createMockContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.logout();
    expect(result).toEqual({ success: true });
  });
});
