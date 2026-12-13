import { memo, useMemo } from "react";
import { Snowflake } from "lucide-react";
import { MarkdownPreview } from "./MarkdownPreview";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useDocumentStore } from "@/state/document";
import { useSettingsStore } from "@/state/settings";

const PREVIEW_DEBOUNCE_MS = 140;

/**
 * Memoised because the pane takes no props: parent layout updates (e.g. the
 * split ratio changing) must not re-render the Markdown tree.
 */
export const PreviewPane = memo(function PreviewPane() {
  const content = useDocumentStore((state) => state.content);
  const documentPath = useDocumentStore((state) => state.path);
  const decorations = useSettingsStore((state) => state.decorations);

  const debouncedContent = useDebouncedValue(content, PREVIEW_DEBOUNCE_MS);

  const isEmpty = useMemo(
    () => debouncedContent.trim().length === 0,
    [debouncedContent],
  );

  return (
    <div className="flex h-full min-w-0 flex-col bg-main">
      <div
        data-preview-scroller
        className="flex-1 overflow-y-auto"
      >
        <div className="mx-auto w-full max-w-[74ch] px-10 py-12 pb-[35vh]">
          {isEmpty ? (
            <div className="mt-16 flex flex-col items-center gap-4 text-center select-none">
              {decorations && (
                <Snowflake
                  size={30}
                  strokeWidth={1}
                  className="text-muted opacity-40"
                  aria-hidden="true"
                />
              )}
              <p className="font-preview text-[17px] italic text-muted">
                Nothing to preview yet.
              </p>
              <p className="max-w-[30ch] font-ui text-[12px] leading-relaxed text-muted opacity-80">
                Write in the editor on the left and a beautifully typeset
                preview will appear here.
              </p>
            </div>
          ) : (
            <MarkdownPreview
              content={debouncedContent}
              documentPath={documentPath}
            />
          )}
        </div>
      </div>
    </div>
  );
});
