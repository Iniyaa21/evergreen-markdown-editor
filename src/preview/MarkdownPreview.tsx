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
        ({ children }: { children?: React.ReactNode }) =>
          createElement(Tag, { id: slugify(flattenText(children)) }, children),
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

  return <div className="md-preview">{body}</div>;
}

export const MarkdownPreview = memo(MarkdownPreviewImpl);
