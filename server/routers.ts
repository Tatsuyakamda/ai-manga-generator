import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { z } from "zod";
import {
  createMangaProject,
  getMangaProjectById,
  getMangaProjectsByUserId,
  getMangaPanelsByProjectId,
} from "./db";
import { runMangaGeneration } from "./mangaGenerator";
import type { Request, Response } from "express";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  manga: router({
    // 漫画生成開始（非同期でバックグラウンド実行）
    generate: protectedProcedure
      .input(z.object({ text: z.string().min(10).max(50000), genre: z.string().optional() }))
      .mutation(async ({ ctx, input }) => {
        const projectId = await createMangaProject({
          userId: ctx.user.id,
          originalText: input.text,
          genre: input.genre,
          status: "pending",
        });

        // バックグラウンドで生成開始（awaitしない）
        runMangaGeneration(projectId, input.text, () => {}, input.genre).catch((err) => {
          console.error(`[Manga] Generation failed for project ${projectId}:`, err);
        });

        return { projectId };
      }),

    // プロジェクト詳細取得
    getProject: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        const project = await getMangaProjectById(input.projectId);
        if (!project || project.userId !== ctx.user.id) {
          throw new Error("プロジェクトが見つかりません");
        }
        const panels = await getMangaPanelsByProjectId(input.projectId);
        return { project, panels };
      }),

    // 履歴一覧
    listProjects: protectedProcedure.query(async ({ ctx }) => {
      return getMangaProjectsByUserId(ctx.user.id);
    }),
  }),
});

export type AppRouter = typeof appRouter;

// =====================
// SSEエンドポイント（Express直接ルート）
// /api/manga/progress/:projectId
// =====================

export function registerSseRoute(app: import("express").Express) {
  app.get("/api/manga/progress/:projectId", async (req: Request, res: Response) => {
    const projectId = parseInt(req.params.projectId, 10);
    if (isNaN(projectId)) {
      res.status(400).json({ error: "Invalid projectId" });
      return;
    }

    // SSEヘッダー設定
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.flushHeaders();

    const sendEvent = (data: object) => {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    // 現在の状態を即時送信
    try {
      const project = await getMangaProjectById(projectId);
      if (project) {
        sendEvent({
          step: project.status,
          message: getStatusMessage(project.status),
          progress: getStatusProgress(project.status),
          project,
        });

        // 完了・失敗済みならすぐ終了
        if (project.status === "completed" || project.status === "failed") {
          const panels = await getMangaPanelsByProjectId(projectId);
          sendEvent({ step: project.status, message: getStatusMessage(project.status), progress: project.status === "completed" ? 100 : 0, project, panels });
          res.end();
          return;
        }
      }
    } catch (e) {
      console.error("[SSE] Initial fetch error:", e);
    }

    // ポーリングで状態変化を監視
    let lastStatus = "";
    let lastPanelCount = 0;
    const interval = setInterval(async () => {
      try {
        const project = await getMangaProjectById(projectId);
        if (!project) return;

        const panels = await getMangaPanelsByProjectId(projectId);
        const completedPanels = panels.filter((p) => p.status === "completed").length;

        if (project.status !== lastStatus || completedPanels !== lastPanelCount) {
          lastStatus = project.status;
          lastPanelCount = completedPanels;

          const progress = getStatusProgress(project.status, completedPanels, project.totalPanels ?? 0);
          sendEvent({
            step: project.status,
            message: getStatusMessage(project.status, completedPanels, project.totalPanels ?? 0),
            progress,
            project,
            panels,
          });

          if (project.status === "completed" || project.status === "failed") {
            clearInterval(interval);
            res.end();
          }
        }
      } catch (e) {
        console.error("[SSE] Polling error:", e);
      }
    }, 2000);

    req.on("close", () => {
      clearInterval(interval);
    });
  });
}

function getStatusMessage(status: string, completedPanels = 0, totalPanels = 0): string {
  switch (status) {
    case "pending": return "生成を準備中...";
    case "analyzing": return "原稿を解析中... キャラクターとコマ情報を抽出しています";
    case "generating": return totalPanels > 0 ? `コマ画像を生成中... (${completedPanels}/${totalPanels})` : "コマ画像を生成中...";
    case "compositing": return "コマを配置して漫画を組み立て中...";
    case "exporting": return "PDFとPNGを書き出し中...";
    case "completed": return "漫画の生成が完了しました！";
    case "failed": return "生成中にエラーが発生しました";
    default: return "処理中...";
  }
}

function getStatusProgress(status: string, completedPanels = 0, totalPanels = 0): number {
  switch (status) {
    case "pending": return 5;
    case "analyzing": return 15;
    case "generating": return totalPanels > 0 ? Math.round(25 + (completedPanels / totalPanels) * 45) : 30;
    case "compositing": return 75;
    case "exporting": return 88;
    case "completed": return 100;
    case "failed": return 0;
    default: return 10;
  }
}
