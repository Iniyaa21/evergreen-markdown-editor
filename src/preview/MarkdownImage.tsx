import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { readImageDataUrl } from "@/fs/api";
import { dirname, isExternalUrl, joinPath } from "@/lib/utils";

const imageCache = new Map<string, string | null>();

interface MarkdownImageProps {
  src?: string;
  alt?: string;
  title?: string;
  documentPath: string | null;
}

function resolveLocalPath(src: string, documentPath: string): string | null {
  const clean = decodeURI(src.replace(/^\.\//, ""));
  if (clean.startsWith("/")) return clean;

  const isWindowsPath = documentPath.includes("\\");
  const separatorDirectory = isWindowsPath
    ? dirname(documentPath).replace(/\//g, "\\")
    : dirname(documentPath);

  return isWindowsPath
    ? `${separatorDirectory}\\${clean.replace(/\//g, "\\")}`
    : joinPath(separatorDirectory, clean);
}

/**
 * Leftover local images are read through Rust (as data URLs) so the webview
 * never needs filesystem access of its own.
 */
export function MarkdownImage({
  src,
  alt,
  title,
  documentPath,
}: MarkdownImageProps) {
  const [resolved, setResolved] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setResolved(null);
    setFailed(false);

    if (!src) {
      setFailed(true);
      return;
    }

    if (
      isExternalUrl(src) ||
      src.startsWith("data:") ||
      src.startsWith("blob:")
    ) {
      setResolved(src);
      return;
    }

    if (!documentPath) {
      setFailed(true);
      return;
    }

    const absolute = resolveLocalPath(src, documentPath);
    if (!absolute) {
      setFailed(true);
      return;
    }

    const cached = imageCache.get(absolute);
    if (cached !== undefined) {
      if (cached) setResolved(cached);
      else setFailed(true);
      return;
    }

    let cancelled = false;
    readImageDataUrl(absolute)
      .then((dataUrl) => {
        imageCache.set(absolute, dataUrl);
        if (!cancelled) setResolved(dataUrl);
      })
      .catch(() => {
        imageCache.set(absolute, null);
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [src, documentPath]);

  if (failed) {
    return (
      <span className="my-6 inline-flex items-center gap-2 rounded-md border border-dashed border-line px-3 py-2 font-ui text-[12px] text-muted">
        <ImageOff
          size={13}
          strokeWidth={1.6}
        />
        {alt || "Image"} — not available
      </span>
    );
  }

  if (!resolved) {
    return (
      <span
        className="my-4 block h-24 w-full animate-pulse rounded-md bg-surface"
        aria-hidden="true"
      />
    );
  }

  return (
    <img
      src={resolved}
      alt={alt ?? ""}
      title={title}
      loading="lazy"
    />
  );
}
