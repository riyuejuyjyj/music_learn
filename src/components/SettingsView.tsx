import { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  PlugZap,
  ShieldCheck,
  Smartphone,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {
  pianoSynth,
  REFERENCE_TIMBRE_LABELS,
  type ReferenceTimbre,
} from '@/audio/pianoSynth';
import { testLlmConnection, type ConnectionCheckResult } from '@/services/qwenCoach';
import { getDefaultSettings, type AppSettings } from '@/services/storage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  onResetAllData: () => void;
  onRestartOnboarding: () => void;
}

export function SettingsView({
  settings,
  onSaveSettings,
  onResetAllData,
  onRestartOnboarding,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionCheckResult | null>(null);

  const handleSave = () => {
    const cleaned: AppSettings = {
      ...draft,
      apiBaseUrl: draft.apiBaseUrl.trim() || getDefaultSettings().apiBaseUrl,
      model: draft.model.trim() || getDefaultSettings().model,
      apiKey: draft.apiKey.trim(),
    };
    setDraft(cleaned);
    onSaveSettings(cleaned);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2200);
  };

  const handleTest = async () => {
    handleSave();
    setTesting(true);
    setTestResult(null);
    const res = await testLlmConnection({
      ...draft,
      apiBaseUrl: draft.apiBaseUrl.trim(),
      model: draft.model.trim(),
      apiKey: draft.apiKey.trim(),
    });
    setTestResult(res);
    setTesting(false);
  };

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      {/* AI Coach Connection Card */}
      <Card className="border-indigo-500/30">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-indigo-400" />
              Qwen4 AI 私人声乐教练配置
            </CardTitle>
            <Badge variant={draft.apiKey.trim() ? 'default' : 'secondary'}>
              {draft.apiKey.trim() ? '已配置密钥' : '未配置密钥'}
            </Badge>
          </div>
          <CardDescription>
            API Key 仅保存在当前浏览器本地 <code>localStorage</code>，绝不会上传或打包进前端代码。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">OpenAI 兼容 API 地址</label>
            <Input
              value={draft.apiBaseUrl}
              onChange={(e) => setDraft({ ...draft, apiBaseUrl: e.target.value })}
              placeholder="https://your-llm-endpoint/v1"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">模型名称</label>
            <Input
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              placeholder="Qwen4-35B-A3B"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">API Key</label>
            <div className="relative">
              <Input
                type={showKey ? 'text' : 'password'}
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder="请输入您的私有 API Key（仅存本机浏览器）"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button onClick={handleSave}>
              <ShieldCheck className="h-4 w-4" />
              {savedToast ? '已保存到本机 ✓' : '保存配置'}
            </Button>
            <Button variant="ai" disabled={testing} onClick={handleTest}>
              <PlugZap className="h-4 w-4" />
              {testing ? '正在测试连接...' : '测试连接'}
            </Button>
          </div>

          {testResult && (
            <div
              className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
                testResult.ok
                  ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                  : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
              ) : (
                <WifiOff className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Audio Preferences */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">音频与练歌偏好</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-100">外放防啸叫模式（回声消除）</div>
              <div className="text-xs text-slate-400">
                戴耳机练歌建议关闭（音高检测最精准）；手机外放钢琴音跟唱时可开启。
              </div>
            </div>
            <Switch
              checked={draft.echoCancellation}
              ariaLabel="外放防啸叫模式"
              onCheckedChange={(v) => {
                const next = { ...draft, echoCancellation: v };
                setDraft(next);
                onSaveSettings(next);
              }}
            />
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-slate-800/80 pt-4">
            <div>
              <div className="text-sm font-medium text-slate-100">默认示范音色</div>
              <div className="text-xs text-slate-400">
                初学者推荐人声「呜 u」最容易找准音高，进阶后可切回柔和钢琴。
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['voice_u', 'voice_a', 'piano'] as ReferenceTimbre[]).map((t) => (
                <Button
                  key={t}
                  size="sm"
                  variant={draft.referenceTimbre === t ? 'default' : 'outline'}
                  onClick={() => {
                    const next = { ...draft, referenceTimbre: t };
                    setDraft(next);
                    pianoSynth.setTimbre(t);
                    pianoSynth.playNote(60, 0.85, 0.28, t);
                    onSaveSettings(next);
                  }}
                >
                  {REFERENCE_TIMBRE_LABELS[t]}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-slate-800/80 pt-4">
            <div>
              <div className="text-sm font-medium text-slate-100">L4 乐句默认开启节拍器</div>
              <div className="text-xs text-slate-400">
                起唱前播放 4 拍预备拍并伴随轻柔木鱼节拍提示。
              </div>
            </div>
            <Switch
              checked={draft.metronomeEnabled}
              ariaLabel="默认开启节拍器"
              onCheckedChange={(v) => {
                const next = { ...draft, metronomeEnabled: v };
                setDraft(next);
                onSaveSettings(next);
              }}
            />
          </div>
        </CardContent>
      </Card>

      {/* PWA Install Guide */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Smartphone className="h-4 w-4 text-cyan-400" />
            添加到手机主屏幕（PWA 离线使用）
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-slate-300 leading-relaxed">
          <p>
            • <strong>iOS Safari</strong>：点击底部「分享」按钮 → 选择「添加到主屏幕」即可像原生 App 一样全屏练歌。
          </p>
          <p>
            • <strong>Android Chrome / Edge</strong>：点击右上角菜单 → 选择「安装应用」或「添加到主屏幕」。
          </p>
          <p className="text-slate-400">
            本应用所有音高检测、钢琴示范音、节拍器与离线助教均在浏览器本地零延迟运行，不开 VPN 也能随时练习。
          </p>
        </CardContent>
      </Card>

      {/* Account / Reset */}
      <Card className="border-slate-800/80">
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="sm" onClick={onRestartOnboarding}>
            重新进行 3 分钟 AI 入学体检
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              if (window.confirm('确定清空本地练习记录、音域档案与聊天历史吗？（保留 API 设置）')) {
                onResetAllData();
              }
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> 清空练习数据
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
