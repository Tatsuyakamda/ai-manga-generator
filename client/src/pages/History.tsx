import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { useLocation } from "wouter";
import { BookOpen, Download, ArrowLeft, Zap, Clock, CheckCircle2, XCircle, Loader2, AlertCircle, RefreshCw } from "lucide-react";
import { getLoginUrl } from "@/const";

const STATUS_LABELS: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  pending: { label: "準備中", color: "text-muted-foreground", icon: <Clock className="w-4 h-4" /> },
  analyzing: { label: "解析中", color: "text-blue-500", icon: <Loader2 className="w-4 h-4 animate-spin" /> },
  generating: { label: "生成中", color: "text-blue-500", icon: <Loader2 className="w-4 h-4 animate-spin" /> },
  compositing: { label: "配置中", color: "text-blue-500", icon: <Loader2 className="w-4 h-4 animate-spin" /> },
  exporting: { label: "書き出し中", color: "text-blue-500", icon: <Loader2 className="w-4 h-4 animate-spin" /> },
  completed: { label: "完成", color: "text-green-600", icon: <CheckCircle2 className="w-4 h-4" /> },
  failed: { label: "失敗", color: "text-destructive", icon: <XCircle className="w-4 h-4" /> },
};

export default function History() {
  const { isAuthenticated, loading } = useAuth();
  const [, navigate] = useLocation();

  const { data: projects, isLoading, refetch } = trpc.manga.listProjects.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: (query) => {
      // 処理中のプロジェクトがある場合は5秒ごとに更新
      const hasActive = query.state.data?.some(
        (p) => !["completed", "failed"].includes(p.status)
      );
      return hasActive ? 5000 : false;
    },
  });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2">ログインが必要です</h2>
          <p className="text-muted-foreground mb-6">履歴を見るにはログインしてください</p>
          <Button onClick={() => window.location.href = getLoginUrl()}>ログインする</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* ナビゲーション */}
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container flex items-center justify-between h-16">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => navigate("/")}>
              <ArrowLeft className="w-4 h-4 mr-1" />
              ホーム
            </Button>
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-primary" />
              <span className="font-black text-lg">AI漫画ジェネレーター</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => refetch()}>
              <RefreshCw className="w-4 h-4" />
            </Button>
            <Button size="sm" onClick={() => navigate("/generate")}>
              <Zap className="w-4 h-4 mr-1" />
              新しく作る
            </Button>
          </div>
        </div>
      </nav>

      <div className="container py-10 max-w-4xl">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-black mb-1">生成履歴</h1>
            <p className="text-muted-foreground">過去に生成した漫画の一覧です</p>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : !projects || projects.length === 0 ? (
          <div className="text-center py-20 bg-card border border-border rounded-2xl">
            <BookOpen className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-xl font-bold mb-2">まだ漫画がありません</h2>
            <p className="text-muted-foreground mb-6">原稿を入力して、最初の漫画を作ってみましょう</p>
            <Button onClick={() => navigate("/generate")}>
              <Zap className="w-4 h-4 mr-2" />
              漫画を作る
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {projects.map((project) => {
              const statusInfo = STATUS_LABELS[project.status] || STATUS_LABELS.pending;
              const isInProgress = !["completed", "failed"].includes(project.status);
              const createdAt = new Date(project.createdAt).toLocaleString("ja-JP");

              return (
                <div
                  key={project.id}
                  className="bg-card border border-border rounded-2xl p-5 flex gap-4 hover:shadow-md transition-shadow"
                >
                  {/* プレビュー画像 */}
                  <div className="w-20 h-20 flex-shrink-0 rounded-xl overflow-hidden border border-border bg-muted flex items-center justify-center">
                    {project.previewUrl ? (
                      <img src={project.previewUrl} alt={project.title} className="w-full h-full object-cover" />
                    ) : (
                      <BookOpen className="w-8 h-8 text-muted-foreground" />
                    )}
                  </div>

                  {/* 情報 */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <h3 className="font-bold text-base truncate">{project.title}</h3>
                      <div className={`flex items-center gap-1 text-xs font-medium flex-shrink-0 ${statusInfo.color}`}>
                        {statusInfo.icon}
                        {statusInfo.label}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground mb-2">{createdAt}</p>
                    {project.totalPanels ? (
                      <p className="text-xs text-muted-foreground">{project.totalPanels}コマ</p>
                    ) : null}
                    {project.genre && (
                      <span className="text-xs text-muted-foreground">{project.genre}</span>
                    )}
                    {project.errorMessage && (
                      <p className="text-xs text-destructive mt-1 truncate">{project.errorMessage}</p>
                    )}
                  </div>

                  {/* アクション */}
                  <div className="flex flex-col gap-2 flex-shrink-0 justify-center">
                    {isInProgress ? (
                      <Button size="sm" variant="outline" onClick={() => navigate(`/progress/${project.id}`)}>
                        <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                        進捗を見る
                      </Button>
                    ) : project.status === "completed" ? (
                      <>
                        {project.pdfUrl && (
                          <a href={project.pdfUrl} target="_blank" rel="noopener noreferrer" download>
                            <Button size="sm" className="w-full">
                              <Download className="w-3 h-3 mr-1" />
                              PDF
                            </Button>
                          </a>
                        )}
                        {project.pngZipUrl && (
                          <a href={project.pngZipUrl} target="_blank" rel="noopener noreferrer" download>
                            <Button size="sm" variant="outline" className="w-full">
                              <Download className="w-3 h-3 mr-1" />
                              PNG
                            </Button>
                          </a>
                        )}
                      </>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => navigate("/generate")}>
                        再試行
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
