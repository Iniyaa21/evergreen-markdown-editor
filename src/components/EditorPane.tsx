import { memo, useRef } from "react";
import { useCodeMirror } from "@/editor/useCodeMirror";

/**
 * Memoised because the pane takes no props: layout changes (e.g. the split
 * ratio changing) must not re-render the editor host.
 */
export const EditorPane = memo(function EditorPane() {
  const host = useRef<HTMLDivElement>(null);
  useCodeMirror(host);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col bg-editor">
      <div
        ref={host}
        className="cm-host mx-auto min-h-0 w-full max-w-[960px] flex-1"
      />
    </div>
  );
});
