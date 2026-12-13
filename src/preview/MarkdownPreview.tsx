import { createElement, memo, useLayoutEffect, useMemo, useRef } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { openUrl } from "@tauri-apps/plugin-opener";
import { MarkdownImage } from "./MarkdownImage";
import { splitMarkdown } from "./markdownChunks";
import { openDocumentFromPath } from "@/fs/documents";
import { isExternalUrl, isMarkdownPath, joinPath, dirname } from "@/lib/utils";
import { isTauri } from "@/lib/tauri";
import { toast } from "@/state/toast";

const HEADING_LEVELS = [1, 2, 3, 4, 5, 6] as const;

interface HastNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  position?: { start: { line: number }; end: { line: number } };
  children?: HastNode[];
}

/** Block level elements whose source range the scroll synchroniser needs. */
const ANCHORED_ELEMENTS = new Set([
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "blockquote",
  "ul",
  "ol",
  "li",
  "pre",
  "table",
  "tr",
  "hr",
]);

/**
 * Exposes the Markdown source line range of every rendered block on the
 * element itself. Scroll synchronisation maps the two panes through those
 * ranges, so paragraphs that wrap differently from their source, code blocks,
 * tables and images all stay aligned instead of relying on a shared scroll
 * percentage.
 *
 * Positions from react-markdown are relative to the chunk it was given, not to
 * the complete document. The relative values are kept so the preview can
 * translate them to absolute document lines after rendering; doing that in the
 * DOM means a block whose text did not change never has to be re-parsed just
 * because lines above it shifted.
 */
function annotateSourceRanges(node: HastNode, chunkKey: string) {
  if (
    node.type === "element" &&
    node.tagName &&
    ANCHORED_ELEMENTS.has(node.tagName) &&
    node.position
  ) {
    node.properties = {
      ...node.properties,
      "data-src-start": String(node.position.start.line),
      "data-src-end": String(node.position.end.line),
      "data-src-rel-start": String(node.position.start.line),
      "data-src-rel-end": String(node.position.end.line),
      "data-chunk-key": chunkKey,
    };
  }
  for (const child of node.children ?? []) {
    annotateSourceRanges(child, chunkKey);
  }
}

function rehypeSourceAnchors(options: { chunkKey: string }) {
  return (tree: unknown) => {
    annotateSourceRanges(tree as HastNode, options.chunkKey);
  };
}

function flattenText(node: React.ReactNode): string {
  if (node === null || node === undefined || node === false) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join("");
  if (typeof node === "object" && "props" in (node as { props?: unknown })) {
    return flattenText(
      (node as { props: { children?: React.ReactNode } }).props.children,
    );
  }
  return "";
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-");
}

function createComponents(documentPath: string | null): Components {
  const headings = Object.fromEntries(
    HEADING_LEVELS.map((level) => {
      const Tag = `h${level}` as const;
      return [
        Tag,
        // `node` is stripped: it is react-markdown's own extra prop, not a DOM
        // attribute. Everything else (the source range added by the rehype
        // plugin) has to be forwarded so anchors survive this custom renderer.
        ({
          node: _node,
          children,
          ...props
        }: { children?: React.ReactNode } & Record<string, unknown>) =>
          createElement(
            Tag,
            {
              ...(props as React.HTMLAttributes<HTMLHeadingElement>),
              id: slugify(flattenText(children)),
            },
            children,
          ),
      ];
    }),
  ) as Components;

  return {
    ...headings,
    a: ({ href, children }) => {
      const handleClick = (event: React.MouseEvent) => {
        event.preventDefault();
        if (!href) return;

        if (href.startsWith("#")) {
          document
            .getElementById(decodeURIComponent(href.slice(1)))
            ?.scrollIntoView();
          return;
        }

        if (isExternalUrl(href)) {
          if (!isTauri()) {
            window.open(href, "_blank", "noopener,noreferrer");
            return;
          }
          try {
            void Promise.resolve(openUrl(href)).catch(() =>
              toast("Could not open that link.", "error"),
            );
          } catch {
            toast("Could not open that link.", "error");
          }
          return;
        }

        if (documentPath && isMarkdownPath(href)) {
          const target = href.startsWith("/")
            ? href
            : joinPath(dirname(documentPath), decodeURI(href));
          void openDocumentFromPath(target);
          return;
        }

        toast("Relative links can't be opened from the preview.", "default");
      };

      return (
        <a
          href={href}
          onClick={handleClick}
          title={href}
        >
          {children}
        </a>
      );
    },
    img: ({ src, alt, title }) => (
      <MarkdownImage
        src={src}
        alt={alt}
        title={title}
        documentPath={documentPath}
      />
    ),
  };
}

interface MarkdownPreviewProps {
  content: string;
  documentPath: string | null;
}

const remarkPlugins = [remarkGfm];
type RehypePlugins = NonNullable<
  Parameters<typeof ReactMarkdown>[0]["rehypePlugins"]
>;

interface MarkdownChunkProps {
  chunkKey: string;
  text: string;
  components: Components;
}

/**
 * One independently memoised top-level group of Markdown blocks.
 *
 * Because this component is keyed by the chunk's source text, editing a
 * paragraph only re-runs the Markdown pipeline for that group. Everything
 * above and below it keeps its existing React tree and DOM untouched.
 */
const MarkdownChunk = memo(function MarkdownChunk({
  chunkKey,
  text,
  components,
}: MarkdownChunkProps) {
  const rehypePlugins = useMemo<RehypePlugins>(
    () => [
      [rehypeHighlight, { detect: false, ignoreMissing: true }],
      [rehypeSourceAnchors, { chunkKey }],
    ],
    [chunkKey],
  );

  return (
    <ReactMarkdown
      remarkPlugins={remarkPlugins}
      rehypePlugins={rehypePlugins}
      components={components}
    >
      {text}
    </ReactMarkdown>
  );
});

function MarkdownPreviewImpl({ content, documentPath }: MarkdownPreviewProps) {
  const chunks = useMemo(() => splitMarkdown(content), [content]);
  const components = useMemo(
    () => createComponents(documentPath),
    [documentPath],
  );
  const containerRef = useRef<HTMLDivElement>(null);

  // Chunk positions are relative to their own source. Translate them to
  // document lines here, in one pass over the rendered anchors, so line shifts
  // above an unchanged chunk do not force that chunk through the parser again.
  useLayoutEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const starts = new Map<string, number>();
    for (const chunk of chunks) starts.set(chunk.key, chunk.startLine);

    for (const block of root.querySelectorAll<HTMLElement>(
      "[data-chunk-key]",
    )) {
      const key = block.dataset.chunkKey;
      if (!key) continue;
      const startLine = starts.get(key);
      if (startLine === undefined) continue;

      const relativeStart = Number(block.dataset.srcRelStart);
      const relativeEnd = Number(block.dataset.srcRelEnd);
      if (!Number.isFinite(relativeStart)) continue;

      const start = startLine + relativeStart - 1;
      const end = Number.isFinite(relativeEnd)
        ? startLine + relativeEnd - 1
        : start;
      const startValue = String(start);
      const endValue = String(end);

      if (block.dataset.srcStart !== startValue) {
        block.dataset.srcStart = startValue;
      }
      if (block.dataset.srcEnd !== endValue) {
        block.dataset.srcEnd = endValue;
      }
    }
  }, [chunks, components]);

  return (
    <div
      ref={containerRef}
      className="md-preview"
      data-preview-content
    >
      {chunks.map((chunk) => (
        <MarkdownChunk
          key={chunk.key}
          chunkKey={chunk.key}
          text={chunk.text}
          components={components}
        />
      ))}
    </div>
  );
}

export const MarkdownPreview = memo(MarkdownPreviewImpl);
