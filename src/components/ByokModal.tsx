import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Code2,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_LLM_PRESETS,
  callOpenAiCompatibleChat,
  type LlmConfig,
} from '../ai/llmClient';
import { EXTRACTION_JSON_SCHEMA, EXTRACTION_SYSTEM_PROMPT } from '../ai/prompts';
import { SlidingTabButton, SpringMorphContent } from '../ui/MotionPrimitives';
import { SPRING_MODAL } from '../ui/motionTokens';

interface ByokModalProps {
  open: boolean;
  onClose: () => void;
  config: LlmConfig;
  onSaveConfig: (cfg: LlmConfig) => void;
}

export function ByokModal({ open, onClose, config, onSaveConfig }: ByokModalProps) {
  const [draftConfig, setDraftConfig] = useState<LlmConfig>(config);
  const [viewMode, setViewMode] = useState<'byok' | 'prompt'>('byok');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        prevFocusRef.current?.focus?.();
      }
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      prevFocusRef.current = document.activeElement as HTMLElement | null;
      setDraftConfig(config);
      setTestResult(null);
      window.requestAnimationFrame(() => closeBtnRef.current?.focus());
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, config]);

  const handleTestConnection = async () => {
    if (!draftConfig.apiKey.trim()) {
      setTestResult({ ok: false, msg: '请先在下方输入框粘贴您的 API Key 再测试连通性。' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const reply = await callOpenAiCompatibleChat({
        config: draftConfig,
        system: '你是一个连通性测试助手，请仅回复“连接就绪”四个字。',
        user: 'ping',
        timeoutMs: 12000,
      });
      setTestResult({
        ok: true,
        msg: `直连验证通过（模型响应：${reply.slice(0, 24)}），点击右下角「启用满血大模型」即可生效。`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : '连接测试未通过，请检查 Key 或跨域支持。',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="byok-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-4 backdrop-blur-[1.5px]"
        >
          <motion.div
            key="byok-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={SPRING_MODAL}
            role="dialog"
            aria-modal="true"
            aria-labelledby="byok-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5">
              <div>
                <h2 id="byok-modal-title" className="text-sm font-semibold text-zinc-950">
                  接入自备 DeepSeek / OpenAI 兼容密钥（开启满血实时大模型）
                </h2>
                <p className="mt-0.5 text-[11.5px] text-zinc-500">
                  不填 Key 也可零延迟完整体验三案分诊与本地动态红线；填入 Key 后可解锁任意口语新乱麻的真实大模型拆解与润色
                </p>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="关闭弹窗"
                className="tactile-btn rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-1.5 border-b border-zinc-100 bg-zinc-100/70 px-5 py-2">
              <SlidingTabButton
                active={viewMode === 'byok'}
                onClick={() => setViewMode('byok')}
                layoutGroupId="byok-tab-pill"
                variant="white"
              >
                <KeyRound className="h-3.5 w-3.5" />
                安全接入 API Key（纯内存直连）
              </SlidingTabButton>
              <SlidingTabButton
                active={viewMode === 'prompt'}
                onClick={() => setViewMode('prompt')}
                layoutGroupId="byok-tab-pill"
                variant="white"
              >
                <Code2 className="h-3.5 w-3.5" />
                查看多源对齐 Prompt & JSON Schema
              </SlidingTabButton>
            </div>

            <div className="scroll-pane flex-1 overflow-y-auto p-5 text-xs">
              <AnimatePresence mode="wait" initial={false}>
                {viewMode === 'byok' ? (
                  <motion.div
                    key="byok-form"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.15 }}
                    className="space-y-4"
                  >
                    {/* 四重可验证安全保障（专门面向面试官消除密钥安全顾虑） */}
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/65 p-3.5 text-emerald-950">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                        <span>四重零泄露安全保障（欢迎按 F12 开发者工具随时查验）</span>
                      </div>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed text-emerald-900/95">
                        <li>
                          <strong>纯内存阅后即焚：</strong>密钥仅暂存于当前标签页 React 内存变量，
                          <strong>绝不写入</strong> <code>localStorage</code>、
                          <code>sessionStorage</code> 或 <code>Cookie</code>，刷新或关闭网页瞬间清零。
                        </li>
                        <li>
                          <strong>零第三方中转服务器：</strong>本作品为 GitHub Pages 纯静态网页，无任何私有后台；浏览器仅通过 HTTPS 直连您下方指定的模型官方域名（如{' '}
                          <code>api.deepseek.com</code>），可在 <code>F12 → Network</code> 实时核验。
                        </li>
                        <li>
                          <strong>商业落地产品边界说明：</strong>此「自带 Key」仅用于公开评审 Demo 零风险体验满血推理；在面向沧汀科技等大陆实体企业正式交付时，由企业对公统一托管/私有化部署 DeepSeek，
                          <strong>一线销售开箱即用、完全无需感知或配置 API Key</strong>。
                        </li>
                      </ul>
                    </div>

                    <div>
                      <span className="block font-semibold text-zinc-900">
                        1. 一键选择国内直连 / 兼容模型预设：
                      </span>
                      <div className="mt-1.5 inline-flex flex-wrap gap-1 rounded-xl bg-zinc-100 p-1">
                        {DEFAULT_LLM_PRESETS.map((p) => {
                          const active =
                            draftConfig.baseUrl === p.baseUrl && draftConfig.model === p.model;
                          return (
                            <SlidingTabButton
                              key={p.label}
                              active={active}
                              onClick={() => {
                                setDraftConfig((prev) => ({
                                  ...prev,
                                  baseUrl: p.baseUrl,
                                  model: p.model,
                                }));
                                setTestResult(null);
                              }}
                              layoutGroupId="byok-llm-preset-pill"
                              variant="dark"
                            >
                              {p.label}
                            </SlidingTabButton>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block">
                        <span className="font-medium text-zinc-700">
                          Base URL (OpenAI 兼容接口地址)
                        </span>
                        <input
                          type="url"
                          value={draftConfig.baseUrl}
                          onChange={(e) =>
                            setDraftConfig({ ...draftConfig, baseUrl: e.target.value })
                          }
                          className="mt-1 w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 font-mono text-xs outline-none transition-all focus:border-zinc-900 focus:shadow-[0_0_0_3px_rgba(24,24,27,0.06)]"
                        />
                      </label>
                      <label className="block">
                        <span className="font-medium text-zinc-700">Model 名称</span>
                        <input
                          type="text"
                          value={draftConfig.model}
                          onChange={(e) =>
                            setDraftConfig({ ...draftConfig, model: e.target.value })
                          }
                          className="mt-1 w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 font-mono text-xs outline-none transition-all focus:border-zinc-900 focus:shadow-[0_0_0_3px_rgba(24,24,27,0.06)]"
                        />
                      </label>
                    </div>

                    <label className="block">
                      <span className="font-medium text-zinc-700">
                        您的 API Key（推荐使用 DeepSeek <code>sk-...</code>，单次实测消耗不足 0.002 元）
                      </span>
                      <input
                        type="password"
                        autoComplete="off"
                        spellCheck={false}
                        value={draftConfig.apiKey}
                        onChange={(e) => {
                          setDraftConfig({ ...draftConfig, apiKey: e.target.value });
                          setTestResult(null);
                        }}
                        placeholder="sk-..."
                        className="mt-1 w-full rounded-lg border border-zinc-300 px-2.5 py-2 font-mono text-xs outline-none transition-all focus:border-zinc-900 focus:shadow-[0_0_0_3px_rgba(24,24,27,0.06)]"
                      />
                    </label>

                    {testResult && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`flex items-start gap-2 rounded-xl border p-3 text-[11.5px] ${
                          testResult.ok
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                            : 'border-rose-200 bg-rose-50 text-rose-950'
                        }`}
                      >
                        {testResult.ok && (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        )}
                        <span>{testResult.msg}</span>
                      </motion.div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
                      <button
                        type="button"
                        disabled={testing}
                        onClick={() => void handleTestConnection()}
                        className="tactile-btn inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-1.5 font-medium text-zinc-800 hover:border-zinc-400 hover:bg-zinc-50 disabled:opacity-50"
                      >
                        <SpringMorphContent stateKey={testing ? 'testing' : 'idle'}>
                          {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          {testing ? '直连测试中…' : '测试直连连通性'}
                        </SpringMorphContent>
                      </button>

                      <div className="flex items-center gap-2">
                        {(config.apiKey || draftConfig.apiKey) && (
                          <button
                            type="button"
                            onClick={() => {
                              const cleared = { ...draftConfig, apiKey: '' };
                              setDraftConfig(cleared);
                              onSaveConfig(cleared);
                              setTestResult(null);
                              onClose();
                            }}
                            className="tactile-btn inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 font-medium text-rose-800 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            立即销毁内存密钥
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const normalized: LlmConfig = {
                              baseUrl:
                                draftConfig.baseUrl.trim() || 'https://api.deepseek.com/v1',
                              model: draftConfig.model.trim() || 'deepseek-chat',
                              apiKey: draftConfig.apiKey.trim(),
                            };
                            onSaveConfig(normalized);
                            onClose();
                          }}
                          className="tactile-btn rounded-xl bg-zinc-950 px-4 py-1.5 font-semibold text-white shadow-sm hover:bg-zinc-800"
                        >
                          启用满血大模型
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="byok-prompt"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.15 }}
                    className="space-y-3"
                  >
                    <div>
                      <span className="font-semibold text-zinc-800">
                        1. 四源交叉对齐抽取 System Prompt：
                      </span>
                      <pre className="mt-1.5 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl bg-zinc-900 p-3 font-mono text-[11px] leading-relaxed text-zinc-100">
                        {EXTRACTION_SYSTEM_PROMPT}
                      </pre>
                    </div>
                    <div>
                      <span className="font-semibold text-zinc-800">
                        2. 结构化输出 JSON Schema 约束：
                      </span>
                      <pre className="mt-1.5 max-h-44 overflow-y-auto whitespace-pre-wrap rounded-xl bg-zinc-900 p-3 font-mono text-[11px] leading-relaxed text-emerald-200">
                        {EXTRACTION_JSON_SCHEMA}
                      </pre>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
