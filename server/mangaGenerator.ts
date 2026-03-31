import { invokeLLM } from "./_core/llm";
import { generateImage } from "./_core/imageGeneration";
import { storagePut } from "./storage";
import { createMangaPanel, getMangaPanelsByProjectId, getMangaProjectById, updateMangaPanel, updateMangaProject } from "./db";
import puppeteer from "puppeteer-core";
import archiver from "archiver";
import { Readable } from "stream";
import { nanoid } from "nanoid";

// =====================
// 型定義
// =====================

export interface PanelData {
  index: number;
  characters: string[];
  pose: string;
  expression: string;
  background: string;
  props: string;
  dialogue: string;        // セリフ（吹き出し内）
  narration: string;       // ナレーション
  effect: string;          // 効果音・擬音
  cameraAngle: string;     // カメラアングル
  mood: string;            // 雰囲気
}

export interface ScenarioData {
  title: string;
  characters: { name: string; description: string; appearance: string }[];
  panels: PanelData[];
}

// =====================
// SSEイベント送信ユーティリティ
// =====================

export type ProgressCallback = (step: string, message: string, progress: number) => void;

// =====================
// 追加型定義
// =====================

export interface ScenarioValidationResult {
  speakerNameIntrusion: number;
  quoteMarkIntrusion: number;
  panelCountWarning: string | null;
  emptySpeechWithLongEffect: number[];
  repairedPanels: PanelData[];
}

// =====================
// stripSpeakerName（5パターン対応）
// =====================

export function stripSpeakerName(dialogue: string): string {
  if (!dialogue) return "";
  let result = dialogue.trim();
  // パターン2: 名前+「セリフ」 → セリフ（パターン1より先に判定）
  const nameQuoteMatch = result.match(/^[^\s「『【\(（:：]+「(.+)」$/);
  if (nameQuoteMatch) return nameQuoteMatch[1].trim();
  // パターン3: 全体が「」で囲まれている
  const bracketMatch = result.match(/^「(.+)」$/);
  if (bracketMatch) return bracketMatch[1].trim();
  // パターン4: 全体が『』で囲まれている
  const squareBracketMatch = result.match(/^『(.+)』$/);
  if (squareBracketMatch) return squareBracketMatch[1].trim();
  // パターン1: 話者名: セリフ / 話者名：セリフ
  result = result.replace(/^[^\s:：「『【\(（]+\s*[:：]\s*/, "");
  // パターン5: （括弧付き話者名）セリフ
  result = result.replace(/^[\(（【][^\)）】]+[\)）】]\s*/, "");
  return result.trim();
}

// =====================
// validateScenario（品質検証）
// =====================

const GENRE_PANEL_RANGES: Record<string, [number, number]> = {
  education: [4, 6],
  advertisement: [3, 5],
  horror: [4, 8],
  comedy: [4, 4],
  story: [4, 8],
  fantasy: [4, 8],
};

export function validateScenario(
  panels: PanelData[],
  genre?: string
): ScenarioValidationResult {
  let speakerNameIntrusion = 0;
  let quoteMarkIntrusion = 0;
  let panelCountWarning: string | null = null;
  const emptySpeechWithLongEffect: number[] = [];

  if (genre && GENRE_PANEL_RANGES[genre]) {
    const [min, max] = GENRE_PANEL_RANGES[genre];
    if (panels.length < min || panels.length > max) {
      panelCountWarning = `${genre}ジャンルの推奨コマ数は${min}〜${max}コマですが、${panels.length}コマになっています`;
    }
  }

  const speakerPattern = /^[^\s:：「『【\(（]+\s*[:：]\s*/;
  const quotePattern = /^「.+」$|^『.+』$/;

  const repairedPanels = panels.map((panel, idx) => {
    let dialogue = panel.dialogue ?? "";
    let narration = panel.narration ?? "";

    if (speakerPattern.test(dialogue)) {
      speakerNameIntrusion++;
      dialogue = stripSpeakerName(dialogue);
    }
    if (quotePattern.test(dialogue)) {
      quoteMarkIntrusion++;
      dialogue = dialogue.replace(/^「(.+)」$/, "$1").replace(/^『(.+)』$/, "$1");
    }
    if (dialogue === "" && narration === "" && (panel.effect?.length ?? 0) > 10) {
      emptySpeechWithLongEffect.push(idx);
    }

    return { ...panel, dialogue, narration };
  });

  return { speakerNameIntrusion, quoteMarkIntrusion, panelCountWarning, emptySpeechWithLongEffect, repairedPanels };
}

// =====================
// repairScenario（空コマ補完）
// =====================

export function repairScenario(
  panels: PanelData[],
  validation: ScenarioValidationResult
): PanelData[] {
  return validation.repairedPanels.map((p) => {
    const narration = p.dialogue === "" && p.narration === "" ? "…" : p.narration;
    return { ...p, narration };
  });
}

// =====================
// calcPanelSpans（コマ割り強弱・ジャンル対応）
// =====================

export function calcPanelSpans(
  panels: { panelData: unknown }[],
  gridCols: number,
  genre?: string
): Map<number, { colSpan: number; rowSpan: number }> {
  const result = new Map<number, { colSpan: number; rowSpan: number }>();
  const total = panels.length;

  for (let i = 0; i < total; i++) {
    const isFirst = i === 0;
    const isLast = i === total - 1;
    const data = panels[i].panelData as PanelData | null;
    const isLongDialogue = (data?.dialogue?.length ?? 0) > 20;

    if (genre === "comedy") {
      // 均一4コマ
      result.set(i, { colSpan: 1, rowSpan: 1 });
      continue;
    }
    if (genre === "horror") {
      // 縦長コマ多め
      if (isLast && i % gridCols === 0) {
        result.set(i, { colSpan: Math.min(2, gridCols), rowSpan: 1 });
      } else if (isLongDialogue && !isFirst && i % gridCols === 0) {
        result.set(i, { colSpan: 1, rowSpan: 2 });
      } else {
        result.set(i, { colSpan: 1, rowSpan: 1 });
      }
      continue;
    }
    if (genre === "fantasy") {
      // 見せ場を大きく（1コマ目・最終コマ横長）
      if (isFirst || (isLast && i % gridCols === 0)) {
        result.set(i, { colSpan: Math.min(2, gridCols), rowSpan: 1 });
      } else {
        result.set(i, { colSpan: 1, rowSpan: 1 });
      }
      continue;
    }
    // デフォルト: 4コマ時は1コマ目横長、6コマ以上は最終コマ横長
    if (total === 4 && isFirst) {
      result.set(i, { colSpan: Math.min(2, gridCols), rowSpan: 1 });
    } else if (total >= 6 && isLast && i % gridCols === 0) {
      result.set(i, { colSpan: Math.min(2, gridCols), rowSpan: 1 });
    } else {
      result.set(i, { colSpan: 1, rowSpan: 1 });
    }
  }
  return result;
}

// =====================
// STEP 1: シナリオ解析
// =====================

export async function analyzeScenario(text: string): Promise<ScenarioData> {
  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `あなたは漫画シナリオアナリストです。与えられた原稿テキストを解析し、漫画のコマ情報をJSON形式で出力してください。
コマ数は原稿の内容に応じて4〜12コマの範囲で決定してください。
各コマには必ずセリフまたはナレーションを含めてください。`,
      },
      {
        role: "user",
        content: `以下の原稿テキストを解析して、漫画のコマ情報をJSON形式で出力してください。

原稿テキスト:
${text}

出力形式（JSON）:
{
  "title": "漫画タイトル",
  "characters": [
    {
      "name": "キャラクター名",
      "description": "キャラクターの説明",
      "appearance": "外見の詳細（髪型・服装・年齢など）"
    }
  ],
  "panels": [
    {
      "index": 0,
      "characters": ["登場キャラクター名のリスト"],
      "pose": "ポーズの説明",
      "expression": "表情の説明",
      "background": "背景の説明",
      "props": "小道具の説明",
      "dialogue": "セリフ（空の場合は空文字）",
      "narration": "ナレーション（空の場合は空文字）",
      "effect": "効果音・擬音（空の場合は空文字）",
      "cameraAngle": "カメラアングル（正面/俯瞰/あおり/横顔/クローズアップ等）",
      "mood": "コマの雰囲気"
    }
  ]
}`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "scenario_data",
        strict: true,
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            characters: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  description: { type: "string" },
                  appearance: { type: "string" },
                },
                required: ["name", "description", "appearance"],
                additionalProperties: false,
              },
            },
            panels: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  index: { type: "integer" },
                  characters: { type: "array", items: { type: "string" } },
                  pose: { type: "string" },
                  expression: { type: "string" },
                  background: { type: "string" },
                  props: { type: "string" },
                  dialogue: { type: "string" },
                  narration: { type: "string" },
                  effect: { type: "string" },
                  cameraAngle: { type: "string" },
                  mood: { type: "string" },
                },
                required: ["index", "characters", "pose", "expression", "background", "props", "dialogue", "narration", "effect", "cameraAngle", "mood"],
                additionalProperties: false,
              },
            },
          },
          required: ["title", "characters", "panels"],
          additionalProperties: false,
        },
      },
    },
  });

  const rawContent = response.choices[0]?.message?.content;
  if (!rawContent) throw new Error("シナリオ解析に失敗しました");
  const content = typeof rawContent === "string" ? rawContent : JSON.stringify(rawContent);
  return JSON.parse(content) as ScenarioData;
}

// =====================
// STEP 2: コマ画像生成プロンプト構築
// =====================

function buildImagePrompt(panel: PanelData, characters: ScenarioData["characters"]): string {
  const charDescriptions = panel.characters
    .map((name) => {
      const char = characters.find((c) => c.name === name);
      return char ? `${name}（${char.appearance}）` : name;
    })
    .join("、");

  return `Japanese manga style, black and white comic panel, high quality, detailed line art.
Characters: ${charDescriptions || "no specific character"}
Pose: ${panel.pose}
Expression: ${panel.expression}
Background: ${panel.background}
Props: ${panel.props || "none"}
Camera angle: ${panel.cameraAngle}
Mood: ${panel.mood}
Style: clean manga lines, expressive faces, dynamic composition, professional manga artwork`;
}

// =====================
// STEP 3: コマ画像生成
// =====================

export async function generatePanelImages(
  projectId: number,
  scenario: ScenarioData,
  onProgress: ProgressCallback
): Promise<void> {
  const totalPanels = scenario.panels.length;

  for (let i = 0; i < scenario.panels.length; i++) {
    const panel = scenario.panels[i];
    onProgress("generating", `コマ ${i + 1}/${totalPanels} の画像を生成中...`, Math.round(30 + (i / totalPanels) * 40));

    const prompt = buildImagePrompt(panel, scenario.characters);

    try {
      // パネルレコード作成
      const panelId = await createMangaPanel({
        projectId,
        panelIndex: panel.index,
        panelData: panel as unknown as Record<string, unknown>,
        prompt,
        status: "generating",
      });

      // 画像生成
      const { url: imageUrl } = await generateImage({ prompt });

      // S3にアップロード
      if (!imageUrl) throw new Error("Image URL is empty");
      const imgRes = await fetch(imageUrl);
      const imgBuffer = Buffer.from(await imgRes.arrayBuffer());
      const key = `manga/${projectId}/panel-${i}-${nanoid(6)}.png`;
      const { url: s3Url } = await storagePut(key, imgBuffer, "image/png");

      await updateMangaPanel(panelId, { imageUrl: s3Url, status: "completed" });
    } catch (err) {
      console.error(`Panel ${i} generation failed:`, err);
      // 失敗しても続行（プレースホルダー画像を使用）
      await createMangaPanel({
        projectId,
        panelIndex: panel.index,
        panelData: panel as unknown as Record<string, unknown>,
        prompt,
        status: "failed",
      });
    }
  }
}

// =====================
// STEP 4: 漫画HTML生成（コマ割り・吹き出し）
// =====================

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function buildMangaHtml(scenario: ScenarioData, panels: { panelData: unknown; imageUrl: string | null }[], genre?: string): string {
  const total = panels.length;
  const gridCols = total > 4 ? 3 : 2;
  const panelSpans = calcPanelSpans(panels, gridCols, genre);

  const panelHtmlList = panels.map((p, i) => {
    const data = p.panelData as PanelData;
    const imgSrc = p.imageUrl || `data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300'><rect width='400' height='300' fill='%23eee'/><text x='50%25' y='50%25' text-anchor='middle' dy='.3em' font-size='18' fill='%23999'>コマ ${i + 1}</text></svg>`;

    const dialogue = data?.dialogue || "";
    const narration = data?.narration || "";
    const effect = data?.effect || "";

    const span = panelSpans.get(i);
    const spanStyle = span && span.colSpan > 1 ? ` style="grid-column: span ${span.colSpan};"` : "";

    return `
    <div class="panel panel-${i}"${spanStyle}>
      <img src="${escapeHtml(imgSrc)}" alt="コマ${i + 1}" />
      ${effect ? `<div class="effect">${escapeHtml(effect)}</div>` : ""}
      ${narration ? `<div class="narration">${escapeHtml(narration)}</div>` : ""}
      ${dialogue ? `<div class="bubble"><p>${escapeHtml(dialogue)}</p></div>` : ""}
    </div>`;
  });

  // コマ数に応じたグリッドレイアウト
  let gridTemplate = "";
  if (total <= 4) gridTemplate = "grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr;";
  else if (total <= 6) gridTemplate = "grid-template-columns: 1fr 1fr 1fr; grid-template-rows: 1fr 1fr;";
  else gridTemplate = "grid-template-columns: 1fr 1fr 1fr; grid-template-rows: repeat(4, 1fr);";

  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8"/>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { background: white; font-family: "Noto Sans JP", "Hiragino Kaku Gothic Pro", sans-serif; }
  .manga-page {
    width: 800px;
    min-height: 1130px;
    background: white;
    padding: 20px;
    display: grid;
    gap: 6px;
    ${gridTemplate}
  }
  .title-bar {
    grid-column: 1 / -1;
    text-align: center;
    font-size: 22px;
    font-weight: bold;
    padding: 10px 0 6px;
    border-bottom: 3px solid #000;
    margin-bottom: 4px;
  }
  .panel {
    position: relative;
    border: 3px solid #000;
    overflow: hidden;
    background: #f8f8f8;
    min-height: 200px;
  }
  .panel img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .bubble {
    position: absolute;
    bottom: 8px;
    left: 50%;
    transform: translateX(-50%);
    background: white;
    border: 2px solid #000;
    border-radius: 50%;
    padding: 6px 12px;
    max-width: 80%;
    text-align: center;
    font-size: 13px;
    line-height: 1.4;
    box-shadow: 2px 2px 0 rgba(0,0,0,0.15);
    white-space: pre-wrap;
    word-break: break-all;
  }
  .narration {
    position: absolute;
    top: 6px;
    left: 6px;
    right: 6px;
    background: rgba(255,255,255,0.92);
    border: 1.5px solid #333;
    padding: 4px 8px;
    font-size: 12px;
    line-height: 1.4;
    white-space: pre-wrap;
    word-break: break-all;
  }
  .effect {
    position: absolute;
    top: 50%;
    right: 10px;
    transform: translateY(-50%);
    font-size: 28px;
    font-weight: 900;
    color: #000;
    text-shadow: 2px 2px 0 #fff, -1px -1px 0 #fff;
    letter-spacing: 2px;
    writing-mode: vertical-rl;
  }
</style>
</head>
<body>
<div class="manga-page">
  <div class="title-bar">${escapeHtml(scenario.title)}</div>
  ${panelHtmlList.join("\n")}
</div>
</body>
</html>`;
}

// =====================
// STEP 5: PDF生成
// =====================

export async function generateMangaPdf(html: string): Promise<Buffer> {
  const browser = await puppeteer.launch({
    executablePath: "/usr/bin/chromium-browser",
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    headless: true,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });
    const pdfBuffer = await page.pdf({
      width: "840px",
      height: "1170px",
      printBackground: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });
    return Buffer.from(pdfBuffer);
  } finally {
    await browser.close();
  }
}

// =====================
// STEP 6: PNG ZIPアーカイブ生成
// =====================

export async function generatePngZip(panels: { imageUrl: string | null; panelIndex: number }[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const archive = archiver("zip", { zlib: { level: 6 } });

    archive.on("data", (chunk: Buffer) => chunks.push(chunk));
    archive.on("end", () => resolve(Buffer.concat(chunks)));
    archive.on("error", reject);

    (async () => {
      for (const panel of panels) {
        if (!panel.imageUrl) continue;
        try {
          const imgUrl: string = panel.imageUrl;
          const res = await fetch(imgUrl);
          const buf = Buffer.from(await res.arrayBuffer());
          archive.append(buf, { name: `panel-${panel.panelIndex + 1}.png` });
        } catch (e) {
          console.warn(`Failed to fetch panel image: ${panel.imageUrl}`, e);
        }
      }
      archive.finalize();
    })();
  });
}

// =====================
// メイン生成フロー
// =====================

export async function runMangaGeneration(
  projectId: number,
  text: string,
  onProgress: ProgressCallback,
  genre?: string
): Promise<void> {
  try {
    // STEP 1: シナリオ解析
    onProgress("analyzing", "原稿を解析中... キャラクターとコマ情報を抽出しています", 10);
    const scenario = await analyzeScenario(text);

    // validateScenario + repairScenario（品質検証・自動修復）
    const validation = validateScenario(scenario.panels, genre);
    if (validation.speakerNameIntrusion > 0) {
      console.log(`[Validation] 話者名侵入: ${validation.speakerNameIntrusion}コマ`);
    }
    if (validation.quoteMarkIntrusion > 0) {
      console.log(`[Validation] 引用符侵入: ${validation.quoteMarkIntrusion}コマ`);
    }
    if (validation.panelCountWarning) {
      console.log(`[Validation] ${validation.panelCountWarning}`);
    }
    if (validation.emptySpeechWithLongEffect.length > 0) {
      console.log(`[Validation] 空コマ+effect長文: コマ${validation.emptySpeechWithLongEffect.join(", ")}`);
    }
    scenario.panels = repairScenario(scenario.panels, validation);

    await updateMangaProject(projectId, {
      status: "generating",
      title: scenario.title,
      scenarioData: scenario as unknown as Record<string, unknown>,
      totalPanels: scenario.panels.length,
    });

    // STEP 2: コマ画像生成
    onProgress("generating", `${scenario.panels.length}コマの画像を生成中...`, 25);
    await generatePanelImages(projectId, scenario, onProgress);

    // STEP 3: コマ配置・合成
    onProgress("compositing", "コマを配置して漫画を組み立て中...", 72);
    await updateMangaProject(projectId, { status: "compositing" });

    const panels = await getMangaPanelsByProjectId(projectId);
    const html = buildMangaHtml(scenario, panels as { panelData: unknown; imageUrl: string | null }[], genre);

    // STEP 4: PDF生成
    onProgress("exporting", "PDFを生成中...", 80);
    await updateMangaProject(projectId, { status: "exporting" });

    const pdfBuffer = await generateMangaPdf(html);
    const pdfKey = `manga/${projectId}/manga-${nanoid(6)}.pdf`;
    const { url: pdfUrl } = await storagePut(pdfKey, pdfBuffer, "application/pdf");

    // STEP 5: PNG ZIP生成
    onProgress("exporting", "PNGをZIPにまとめ中...", 90);
    const zipBuffer = await generatePngZip(panels as { imageUrl: string | null; panelIndex: number }[]);
    const zipKey = `manga/${projectId}/panels-${nanoid(6)}.zip`;
    const { url: pngZipUrl } = await storagePut(zipKey, zipBuffer, "application/zip");

    // STEP 6: プレビュー画像（最初のコマ）
    const previewUrl = panels[0]?.imageUrl || null;

    await updateMangaProject(projectId, {
      status: "completed",
      pdfUrl,
      pngZipUrl,
      previewUrl: previewUrl ?? undefined,
    });

    onProgress("completed", "漫画の生成が完了しました！", 100);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[MangaGenerator] Error:", err);
    await updateMangaProject(projectId, { status: "failed", errorMessage: message });
    onProgress("failed", `エラーが発生しました: ${message}`, 0);
    throw err;
  }
}
