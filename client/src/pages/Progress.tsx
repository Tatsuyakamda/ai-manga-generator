import { useEffect, useState, useRef } from "react";
import { useParams, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { BookOpen, Download, ArrowLeft, CheckCircle2, XCircle, Loader2, History } from "lucide-react";

interface ProgressEvent {
  step: string;
  message: string;
  progress: number;
  project?: {
    id: number;
    title: string;
    status: string;
    pdfUrl?: string;
    pngZipUrl?: string;
    previewUrl?: string;
    totalPanels?: number;
    errorMessage?: string;
  };
  panels?: { id: number; panelIndex: number; imageUrl?: string; status: string }[];
}

const STEP_LABELS: Record<string, string> = {
  pending: "準備中",
  analyzing: "シナリオ解析",
  generating: "画像生成",
  compositing: "コマ配置",
  exporting: "エクスポート",
  completed: "完成",
  failed: "エラー",
};

const STEP_ORDER = ["pending", "analyzing", "generating", "compositing", "exporting", "completed"];

export default function Progress() {
  const params = useParams<{ projectId: string }>();
  const projectId = parseInt(params.projectId || "0", 10);
  const [, navigate] = useLocation();

  const [progressData, setProgressData] = useState<ProgressEvent | null>(null);
  const [logs, setLogs] = useState<{ time: string; message: string }[]>([]);
  const logsEndRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!projectId) return;

    const es = new EventSource(`/api/manga/progress/${projectId}`);
    eventSourceRef.current = es;

    es.onmessage = (e) => {
      try {
        const data: ProgressEvent = JSON.parse(e.data);
        setProgressData(data);
        setLogs((prev) => [
          ...prev,
          { time: new Date().toLocaleTimeString("ja-JP"), message: data.message },
        ]);
        if (data.step === "completed" || data.step === "failed") {
          es.close();
        }
      } catch (err) {
        console.error("SSE parse error:", err);
      }
    };

    es.onerror = () => {
      es.close();
    };

    return () => {
      es.close();
    };
  }, [projectId]);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const project = progressData?.project;
  const panels = progressData?.panels || [];
  const currentStep = project?.status || "pending";
  const progress = progressData?.progress || 0;
  const isCompleted = currentStep === "completed";
  const isFailed = currentStep === "failed";
  const isDone = isCompleted || isFailed;

  const currentStepIndex = STEP_ORDER.indexOf(currentStep);

  return (
    <div className="min-h-screen bg-background">
      {/* ナビゲーション */}
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container flex items-center justify-between h-16">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => navigate("/generate")}>
              <ArrowLeft className="w-4 h-4 mr-1" />
              新しく作る
            </Button>
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-primary" />
              <span className="font-black text-lg">AI漫画ジェネレーター</span>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => navigate("/history")}>
            <History className="w-4 h-4 mr-1" />
            履歴
          </Button>
        </div>
      </nav>

      <div className="container py-10 max-w-4xl">
        {/* タイトル */}
        <div className="mb-8">
          <h1 className="text-3xl font-black mb-1">
            {project?.title || "漫画を生成中..."}
          </h1>
          <p className="text-muted-foreground text-sm">プロジェクト ID: {projectId}</p>
        </div>

        {/* ステップインジケーター */}
        <div className="bg-card border border-border rounded-2xl p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            {STEP_ORDER.filter(s => s !== "pending").map((step, i) => {
              const stepIndex = STEP_ORDER.indexOf(step);
              const isActive = currentStepIndex === stepIndex;
              const isDoneStep = currentStepIndex > stepIndex || isCompleted;
              const isFailedStep = isFailed && isActive;

              return (
                <div key={step} className="flex items-center flex-1">
                  <div className="flex flex-col items-center">
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center border-2 transition-all ${
                      isFailedStep
                        ? "bg-destructive border-destructive text-destructive-foreground"
                        : isDoneStep
                        ? "bg-primary border-primary text-primary-foreground"
                        : isActive
                        ? "bg-primary/20 border-primary text-primary animate-pulse"
                        : "bg-muted border-border text-muted-foreground"
                    }`}>
                      {isFailedStep ? (
                        <XCircle className="w-4 h-4" />
                      ) : isDoneStep ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : isActive ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <span className="text-xs font-bold">{i + 1}</span>
                      )}
                    </div>
                    <span className={`text-xs mt-1 font-medium ${isActive ? "text-primary" : isDoneStep ? "text-foreground" : "text-muted-foreground"}`}>
                      {STEP_LABELS[step]}
                    </span>
                  </div>
                  {i < STEP_ORDER.filter(s => s !== "pending").length - 1 && (
                    <div className={`flex-1 h-0.5 mx-2 mb-4 transition-all ${
                      isDoneStep ? "bg-primary" : "bg-border"
                    }`} />
                  )}
                </div>
              );
            })}
          </div>

          {/* プログレスバー */}
          <div className="w-full bg-muted rounded-full h-3 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${isFailed ? "bg-destructive" : "bg-primary"}`}
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="flex justify-between mt-1">
            <span className="text-xs text-muted-foreground">
              {progressData?.message || "処理を開始しています..."}
            </span>
            <span className="text-xs font-bold text-primary">{progress}%</span>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* 生成ログ */}
          <div className="bg-card border border-border rounded-2xl p-5">
            <h2 className="font-bold mb-3 text-sm">生成ログ</h2>
            <div className="bg-muted/50 rounded-lg p-3 h-48 overflow-y-auto font-mono text-xs space-y-1">
              {logs.length === 0 ? (
                <p className="text-muted-foreground">生成を開始しています...</p>
              ) : (
                logs.map((log, i) => (
                  <div key={i} className="flex gap-2">
                    <span className="text-muted-foreground flex-shrink-0">[{log.time}]</span>
                    <span>{log.message}</span>
                  </div>
                ))
              )}
              <div ref={logsEndRef} />
            </div>
          </div>

          {/* コマプレビュー */}
          <div className="bg-card border border-border rounded-2xl p-5">
            <h2 className="font-bold mb-3 text-sm">
              コマプレビュー
              {project?.totalPanels ? ` (${panels.filter(p => p.status === "completed").length}/${project.totalPanels}コマ)` : ""}
            </h2>
            <div className="grid grid-cols-3 gap-2 h-48 overflow-y-auto">
              {panels.length === 0 ? (
                <div className="col-span-3 flex items-center justify-center text-muted-foreground text-xs">
                  画像生成が始まると表示されます
                </div>
              ) : (
                panels.map((panel) => (
                  <div key={panel.id} className="aspect-square bg-muted rounded-lg overflow-hidden border border-border relative">
                    {panel.imageUrl ? (
                      <img src={panel.imageUrl} alt={`コマ${panel.panelIndex + 1}`} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        {panel.status === "generating" ? (
                          <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                        ) : panel.status === "failed" ? (
                          <XCircle className="w-4 h-4 text-destructive" />
                        ) : (
                          <span className="text-xs text-muted-foreground">{panel.panelIndex + 1}</span>
                        )}
                      </div>
                    )}
                    <div className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-[10px] text-center py-0.5">
                      {panel.panelIndex + 1}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* 完成時のダウンロードセクション */}
        {isCompleted && project && (
          <div className="mt-6 bg-primary/5 border-2 border-primary rounded-2xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <CheckCircle2 className="w-7 h-7 text-primary" />
              <div>
                <h2 className="text-xl font-black">漫画が完成しました！</h2>
                <p className="text-sm text-muted-foreground">{project.title}</p>
              </div>
            </div>

            {/* プレビュー画像 */}
            {project.previewUrl && (
              <div className="mb-4 rounded-xl overflow-hidden border border-border max-w-xs">
                <img src={project.previewUrl} alt="プレビュー" className="w-full" />
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              {project.pdfUrl && (
                <a href={project.pdfUrl} target="_blank" rel="noopener noreferrer" download>
                  <Button size="lg" className="font-bold">
                    <Download className="w-5 h-5 mr-2" />
                    PDFをダウンロード
                  </Button>
                </a>
              )}
              {project.pngZipUrl && (
                <a href={project.pngZipUrl} target="_blank" rel="noopener noreferrer" download>
                  <Button size="lg" variant="outline" className="font-bold">
                    <Download className="w-5 h-5 mr-2" />
                    PNG（ZIP）をダウンロード
                  </Button>
                </a>
              )}
              <Button variant="ghost" size="lg" onClick={() => navigate("/generate")}>
                新しい漫画を作る
              </Button>
            </div>
          </div>
        )}

        {/* エラー時 */}
        {isFailed && (
          <div className="mt-6 bg-destructive/5 border-2 border-destructive rounded-2xl p-6">
            <div className="flex items-center gap-3 mb-3">
              <XCircle className="w-7 h-7 text-destructive" />
              <h2 className="text-xl font-black text-destructive">生成に失敗しました</h2>
            </div>
            {project?.errorMessage && (
              <p className="text-sm text-muted-foreground mb-4 font-mono bg-muted p-3 rounded-lg">
                {project.errorMessage}
              </p>
            )}
            <Button onClick={() => navigate("/generate")}>
              もう一度試す
            </Button>
          </div>
        )}

        {/* 生成中のアニメーション */}
        {!isDone && (
          <div className="mt-6 text-center text-sm text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
            <p>生成中です。このページを開いたままにしてください。</p>
            <p className="text-xs mt-1">画像生成には数分かかる場合があります</p>
          </div>
        )}
      </div>
    </div>
  );
}
