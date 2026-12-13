export interface MarkdownChunk {
  /** Stable identity for React; changes only when the chunk's source does. */
  key: string;
  text: string;
  /** 1-based line on which the chunk starts in the complete document. */
  startLine: number;
}

interface RawBlock {
  startLine: number;
  /** Inclusive. */
  endLine: number;
  text: string;
}

const FENCE_LINE = /^\s*(`{3,}|~{3,})/;
const FENCE_CLOSE = /^\s*(`+|~+)\s*$/;
const LIST_MARKER = /^\s{0,3}(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)/;
const INDENTED_CONTINUATION = /^\s+\S/;
// `[^\S\n]` rather than `\s` so a whole-document scan cannot walk across
// newlines (and backtrack) when looking for a line that starts a block.
const HTML_BLOCK = /^[^\S\n]*<\/?[A-Za-z!?]/m;
const REFERENCE_DEFINITION = /^[^\S\n]{0,3}\[[^\]\n]+\]:/m;
const FOOTNOTE_REFERENCE = /\[\^[^\]\n]+\]/;

/**
 * Rendering each top-level block through its own Markdown pipeline keeps
 * typing cheap, but a processor per heading or paragraph costs more than it
 * saves on a large document. Adjacent blocks are merged into groups of roughly
 * this size: small enough that re-rendering one on every keystroke stays in the
 * low milliseconds, large enough that a full paste does not create hundreds of
 * parsers at once.
 */
const TARGET_CHUNK_CHARS = 2400;
const TARGET_CHUNK_LINES = 120;

const isBlank = (line: string) => line.trim().length === 0;

/**
 * Splits Markdown into top-level block groups that can be rendered
 * independently and memoised by the preview.
 *
 * The splitter is deliberately conservative. It only cuts on blank lines that
 * clearly separate top-level blocks: never inside a fenced code block, and
 * never before an indented continuation or another list marker (which may be
 * part of a loose list). Keeping a few extra blocks in one chunk costs nothing
 * but memoisation granularity; cutting one block in the wrong place would
 * change how the Markdown is parsed, so ambiguous documents fall back to a
 * single chunk.
 *
 * Constructs whose meaning spans the whole document — link reference
 * definitions, footnotes and block HTML — also use the single-chunk fallback,
 * because rendering their blocks in isolation would lose that shared context.
 */
export function splitMarkdown(content: string): MarkdownChunk[] {
  if (content.length === 0) return [];
  if (
    HTML_BLOCK.test(content) ||
    REFERENCE_DEFINITION.test(content) ||
    FOOTNOTE_REFERENCE.test(content)
  ) {
    return [createChunk(content, 1, new Map())];
  }

  const lines = content.split("\n");
  const blocks: RawBlock[] = [];

  let cursor = nextNonBlank(lines, 0);
  if (cursor === -1) return [];
  let blockStart = cursor;
  let fence: { char: string; length: number } | null = null;

  const finishBlock = (endExclusive: number) => {
    let start = blockStart;
    while (start < endExclusive && isBlank(lines[start] ?? "")) start += 1;
    let end = endExclusive;
    while (end > start && isBlank(lines[end - 1] ?? "")) end -= 1;
    if (end <= start) return;

    const text = lines.slice(start, end).join("\n");
    if (text.length === 0) return;
    blocks.push({ startLine: start + 1, endLine: end, text });
  };

  while (cursor < lines.length) {
    const line = lines[cursor] ?? "";

    if (fence) {
      const close = FENCE_CLOSE.exec(line);
      if (
        close &&
        close[1] &&
        close[1][0] === fence.char &&
        close[1].length >= fence.length
      ) {
        fence = null;
      }
      cursor += 1;
      continue;
    }

    const open = FENCE_LINE.exec(line);
    if (open && open[1]) {
      fence = { char: open[1][0] ?? "`", length: open[1].length };
      cursor += 1;
      continue;
    }

    if (!isBlank(line)) {
      cursor += 1;
      continue;
    }

    const next = nextNonBlank(lines, cursor + 1);
    if (next === -1) break;

    const nextLine = lines[next] ?? "";

    // List items can be separated by blank lines inside one list, and indented
    // lines can continue a list item or an indented code block. Both stay in
    // the current block.
    if (LIST_MARKER.test(nextLine) || INDENTED_CONTINUATION.test(nextLine)) {
      cursor = next;
      continue;
    }

    finishBlock(cursor);
    blockStart = next;
    cursor = next;
  }

  finishBlock(lines.length);
  return groupBlocks(blocks, lines);
}

/**
 * Merges adjacent safe blocks into larger chunks. The merge slices the
 * original line array rather than joining block texts, so the blank lines
 * between blocks are preserved exactly and react-markdown's line positions
 * still describe the correct document offsets.
 */
function groupBlocks(blocks: RawBlock[], lines: string[]): MarkdownChunk[] {
  const first = blocks[0];
  if (!first) return [];

  const chunks: MarkdownChunk[] = [];
  const occurrences = new Map<string, number>();
  let startLine = first.startLine;
  let endLine = first.endLine;
  let characters = first.text.length;

  const flush = () => {
    const text = lines.slice(startLine - 1, endLine).join("\n");
    if (text.length === 0) return;
    chunks.push(createChunk(text, startLine, occurrences));
  };

  for (let index = 1; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (!block) continue;

    const nextCharacters = characters + block.text.length + 2;
    const nextLines = block.endLine - startLine + 1;

    if (nextCharacters > TARGET_CHUNK_CHARS || nextLines > TARGET_CHUNK_LINES) {
      flush();
      startLine = block.startLine;
      endLine = block.endLine;
      characters = block.text.length;
    } else {
      endLine = block.endLine;
      characters = nextCharacters;
    }
  }

  flush();
  return chunks;
}

function createChunk(
  text: string,
  startLine: number,
  occurrences: Map<string, number>,
): MarkdownChunk {
  const hash = hashText(text);
  const occurrence = occurrences.get(hash) ?? 0;
  occurrences.set(hash, occurrence + 1);
  return { key: `${hash}:${occurrence}`, text, startLine };
}

function nextNonBlank(lines: string[], from: number): number {
  for (let index = from; index < lines.length; index += 1) {
    if (!isBlank(lines[index] ?? "")) return index;
  }
  return -1;
}

/** FNV-1a. Only used for React keys, so collisions are harmless. */
function hashText(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}
