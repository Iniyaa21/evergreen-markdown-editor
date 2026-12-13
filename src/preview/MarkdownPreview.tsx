import { createElement, memo, useMemo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { openUrl } from "@tauri-apps/plugin-opener";
import { MarkdownImage } from "./MarkdownImage";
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

function annotateSourceRanges(node: HastNode) {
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
    };
  }
  for (const child of node.children ?? []) annotateSourceRanges(child);
}

/**
 * Exposes the Markdown source line range of every rendered block on the
 * element itself. Scroll synchronisation maps the two panes through those
 * ranges, so paragraphs that wrap differently from their source, code blocks,
 * tables and images all stay aligned instead of relying on a shared scroll
 * percentage.
 */
function rehypeSourceAnchors() {
  return (tree: unknown) => {
    annotateSourceRanges(tree as HastNode);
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
const rehypePlugins: Parameters<typeof ReactMarkdown>[0]["rehypePlugins"] = [
  [rehypeHighlight, { detect: false, ignoreMissing: true }],
  rehypeSourceAnchors,
];

function MarkdownPreviewImpl({ content, documentPath }: MarkdownPreviewProps) {
  const components = useMemo(
    () => createComponents(documentPath),
    [documentPath],
  );
  const body = useMemo(
    () => (
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={components}
      >
        {content}
      </ReactMarkdown>
    ),
    [content, components],
  );

  return (
    <div
      className="md-preview"
      data-preview-content
    >
      {body}
    </div>
  );
}

export const MarkdownPreview = memo(MarkdownPreviewImpl);
