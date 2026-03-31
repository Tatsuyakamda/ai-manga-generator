import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { getLoginUrl } from "@/const";
import { useLocation } from "wouter";
import { BookOpen, Zap, Download, History, ChevronRight, Sparkles } from "lucide-react";

export default function Home() {
  const { user, isAuthenticated } = useAuth();
  const [, navigate] = useLocation();

  const handleStart = () => {
    if (isAuthenticated) {
      navigate("/generate");
    } else {
      window.location.href = getLoginUrl();
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* ナビゲーション */}
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container flex items-center justify-between h-16">
          <div className="flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-primary" />
            <span className="font-black text-xl tracking-tight">AI漫画ジェネレーター</span>
          </div>
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <>
                <Button variant="ghost" size="sm" onClick={() => navigate("/history")}>
                  <History className="w-4 h-4 mr-1" />
                  履歴
                </Button>
                <Button size="sm" onClick={() => navigate("/generate")}>
                  <Zap className="w-4 h-4 mr-1" />
                  漫画を作る
                </Button>
              </>
            ) : (
              <Button size="sm" onClick={() => window.location.href = getLoginUrl()}>
                ログイン
              </Button>
            )}
          </div>
        </div>
      </nav>

      {/* ヒーローセクション */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-accent/10 pointer-events-none" />
        <div
          className="absolute inset-0 opacity-30 pointer-events-none"
          style={{
            backgroundImage: "radial-gradient(circle, hsl(var(--primary) / 0.12) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
        <div className="container relative py-24 text-center">
          <div className="inline-flex items-center gap-2 bg-primary/10 text-primary rounded-full px-4 py-1.5 text-sm font-medium mb-6">
            <Sparkles className="w-4 h-4" />
            Nano Banana（Gemini 2.5 Flash）搭載
          </div>
          <h1 className="text-5xl md:text-7xl font-black tracking-tight mb-6 leading-tight">
            原稿を貼るだけで
            <br />
            <span className="text-primary">漫画が完成</span>
          </h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
            ストーリーテキストを貼り付けるだけで、AIがシナリオを解析し、
            キャラクター画像を生成し、コマ割りまで自動で仕上げます。
            完成した漫画はPDF・PNGでダウンロード可能です。
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button size="lg" className="text-lg px-8 py-6 font-bold shadow-lg" onClick={handleStart}>
              <Zap className="w-5 h-5 mr-2" />
              今すぐ漫画を作る
              <ChevronRight className="w-5 h-5 ml-1" />
            </Button>
            {isAuthenticated && (
              <Button size="lg" variant="outline" className="text-lg px-8 py-6" onClick={() => navigate("/history")}>
                <History className="w-5 h-5 mr-2" />
                過去の作品を見る
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* 使い方ステップ */}
      <section className="py-20 bg-muted/30">
        <div className="container">
          <h2 className="text-3xl font-black text-center mb-4">たった3ステップで完成</h2>
          <p className="text-muted-foreground text-center mb-12">面倒な作業はすべてAIにおまかせ</p>
          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                step: "01",
                icon: <BookOpen className="w-8 h-8" />,
                title: "原稿を貼り付ける",
                desc: "ストーリーテキスト・シナリオ・小説など、どんな形式でもOK。日本語で書いた原稿をそのまま貼り付けるだけです。",
              },
              {
                step: "02",
                icon: <Sparkles className="w-8 h-8" />,
                title: "AIが自動生成",
                desc: "LLMが原稿を解析してコマ割り情報を抽出。Nano Banana（Gemini）がキャラクター画像を自動生成し、吹き出しとセリフを配置します。",
              },
              {
                step: "03",
                icon: <Download className="w-8 h-8" />,
                title: "ダウンロード",
                desc: "完成した漫画をPDF形式またはPNG（ZIP）形式でダウンロード。Kindle出版やSNS投稿にすぐ使えます。",
              },
            ].map((item) => (
              <div key={item.step} className="bg-card border border-border rounded-2xl p-8 relative overflow-hidden group hover:shadow-lg transition-shadow">
                <div className="absolute top-4 right-4 text-6xl font-black text-muted/30 select-none">{item.step}</div>
                <div className="text-primary mb-4">{item.icon}</div>
                <h3 className="text-xl font-bold mb-3">{item.title}</h3>
                <p className="text-muted-foreground leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 機能一覧 */}
      <section className="py-20">
        <div className="container">
          <h2 className="text-3xl font-black text-center mb-12">主な機能</h2>
          <div className="grid md:grid-cols-2 gap-6 max-w-3xl mx-auto">
            {[
              "LLMによるシナリオ自動解析（キャラクター・コマ・セリフ抽出）",
              "Nano Banana（Gemini 2.5 Flash Image）によるコマ画像生成",
              "コマ割り自動配置と吹き出し・セリフの自動追加",
              "PDF形式での完成漫画エクスポート",
              "PNG一括ダウンロード（ZIPアーカイブ）",
              "リアルタイム生成進捗表示",
              "過去の生成履歴の保存と再ダウンロード",
            ].map((feature, i) => (
              <div key={i} className="flex items-start gap-3 p-4 rounded-xl bg-muted/40">
                <div className="w-6 h-6 rounded-full bg-primary/15 text-primary flex items-center justify-center flex-shrink-0 mt-0.5">
                  <ChevronRight className="w-4 h-4" />
                </div>
                <span className="text-sm leading-relaxed">{feature}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-primary text-primary-foreground">
        <div className="container text-center">
          <h2 className="text-4xl font-black mb-4">今すぐ試してみる</h2>
          <p className="text-primary-foreground/80 mb-8 text-lg">原稿さえあれば、1クリックで漫画が完成します</p>
          <Button
            size="lg"
            variant="secondary"
            className="text-lg px-10 py-6 font-bold"
            onClick={handleStart}
          >
            <Zap className="w-5 h-5 mr-2" />
            漫画を生成する
          </Button>
        </div>
      </section>

      {/* フッター */}
      <footer className="border-t border-border py-8">
        <div className="container text-center text-sm text-muted-foreground">
          <p>AI漫画ジェネレーター — Powered by Nano Banana (Gemini 2.5 Flash)</p>
        </div>
      </footer>
    </div>
  );
}
