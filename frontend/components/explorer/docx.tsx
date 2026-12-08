"use client";

import { useEffect, useRef, useState } from "react";
import { ErrorState, Loading } from "@/components/ui/states";
import { api, errorText } from "@/lib/api";

export function Docx({ fileId, updatedAt }: { fileId: string; updatedAt: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const target = container.current;
    if (!target) return;

    let active = true;
    const controller = new AbortController();
    target.replaceChildren();
    setLoading(true);
    setError(null);

    void (async () => {
      try {
        const { data } = await api.get<ArrayBuffer>(`/files/${fileId}/preview`, {
          responseType: "arraybuffer",
          signal: controller.signal,
        });
        if (!active) return;

        const { renderAsync } = await import("docx-preview");
        if (!active) return;
        await renderAsync(data, target, undefined, { renderAltChunks: false });
      } catch (reason) {
        if (active && !controller.signal.aborted) setError(errorText(reason));
      } finally {
        if (active && !controller.signal.aborted) setLoading(false);
      }
    })();

    return () => {
      active = false;
      controller.abort();
      target.replaceChildren();
    };
  }, [attempt, fileId, updatedAt]);

  return <>
    {loading && <Loading lines={3} />}
    {error && <ErrorState message={error} retry={() => setAttempt((value) => value + 1)} />}
    <div className="docx-preview-content" ref={container} hidden={loading || !!error} />
  </>;
}
