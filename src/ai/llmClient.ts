export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export const DEFAULT_LLM_PRESETS: Array<{ label: string; baseUrl: string; model: string }> = [
  {
    label: 'DeepSeek (OpenAI 兼容)',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    label: '通义千问 DashScope',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
  },
  {
    label: 'OpenAI 官方',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
];

export async function callOpenAiCompatibleChat(params: {
  config: LlmConfig;
  system: string;
  user: string;
  timeoutMs?: number;
  externalSignal?: AbortSignal;
}): Promise<string> {
  const { config, system, user, timeoutMs = 25000, externalSignal } = params;
  const cleanBase = config.baseUrl.trim().replace(/\/+$/, '');
  const apiKey = config.apiKey.trim();

  if (!apiKey) {
    throw new Error('请先填入有效的 API Key（仅保存在当前页面内存，不会上传第三方服务器）。');
  }

  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort);
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${cleanBase}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: config.model.trim() || 'deepseek-chat',
        temperature: 0.3,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`接口返回异常 (${response.status})：${errText.slice(0, 140) || '请检查地址、模型名或跨域支持'}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new Error('模型返回内容为空，已自动保留原合规草稿。');
    }
    return content;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('请求超时（25s），已保留本地合规草稿，未丢失当前编辑内容。');
    }
    throw err instanceof Error ? err : new Error('网络请求失败，请检查 Base URL 是否支持浏览器直连 (CORS)。');
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}
