import { useEffect, useRef, useState } from 'react';
import { Code2, KeyRound, X } from 'lucide-react';
import { DEFAULT_LLM_PRESETS, type LlmConfig } from '../ai/llmClient';
import { EXTRACTION_JSON_SCHEMA, EXTRACTION_SYSTEM_PROMPT } from '../ai/prompts';

interface ByokModalProps {
  open: boolean;
  onClose: () => void;
  config: LlmConfig;
  onSaveConfig: (cfg: LlmConfig) => void;
}

export function ByokModal({ open, onClose, config, onSaveConfig }: ByokModalProps) {
  const [draftConfig, setDraftConfig] = useState<LlmConfig>(config);
  const [viewMode, setViewMode] = useState<'byok' | 'prompt'>('byok');
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraftConfig(config);
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [open, config, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="byok-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 id="byok-modal-title" className="text-sm font-semibold text-slate-900">
              AI 抽取管线透视 & 可选实时大模型引擎（BYOK）
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              默认预载高精度抽取结果实现 0 秒体验；也可在此查看真实 Prompt 或填入自带 Key 体验实时草稿改写
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-2">
          <button
            type="button"
            onClick={() => setViewMode('byok')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
              viewMode === 'byok'
                ? 'bg-white text-sky-700 shadow-sm ring-1 ring-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            配置实时改写 API Key（可选）
          </button>
          <button
            type="button"
            onClick={() => setViewMode('prompt')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
              viewMode === 'prompt'
                ? 'bg-white text-sky-700 shadow-sm ring-1 ring-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            查看多源对齐 System Prompt & Schema
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {viewMode === 'byok' ? (
            <div className="space-y-3.5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-600">
                安全性说明：API Key <strong>仅保存在你当前浏览器标签页内存中</strong>，刷新即销毁，绝不写入后端或外传至除所选模型接口外的任何地址。即使不填 Key，主工作台全部溯源、拍板与实时红线检测均可完整操作。
              </div>

              <div>
                <span className="block font-semibold text-slate-800">快速选择兼容接口预设：</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {DEFAULT_LLM_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          baseUrl: p.baseUrl,
                          model: p.model,
                        }))
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-sky-300 hover:bg-sky-50"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="font-medium text-slate-700">Base URL (OpenAI 兼容)</span>
                  <input
                    type="url"
                    value={draftConfig.baseUrl}
                    onChange={(e) => setDraftConfig({ ...draftConfig, baseUrl: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-sky-500"
                  />
                </label>
                <label className="block">
                  <span className="font-medium text-slate-700">Model 名称</span>
                  <input
                    type="text"
                    value={draftConfig.model}
                    onChange={(e) => setDraftConfig({ ...draftConfig, model: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-sky-500"
                  />
                </label>
              </div>

              <label className="block">
                <span className="font-medium text-slate-700">API Key</span>
                <input
                  type="password"
                  value={draftConfig.apiKey}
                  onChange={(e) => setDraftConfig({ ...draftConfig, apiKey: e.target.value })}
                  placeholder="sk-..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-sky-500"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                {config.apiKey && (
                  <button
                    type="button"
                    onClick={() => {
                      const cleared = { ...draftConfig, apiKey: '' };
                      setDraftConfig(cleared);
                      onSaveConfig(cleared);
                      onClose();
                    }}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50"
                  >
                    清除已填 Key
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onSaveConfig(draftConfig);
                    onClose();
                  }}
                  className="rounded-lg bg-sky-600 px-4 py-1.5 font-semibold text-white hover:bg-sky-700"
                >
                  保存至当前会话
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <span className="font-semibold text-slate-800">1. 四源交叉对齐抽取 System Prompt：</span>
                <pre className="mt-1.5 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
                  {EXTRACTION_SYSTEM_PROMPT}
                </pre>
              </div>
              <div>
                <span className="font-semibold text-slate-800">2. 结构化输出 JSON Schema 约束：</span>
                <pre className="mt-1.5 max-h-44 overflow-y-auto whitespace-pre-wrap rounded-xl bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-sky-200">
                  {EXTRACTION_JSON_SCHEMA}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
