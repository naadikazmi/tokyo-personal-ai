import { useEffect, useRef, useState } from "react";
import { colors } from "../../lib/theme";
export function PdfCanvas({ file, page }: { file: File; page: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!host.current) return;
    const observer = new ResizeObserver((entries) =>
      setWidth(Math.max(240, Math.floor(entries[0].contentRect.width))),
    );
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let cancelled = false;
    let task: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;
    let render: import("pdfjs-dist").RenderTask | undefined;
    setError("");
    void (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
        const data = await file.arrayBuffer();
        if (cancelled) return;
        task = pdfjs.getDocument({ data: new Uint8Array(data) });
        const document = await task.promise;
        if (cancelled) return;
        const pdfPage = await document.getPage(page);
        const viewport = pdfPage.getViewport({
          scale: width / pdfPage.getViewport({ scale: 1 }).width,
        });
        const target = canvas.current;
        if (!target || cancelled) return;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        target.width = Math.floor(viewport.width * ratio);
        target.height = Math.floor(viewport.height * ratio);
        target.style.width = `${viewport.width}px`;
        target.style.height = `${viewport.height}px`;
        render = pdfPage.render({
          canvas: target,
          viewport,
          transform: [ratio, 0, 0, ratio, 0, 0],
        });
        await render.promise;
      } catch (problem) {
        if (!cancelled)
          setError(
            problem instanceof Error ? problem.message : "PDF preview failed.",
          );
      }
    })();
    return () => {
      cancelled = true;
      render?.cancel();
      void task?.destroy();
    };
  }, [file, page, width]);
  return (
    <div ref={host} style={{ width: "100%", overflow: "hidden" }}>
      {error ? (
        <p role="alert" style={{ color: colors.warning }}>
          {error}
        </p>
      ) : null}
      <canvas
        ref={canvas}
        aria-label={`PDF page ${page}`}
        style={{ display: "block", maxWidth: "100%", background: "white" }}
      />
    </div>
  );
}
