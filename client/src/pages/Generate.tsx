import { useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { useLocation } from "wouter";
import { BookOpen, Zap, ArrowLeft, History, AlertCircle } from "lucide-react";
import { getLoginUrl } from "@/const";
import { toast } from "sonner";

const SAMPLE_TEXT = `主人公の田中健太（25歳）は冴えないサラリーマン。
毎日同じ仕事を繰り返し、夢も希望もない日々を送っていた。

ある日、会社の帰り道で不思議な老人に声をかけられる。
「君には特別な才能がある。それに気づいていないだけだ」

老人は一冊の古い本を健太に手渡した。
「この本を読めば、君の人生が変わる」

半信半疑で本を受け取った健太。
その夜、本を開くと、そこには驚くべき秘密が書かれていた。

「これは…俺のことが書いてある！？」

健太の非日常な冒険が、今始まろうとしていた。`;

export default function Generate() {
  const { isAuthenticated, loading } = useAuth();
  const [, navigate] = useLocation();
  const [text, setText] = useState("");
  const [genre, setGenre] = useState<string>("");

  const generateMutation = trpc.manga.generate.useMutation({
    onSuccess: (data) => {
      navigate(`/progress/${data.projectId}`);
    },
    onError: (err) => {
      toast.error(`生成に失敗しました: ${err.message}`);
    },
  });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2">ログインが必要です</h2>
          <p className="text-muted-foreground mb-6">漫画を生成するにはログインしてください</p>
          <Button onClick={() => window.location.href = getLoginUrl()}>ログインする</Button>
        </div>
      </div>
    );
  }

  const handleGenerate = () => {
    if (text.trim().length < 10) {
      toast.error("原稿テキストを10文字以上入力してください");
      return;
    }
    generateMutation.mutate({ text: text.trim(), genre: genre || undefined });
  };

  const charCount = text.length;
  const isOverLimit = charCount > 50000;

  return (
    <div className="min-h-screen bg-background">
      {/* ナビゲーション */}
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container flex items-center justify-between h-16">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => navigate("/")}>
              <ArrowLeft className="w-4 h-4 mr-1" />
              戻る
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

      <div className="container py-12 max-w-3xl">
        <div className="mb-8">
          <h1 className="text-3xl font-black mb-2">原稿を入力する</h1>
          <p className="text-muted-foreground">
            ストーリーテキスト・シナリオ・小説など、漫画にしたい原稿を貼り付けてください。
            AIが自動でキャラクター・コマ割り・セリフを解析し、漫画を生成します。
          </p>
        </div>

        {/* テキストエリア */}
        <div className="bg-card border border-border rounded-2xl p-6 mb-6 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <label className="font-semibold text-sm">原稿テキスト</label>
            <span className={`text-xs ${isOverLimit ? "text-destructive font-bold" : "text-muted-foreground"}`}>
              {charCount.toLocaleString()} / 50,000文字
            </span>
          </div>
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="ここに原稿テキストを貼り付けてください..."
            className="min-h-[320px] text-sm leading-relaxed resize-y font-mono"
            disabled={generateMutation.isPending}
          />
          {isOverLimit && (
            <p className="text-destructive text-xs mt-2 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              文字数が上限を超えています。50,000文字以内にしてください。
            </p>
          )}
        </div>

        {/* ジャンル選択 */}
        <div className="bg-card border border-border rounded-2xl p-6 mb-6 shadow-sm">
          <label className="font-semibold text-sm block mb-3">ジャンル（任意）</label>
          <select
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            disabled={generateMutation.isPending}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="">ジャンルを選択（任意）</option>
            <option value="education">education</option>
            <option value="advertisement">advertisement</option>
            <option value="horror">horror</option>
            <option value="comedy">comedy</option>
            <option value="story">story</option>
            <option value="fantasy">fantasy</option>
          </select>
        </div>

        {/* サンプルテキストボタン */}
        <div className="flex items-center gap-3 mb-6">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setText(SAMPLE_TEXT)}
            disabled={generateMutation.isPending}
          >
            サンプルテキストを使う
          </Button>
          {text && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setText("")}
              disabled={generateMutation.isPending}
            >
              クリア
            </Button>
          )}
        </div>

        {/* 注意事項 */}
        <div className="bg-muted/50 rounded-xl p-4 mb-8 text-sm text-muted-foreground space-y-1">
          <p className="font-medium text-foreground mb-2">生成について</p>
          <p>原稿の内容に応じて4〜12コマの漫画が生成されます。</p>
          <p>画像生成には数分かかる場合があります。生成中はページを閉じないでください。</p>
          <p>生成された漫画は履歴ページから再ダウンロードできます。</p>
        </div>

        {/* 生成ボタン */}
        <Button
          size="lg"
          className="w-full text-lg py-6 font-bold"
          onClick={handleGenerate}
          disabled={generateMutation.isPending || isOverLimit || text.trim().length < 10}
        >
          {generateMutation.isPending ? (
            <>
              <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary-foreground mr-2" />
              生成を開始中...
            </>
          ) : (
            <>
              <Zap className="w-5 h-5 mr-2" />
              漫画を生成する（1クリック）
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
