import { useRef } from "react";
import { useCodeMirror } from "@/editor/useCodeMirror";

export function EditorPane() {
  const host = useRef<HTMLDivElement>(null);
  useCodeMirror(host);

  return (
    <div className="h-full min-w-0 bg-editor">
      <div className="mx-auto h-full w-full max-w-[960px]">
        <div
          ref={host}
          className="cm-host"
        />
      </div>
    </div>
  );
}
