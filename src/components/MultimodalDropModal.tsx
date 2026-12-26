import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  FileUp,
  Loader2,
  Mic,
  MicOff,
  Radio,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { FREEFORM_TEST_PRESETS } from '../engine/freeformTriageEngine';
import {
  parseSalesFileBuffer,
  type ParsedLocalFileResult,
} from '../engine/localFileParser';
import { BREAKING_SIGNAL_PRESETS } from '../engine/liveMutationEngine';
import type { ProjectCaseId } from '../types/copilot';
import { SlidingTabButton, SpringMorphContent } from '../ui/MotionPrimitives';
import { SPRING_MODAL } from '../ui/motionTokens';

// Web Speech API 最小类型声明
interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstanceLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface MultimodalDropModalProps {
  open: boolean;
  onClose: () => void;
  hasApiKey: boolean;
  modelName: string;
  isProcessing: boolean;
  initialDroppedFile?: File | null;
  onClearInitialFile?: () => void;
  onSubmitText: (rawText: string) => Promise<void>;
  onJumpToBuiltinCase: (caseId: ProjectCaseId) => void;
}

const CASE_NAME_MAP: Record<ProjectCaseId, string> = {
  sceneC: '砚湖水库大坝（CT-26114）',
  sceneB: '北洄河跨河桥梁（CT-26110）',
  sceneA: '湾屿理工实验室（CT-26107）',
};

export function MultimodalDropModal({
  open,
  onClose,
  hasApiKey,
  modelName,
  isProcessing,
  initialDroppedFile,
  onClearInitialFile,
  onSubmitText,
  onJumpToBuiltinCase,
}: MultimodalDropModalProps) {
  const [text, setText] = useState('');
  const [interimSpeech, setInterimSpeech] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speechHint, setSpeechHint] = useState<string | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [parsedFile, setParsedFile] = useState<ParsedLocalFileResult | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [presetTab, setPresetTab] = useState<'freeform' | 'breaking'>('freeform');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const wasOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimSpeech('');
  };

  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) {
      stopListening();
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        prevFocusRef.current?.focus?.();
      }
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      prevFocusRef.current = document.activeElement as HTMLElement | null;
      setSpeechHint(null);
      setFileError(null);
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
  }, [open]);

  useEffect(() => {
    return () => stopListening();
  }, []);

  useEffect(() => {
    if (open && initialDroppedFile) {
      void handleFileSelected(initialDroppedFile);
      onClearInitialFile?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialDroppedFile]);

  const handleToggleSpeech = () => {
    if (isListening) {
      stopListening();
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechHint(
        '当前浏览器未提供原生语音转写接口（推荐 Chrome / Edge / Safari），可直接拖入文件或粘贴文字。',
      );
      return;
    }

    setSpeechHint(null);
    try {
      const rec = new Ctor();
      rec.lang = 'zh-CN';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const res = event.results[i];
          const tr = res?.[0]?.transcript ?? '';
          if (res?.isFinal) {
            finalChunk += tr;
          } else {
            interimChunk += tr;
          }
        }
        if (finalChunk) {
          setText((prev) => `${prev}${prev && !prev.endsWith('\n') ? '，' : ''}${finalChunk}`);
        }
        setInterimSpeech(interimChunk);
      };

      rec.onerror = (ev) => {
        setIsListening(false);
        setInterimSpeech('');
        setSpeechHint(
          ev.error === 'not-allowed'
            ? '麦克风权限未开启，您可在浏览器地址栏允许麦克风，或直接拖入文档/输入文字。'
            : '语音识别已结束，您可以直接核对或补充下方文字。',
        );
      };

      rec.onend = () => {
        setIsListening(false);
        setInterimSpeech('');
      };

      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setSpeechHint('无法启动麦克风语音转写，请直接拖入文件或输入文字。');
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setFileError(null);
    setParsedFile(null);
    try {
      const buf = await file.arrayBuffer();
      const result = await parseSalesFileBuffer(file.name, buf);
      setParsedFile(result);
      setText(result.extractedText.slice(0, 4500));
    } catch (err) {
      setFileError(err instanceof Error ? err.message : '本地文件读取失败');
    }
  };

  const handleConfirmSubmit = async (overrideText?: string) => {
    const payload = (overrideText ?? text).trim();
    if (!payload || isProcessing) return;
    stopListening();
    await onSubmitText(payload);
    setText('');
    setParsedFile(null);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="drop-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          onDragOver={(e) => {
            e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            void handleFileSelected(e.dataTransfer.files?.[0]);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-4 backdrop-blur-[1.5px]"
        >
          <motion.div
            key="drop-modal-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={SPRING_MODAL}
            role="dialog"
            aria-modal="true"
            aria-labelledby="multimodal-drop-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl"
          >
            {/* 头部 */}
            <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5">
              <div>
                <h2 id="multimodal-drop-title" className="text-sm font-semibold text-zinc-950">
                  随手丢给小汐 · 支持语音口述、拖入真 Word/Excel 或粘贴微信
                </h2>
                <p className="mt-0.5 text-[11.5px] text-zinc-500">
                  无需分类或选项目，自动识别阻塞顺位、更新排班周历并编译动态防爆红线
                </p>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="关闭投递窗"
                className="tactile-btn rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="scroll-pane flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              {/* 双原生零门槛模态：左语音口述 + 右本地真文件解包（.docx / .xlsx / .csv / .txt） */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                {/* 1. 真语音口述 */}
                <button
                  type="button"
                  onClick={handleToggleSpeech}
                  className={`tactile-btn flex flex-col items-start justify-between rounded-xl border p-3.5 text-left ${
                    isListening
                      ? 'border-rose-500 bg-rose-50/75 text-rose-950 ring-2 ring-rose-200'
                      : 'border-zinc-200 bg-zinc-50/70 text-zinc-800 hover:border-zinc-400 hover:bg-white hover:shadow-sm'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <SpringMorphContent stateKey={isListening ? 'rec' : 'idle'}>
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        {isListening ? (
                          <>
                            <MicOff className="h-4 w-4 text-rose-600" />
                            <span>正在聆听口述（点此结束）</span>
                          </>
                        ) : (
                          <>
                            <Mic className="h-4 w-4 text-zinc-700" />
                            <span>车内直接开口说语音</span>
                          </>
                        )}
                      </span>
                    </SpringMorphContent>
                    {isListening && (
                      <span className="h-2.5 w-2.5 animate-ping rounded-full bg-rose-500" />
                    )}
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
                    {isListening
                      ? interimSpeech || '请直接说出客户要求、截止时间或“千万别提XX”…'
                      : '调用浏览器原生语音转写，说完自动填入下方并提取红线'}
                  </p>
                </button>

                {/* 2. 真文件拖拽与本地内存解包 */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDragging(true);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                      setIsDragging(false);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDragging(false);
                    void handleFileSelected(e.dataTransfer.files?.[0]);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`flex cursor-pointer flex-col items-start justify-between rounded-xl border border-dashed p-3.5 text-left ${
                    isDragging
                      ? 'border-zinc-950 bg-zinc-100 shadow-inner'
                      : 'border-zinc-300 bg-zinc-50/70 hover:border-zinc-500 hover:bg-white hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold text-zinc-900">
                    <FileUp className="h-4 w-4 text-zinc-700" />
                    <span>拖入或点选 .docx / .xlsx / .txt</span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
                    可拖入题目自带的转写 <code>.docx</code> 或任意本地表格，纯浏览器内存解包零外传
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".docx,.xlsx,.csv,.tsv,.txt,.md,.json"
                    className="hidden"
                    onChange={(e) => {
                      void handleFileSelected(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              {speechHint && (
                <p className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11.5px] text-amber-950">
                  {speechHint}
                </p>
              )}

              {fileError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-900">
                  {fileError}
                </p>
              )}

              {parsedFile && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/65 p-3 text-emerald-950"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        本地解包成功：{parsedFile.fileName}（{parsedFile.fileTypeLabel} · 共{' '}
                        {parsedFile.charCount} 字）
                      </span>
                    </span>
                    {parsedFile.matchedBuiltinCase && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetCase = parsedFile.matchedBuiltinCase!;
                          setText('');
                          setParsedFile(null);
                          onJumpToBuiltinCase(targetCase);
                          onClose();
                        }}
                        className="tactile-btn rounded-lg bg-zinc-950 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm hover:bg-zinc-800"
                      >
                        识别为 {CASE_NAME_MAP[parsedFile.matchedBuiltinCase]} → 直达精校卡
                      </button>
                    )}
                  </div>
                  <p className="line-clamp-2 font-mono text-[11px] text-emerald-900/85">
                    摘录：{parsedFile.previewSnippet}
                  </p>
                </motion.div>
              )}

              {/* 自由编辑 / 粘贴文本区 */}
              <div className="space-y-1.5">
                <label htmlFor="multimodal-textarea" className="block font-semibold text-zinc-800">
                  现场碎片内容（语音/文件提取结果会汇入此处，也可直接编写任意新客户随记）：
                </label>
                <textarea
                  id="multimodal-textarea"
                  rows={4}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="例如：刚见完某船厂王总，预算从60万改25万，明天下午前发清单，千万别提去年电池过热的事，价格先别写，今天下班前得先问下研发防腐蚀加多少钱…"
                  className="w-full rounded-xl border border-zinc-300 bg-white p-3 text-xs leading-relaxed text-zinc-900 outline-none transition-[border-color,box-shadow] focus:border-zinc-950 focus:shadow-[0_0_0_3px_rgba(24,24,27,0.06)]"
                />
              </div>

              {/* 零打字一键体验预设样本 */}
              <div className="space-y-2 border-t border-zinc-100 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-zinc-500">
                    手边没文件？点选下方样本一键测试：
                  </span>
                  <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-[11px]">
                    <SlidingTabButton
                      active={presetTab === 'freeform'}
                      onClick={() => setPresetTab('freeform')}
                      layoutGroupId="drop-preset-pill"
                      variant="white"
                      className="!px-2 !py-0.5 !text-[11px]"
                    >
                      <Sparkles className="mr-0.5 inline h-2.5 w-2.5 text-amber-500" />
                      全新客户随记
                    </SlidingTabButton>
                    <SlidingTabButton
                      active={presetTab === 'breaking'}
                      onClick={() => setPresetTab('breaking')}
                      layoutGroupId="drop-preset-pill"
                      variant="white"
                      className="!px-2 !py-0.5 !text-[11px]"
                    >
                      <Radio className="mr-0.5 inline h-2.5 w-2.5 text-emerald-600" />
                      三案突发新微信
                    </SlidingTabButton>
                  </div>
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  {presetTab === 'freeform' ? (
                    <motion.div
                      key="grid-freeform"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.14 }}
                      className="grid gap-1.5 sm:grid-cols-2"
                    >
                      {FREEFORM_TEST_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          disabled={isProcessing}
                          onClick={() => void handleConfirmSubmit(p.rawText)}
                          className="tactile-btn group/preset flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-2.5 text-left hover:border-zinc-400 hover:bg-white hover:shadow-sm"
                        >
                          <div>
                            <span className="block text-[10px] font-semibold text-emerald-700">
                              ✨ {p.badge}
                            </span>
                            <span className="mt-0.5 block text-[11.5px] font-medium text-zinc-900">
                              {p.label}
                            </span>
                          </div>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-300 transition-transform duration-150 group-hover/preset:translate-x-0.5 group-hover/preset:text-zinc-700" />
                        </button>
                      ))}
                    </motion.div>
                  ) : (
                    <motion.div
                      key="grid-breaking"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.14 }}
                      className="grid gap-1.5 sm:grid-cols-3"
                    >
                      {BREAKING_SIGNAL_PRESETS.map((sig) => (
                        <button
                          key={sig.id}
                          type="button"
                          disabled={isProcessing}
                          onClick={() => void handleConfirmSubmit(sig.rawMessage)}
                          className="tactile-btn group/sig flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50/70 p-2.5 text-left hover:border-zinc-400 hover:bg-white hover:shadow-sm"
                        >
                          <span className="block text-[10px] font-semibold text-zinc-500">
                            📲 {sig.badge}
                          </span>
                          <span className="mt-1 flex items-center justify-between gap-1 text-[11.5px] font-medium text-zinc-900">
                            <span>{sig.title}</span>
                            <ArrowRight className="h-3 w-3 shrink-0 text-zinc-300 transition-transform duration-150 group-hover/sig:translate-x-0.5 group-hover/sig:text-zinc-700" />
                          </span>
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* 底部提交栏 */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 bg-zinc-50/80 px-5 py-3 text-xs">
              <span className="text-[11px] text-zinc-500">
                {hasApiKey
                  ? `🟢 当前由自备 ${modelName} 满血实时驱动`
                  : '当前为本地零延迟编译引擎（可在右下角评审控制台填 Key 开启满血大模型）'}
              </span>

              <button
                type="button"
                disabled={!text.trim() || isProcessing}
                onClick={() => void handleConfirmSubmit()}
                className="tactile-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-zinc-950 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400 disabled:shadow-none"
              >
                <SpringMorphContent stateKey={isProcessing ? 'processing' : 'idle'}>
                  {isProcessing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      正在分诊排雷…
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      交给小汐分诊并编译红线
                    </>
                  )}
                </SpringMorphContent>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
