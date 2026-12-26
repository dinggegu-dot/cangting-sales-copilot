/**
 * 纯浏览器本地零上传文件解包器（支持 .docx / .xlsx / .csv / .tsv / .txt / .md / .json）
 * 使用 Web 标准 DecompressionStream('deflate-raw') 在本地内存中直接读取 OOXML (ZIP) 结构，
 * 零第三方重依赖、文件绝不离开用户本机浏览器内存。
 */

export interface ParsedLocalFileResult {
  fileName: string;
  fileTypeLabel: 'Word 转写/文档 (.docx)' | 'Excel 表格 (.xlsx)' | '文本/表格文件';
  extractedText: string;
  charCount: number;
  previewSnippet: string;
  matchedBuiltinCase?: 'sceneC' | 'sceneB' | 'sceneA' | null;
}

const MAX_FILE_BYTES = 12 * 1024 * 1024; // 12MB 安全上限

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前运行环境不支持原生 ZIP 解压流（DecompressionStream），请直接粘贴文本。');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const safeChunk = new Uint8Array(compressed.byteLength);
  safeChunk.set(compressed);
  // 捕获写入侧流异常，防止损坏或加密压缩块触发全局 UnhandledPromiseRejection
  writer
    .write(safeChunk)
    .then(() => writer.close())
    .catch(() => {});

  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let totalLen = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        totalLen += value.byteLength;
      }
    }
  } catch {
    throw new Error('压缩数据流解压失败，请确认文件未损坏且未添加打开密码。');
  }

  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged;
}

interface ZipEntryMeta {
  name: string;
  flags: number;
  compressionMethod: number;
  compressedSize: number;
  localHeaderOffset: number;
}

function listZipEntries(bytes: Uint8Array): Map<string, ZipEntryMeta> {
  if (bytes.byteLength < 22) {
    throw new Error('文件体积过小，不是有效的 .docx / .xlsx 文档。');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const minEocdSearch = Math.max(0, bytes.byteLength - 65557);
  let eocdPos = -1;

  for (let pos = bytes.byteLength - 22; pos >= minEocdSearch; pos -= 1) {
    if (view.getUint32(pos, true) === 0x06054b50) {
      eocdPos = pos;
      break;
    }
  }
  if (eocdPos < 0) {
    throw new Error('未能识别 ZIP/OOXML 文件结构，请确认不是加密文档或旧版二进制 .doc/.xls。');
  }

  const totalEntries = view.getUint16(eocdPos + 10, true);
  const cdOffset = view.getUint32(eocdPos + 16, true);
  if (totalEntries === 0xffff || cdOffset === 0xffffffff) {
    throw new Error('暂不支持超大 ZIP64 归档格式，请截取相关章节后重试。');
  }

  const decoder = new TextDecoder('utf-8');
  const entries = new Map<string, ZipEntryMeta>();

  let ptr = cdOffset;
  for (let i = 0; i < totalEntries && ptr + 46 <= bytes.byteLength; i += 1) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const flags = view.getUint16(ptr + 8, true);
    const compressionMethod = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const fileNameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    if (ptr + 46 + fileNameLen > bytes.byteLength) break;
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + fileNameLen));
    entries.set(name, {
      name,
      flags,
      compressionMethod,
      compressedSize,
      localHeaderOffset,
    });

    ptr += 46 + fileNameLen + extraLen + commentLen;
  }
  return entries;
}

async function readZipEntryText(
  bytes: Uint8Array,
  entries: Map<string, ZipEntryMeta>,
  entryName: string,
): Promise<string | null> {
  const meta = entries.get(entryName);
  if (!meta) return null;

  if ((meta.flags & 0x01) !== 0 || meta.compressionMethod === 99) {
    throw new Error('该文档受密码加密保护，为保护隐私请先解除文档密码后再拖入。');
  }
  if (meta.compressedSize === 0xffffffff || meta.localHeaderOffset === 0xffffffff) {
    throw new Error('暂不支持 ZIP64 超大条目解析。');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const lh = meta.localHeaderOffset;
  if (lh + 30 > bytes.byteLength || view.getUint32(lh, true) !== 0x04034b50) {
    throw new Error(`文件内部条目头部异常 (${entryName})`);
  }
  const localFlags = view.getUint16(lh + 6, true);
  if ((localFlags & 0x01) !== 0) {
    throw new Error('该文档受密码加密保护，请先解除密码后再试。');
  }

  const localNameLen = view.getUint16(lh + 26, true);
  const localExtraLen = view.getUint16(lh + 28, true);
  const dataStart = lh + 30 + localNameLen + localExtraLen;
  const dataEnd = dataStart + meta.compressedSize;
  if (dataEnd > bytes.byteLength) {
    throw new Error('文件数据区不完整或已截断，请检查原文件。');
  }
  const compressedSlice = bytes.subarray(dataStart, dataEnd);

  const decoder = new TextDecoder('utf-8');
  if (meta.compressionMethod === 0) {
    return decoder.decode(compressedSlice);
  }
  if (meta.compressionMethod === 8) {
    const raw = await inflateRawBytes(compressedSlice);
    return decoder.decode(raw);
  }
  throw new Error(`暂不支持该压缩算法 (method=${meta.compressionMethod})`);
}

/**
 * 提取 Word (.docx) XML 正文：严格区分自闭合空标签 <w:p .../> 与 <w:t/>，防止跨段落吞并
 */
export function extractDocxXmlText(documentXml: string): string {
  const paragraphs: string[] = [];
  const pMatches = documentXml.matchAll(/<w:p\b[^>/]*(?:\/>|>([\s\S]*?)<\/w:p>)/g);

  for (const pm of pMatches) {
    const pBody = pm[1];
    if (!pBody) continue;

    const normalizedBody = pBody
      .replace(/<w:tab\b[^>]*\/>/g, '\t')
      .replace(/<w:(?:br|cr)\b[^>]*\/>/g, '\n');

    const runs: string[] = [];
    for (const tm of normalizedBody.matchAll(/<w:t\b[^>/]*(?:\/>|>([\s\S]*?)<\/w:t>)/g)) {
      if (tm[1]) {
        runs.push(decodeXmlEntities(tm[1]));
      }
    }
    const line = runs.join('').trim();
    if (line) {
      paragraphs.push(line);
    }
  }
  return paragraphs.join('\n');
}

/**
 * 提取 Excel (.xlsx) XML 单元格：
 * 1. 剥离中文 Excel 常见的 <rPh> 拼音注音节点；
 * 2. 严格处理自闭合空样式单元格 <c r="C2" s="1"/>，绝不吞噬后续非空单元格造成 sharedStrings 下标错位。
 */
export function extractXlsxXmlText(
  sheetXml: string,
  sharedStringsXml: string | null,
): string {
  const sharedStrings: string[] = [];
  if (sharedStringsXml) {
    for (const si of sharedStringsXml.matchAll(/<si\b[^>/]*(?:\/>|>([\s\S]*?)<\/si>)/g)) {
      const siBody = (si[1] ?? '').replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
      const parts: string[] = [];
      for (const t of siBody.matchAll(/<t\b[^>/]*(?:\/>|>([\s\S]*?)<\/t>)/g)) {
        if (t[1]) {
          parts.push(decodeXmlEntities(t[1]));
        }
      }
      sharedStrings.push(parts.join(''));
    }
  }

  const rowsOut: string[] = [];
  for (const rm of sheetXml.matchAll(/<row\b[^>/]*(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rowBody = rm[1];
    if (!rowBody) continue;

    const rowCells: string[] = [];
    for (const cm of rowBody.matchAll(/<c\b([^>/]*)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1] ?? '';
      const cellBody = cm[2];
      // 自闭合空单元格 <c r="C2" s="1"/>
      if (cellBody === undefined) {
        rowCells.push('');
        continue;
      }

      const typeMatch = attrs.match(/\bt="([^"]+)"/);
      const cellType = typeMatch?.[1] ?? '';

      if (cellType === 's') {
        const idxStr = cellBody.match(/<v\b[^>/]*>([\s\S]*?)<\/v>/)?.[1]?.trim() ?? '';
        const idx = Number(idxStr);
        rowCells.push(
          Number.isFinite(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : '',
        );
      } else if (cellType === 'inlineStr') {
        const cleanInline = cellBody.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
        const inlineParts: string[] = [];
        for (const tm of cleanInline.matchAll(/<t\b[^>/]*(?:\/>|>([\s\S]*?)<\/t>)/g)) {
          if (tm[1]) {
            inlineParts.push(decodeXmlEntities(tm[1]));
          }
        }
        rowCells.push(inlineParts.join(''));
      } else {
        const val = cellBody.match(/<v\b[^>/]*>([\s\S]*?)<\/v>/)?.[1] ?? '';
        rowCells.push(decodeXmlEntities(val.trim()));
      }
    }

    // 去除行尾多余空白制表符后保留有效行
    while (rowCells.length > 0 && rowCells[rowCells.length - 1]?.trim() === '') {
      rowCells.pop();
    }
    if (rowCells.some((c) => c.trim().length > 0)) {
      rowsOut.push(rowCells.join('\t'));
    }
  }
  return rowsOut.join('\n');
}

function detectMatchedBuiltinCase(text: string): 'sceneC' | 'sceneB' | 'sceneA' | null {
  if ((/砚湖|拦污栅|拦屋山/.test(text) && /邱|吕|十六/.test(text)) || /CT-26114/.test(text)) {
    return 'sceneC';
  }
  if ((/望桐|王桐|北洄河/.test(text) && /袁|南渡|P07/.test(text)) || /CT-26110/.test(text)) {
    return 'sceneB';
  }
  if (
    (/湾屿|水听器|惯导/.test(text) && /四十八|48|唐沐|周岚|派森/.test(text)) ||
    /CT-26107/.test(text)
  ) {
    return 'sceneA';
  }
  return null;
}

export async function parseSalesFileBuffer(
  fileName: string,
  buffer: ArrayBuffer,
): Promise<ParsedLocalFileResult> {
  if (buffer.byteLength === 0) {
    throw new Error('所选文件内容为空，请拖入包含记录的文档或表格。');
  }
  if (buffer.byteLength > MAX_FILE_BYTES) {
    throw new Error('单文件超过 12MB 上限，请截取相关拜访记录或表格后拖入。');
  }

  const lower = fileName.toLowerCase();
  const bytes = new Uint8Array(buffer);

  if (lower.endsWith('.docx')) {
    const entries = listZipEntries(bytes);
    const docXml = await readZipEntryText(bytes, entries, 'word/document.xml');
    if (!docXml) {
      throw new Error('未在 .docx 中找到正文层 (word/document.xml)，请确认不是加密文档。');
    }
    const extractedText = extractDocxXmlText(docXml).trim();
    if (!extractedText) {
      throw new Error('该 Word 文档内未提取到有效文字内容。');
    }
    return {
      fileName,
      fileTypeLabel: 'Word 转写/文档 (.docx)',
      extractedText,
      charCount: extractedText.length,
      previewSnippet: extractedText.slice(0, 180).replace(/\s+/g, ' '),
      matchedBuiltinCase: detectMatchedBuiltinCase(extractedText),
    };
  }

  if (lower.endsWith('.xlsx')) {
    const entries = listZipEntries(bytes);
    const sharedXml = await readZipEntryText(bytes, entries, 'xl/sharedStrings.xml');

    // 按数值顺序遍历所有工作表（避免 sheet10 排在 sheet2 前，并兼容封面页为空的多表工作簿）
    const sheetNames = Array.from(entries.keys())
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const na = Number(a.match(/sheet(\d+)\.xml/i)?.[1] ?? 0);
        const nb = Number(b.match(/sheet(\d+)\.xml/i)?.[1] ?? 0);
        return na - nb;
      });

    if (sheetNames.length === 0) {
      throw new Error('未在 .xlsx 中找到工作表数据，请确认不是受密码保护的加密工作簿。');
    }

    const sheetOutputs: string[] = [];
    for (const sName of sheetNames) {
      const sheetXml = await readZipEntryText(bytes, entries, sName);
      if (!sheetXml) continue;
      const parsedSheet = extractXlsxXmlText(sheetXml, sharedXml).trim();
      if (parsedSheet) {
        sheetOutputs.push(parsedSheet);
      }
    }

    const extractedText = sheetOutputs.join('\n---\n').trim();
    if (!extractedText) {
      throw new Error('该 Excel 工作簿内未提取到非空单元格。');
    }
    return {
      fileName,
      fileTypeLabel: 'Excel 表格 (.xlsx)',
      extractedText: `【本地读取表格 ${fileName}】\n${extractedText}`,
      charCount: extractedText.length,
      previewSnippet: extractedText.slice(0, 180).replace(/\t/g, ' | '),
      matchedBuiltinCase: detectMatchedBuiltinCase(extractedText),
    };
  }

  if (/\.(?:txt|csv|tsv|md|json|log)$/i.test(lower)) {
    const extractedText = new TextDecoder('utf-8').decode(bytes).trim();
    if (!extractedText) {
      throw new Error('该文本文件内容为空。');
    }
    return {
      fileName,
      fileTypeLabel: '文本/表格文件',
      extractedText,
      charCount: extractedText.length,
      previewSnippet: extractedText.slice(0, 180).replace(/\s+/g, ' '),
      matchedBuiltinCase: detectMatchedBuiltinCase(extractedText),
    };
  }

  throw new Error(
    `暂不支持直接解析 ${fileName} 的二进制格式，请拖入 .docx、.xlsx、.csv 或 .txt 文件（旧版 .doc/.xls 另存为 .docx/.xlsx 即可）。`,
  );
}
