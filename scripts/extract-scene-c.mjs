#!/usr/bin/env node
/**
 * 离线预处理抽取脚本（用于从场景 C 四份原始材料生成结构化复盘 JSON）
 * 用法：
 *   OPENAI_API_KEY=sk-xxx OPENAI_BASE_URL=https://api.deepseek.com/v1 OPENAI_MODEL=deepseek-chat node scripts/extract-scene-c.mjs
 *
 * 说明：线上演示默认预载经本管线抽取并人工复核后的高精度结构化数据（src/data/sceneC.ts），
 * 以保障评审首次打开 0 秒响应、无公网密钥暴露与接口超时风险。
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiKey = process.env.OPENAI_API_KEY;
const baseUrl = (process.env.OPENAI_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
const model = process.env.OPENAI_MODEL || 'deepseek-chat';

if (!apiKey) {
  console.error('缺少环境变量 OPENAI_API_KEY。示例：');
  console.error('OPENAI_API_KEY=sk-xxx node scripts/extract-scene-c.mjs');
  process.exit(1);
}

const sceneSourcePath = path.resolve(__dirname, '../src/data/sceneC.ts');
const rawSourceText = await fs.readFile(sceneSourcePath, 'utf8');

const systemPrompt = `你是沧汀水下科技 ToB 销售战后复盘抽取引擎。请从输入的四份原始材料（原项目卡、自动录音转写、手机随记、会后微信）中交叉核验说话人身份、同音错字、CRM 预期偏差、硬件越界风险与分对象禁忌红线，输出严格合法的 JSON。绝不编造未在材料中出现的报价金额或水深数值。`;

console.log(`正在调用 ${baseUrl} (${model}) 执行场景 C 四源交叉抽取...`);

const res = await fetch(`${baseUrl}/chat/completions`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  },
  body: JSON.stringify({
    model,
    temperature: 0.1,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `请对以下场景 C 原始材料数据执行多源对齐抽取并输出 JSON：\n\n${rawSourceText}` },
    ],
  }),
});

if (!res.ok) {
  console.error('调用失败:', res.status, await res.text());
  process.exit(1);
}

const payload = await res.json();
const outPath = path.resolve(__dirname, './scene-c.extracted.sample.json');
await fs.writeFile(outPath, payload.choices?.[0]?.message?.content ?? '{}', 'utf8');
console.log(`抽取完成，结果已写入 ${outPath}`);
