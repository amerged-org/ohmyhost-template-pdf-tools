import { useState } from "react";
import { DropZone } from "./components/DropZone";
import {
  createSamplePdf,
  downloadPdfBytes,
  extractPages,
  formatBytes,
  inspectPdfBytes,
  inspectPdfFile,
  mergePdfs,
  rotatePages,
  stampPdf,
} from "./pdfEngine";
import type {
  GeneratedPdf,
  LoadedPdf,
  PageNumberFormat,
  PageNumberPosition,
  WatermarkLayout,
} from "./pdfEngine";

type ToolId = "merge" | "split" | "rotate" | "stamp";

const TOOLS: { id: ToolId; label: string; desc: string }[] = [
  { id: "merge", label: "Merge PDFs", desc: "Combine & reorder files" },
  { id: "split", label: "Split & Extract", desc: "Ranges or single pages" },
  { id: "rotate", label: "Rotate Pages", desc: "90°, 180°, or 270° turns" },
  { id: "stamp", label: "Numbers & Watermark", desc: "Page stamps & text" },
];

export function App() {
  const [activeTool, setActiveTool] = useState<ToolId>("merge");
  const [mergeQueue, setMergeQueue] = useState<LoadedPdf[]>([]);
  const [mergeFilename, setMergeFilename] = useState("merged-document");
  const [activePdf, setActivePdf] = useState<LoadedPdf | null>(null);
  const [outputs, setOutputs] = useState<GeneratedPdf[]>([]);
  const [sampleCounter, setSampleCounter] = useState(1);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Split / Extract state
  const [splitMode, setSplitMode] = useState<"selection" | "split-each">(
    "selection",
  );
  const [splitRange, setSplitRange] = useState("1-2");

  // Rotate state
  const [rotateAngle, setRotateAngle] = useState<90 | 180 | 270>(90);
  const [rotateScope, setRotateScope] = useState<"all" | "selection">("all");
  const [rotateRange, setRotateRange] = useState("1");

  // Stamp state
  const [enablePageNumbers, setEnablePageNumbers] = useState(true);
  const [pageNumberFormat, setPageNumberFormat] =
    useState<PageNumberFormat>("page_of");
  const [pageNumberPosition, setPageNumberPosition] =
    useState<PageNumberPosition>("bottom-center");
  const [pageNumberSize, setPageNumberSize] = useState(10);
  const [enableWatermark, setEnableWatermark] = useState(true);
  const [watermarkText, setWatermarkText] = useState("CONFIDENTIAL");
  const [watermarkOpacityPct, setWatermarkOpacityPct] = useState(22);
  const [watermarkLayout, setWatermarkLayout] =
    useState<WatermarkLayout>("diagonal");
  const [stampScope, setStampScope] = useState<"all" | "selection">("all");
  const [stampRange, setStampRange] = useState("1-2");

  const clearNotices = () => {
    setErrorMsg(null);
    setStatusMsg(null);
  };

  const switchTool = (nextTool: ToolId) => {
    setActiveTool(nextTool);
    clearNotices();
  };

  const handleFilesForMerge = async (fileList: FileList) => {
    clearNotices();
    setBusy(true);
    try {
      const parsed: LoadedPdf[] = [];
      for (const file of Array.from(fileList)) {
        parsed.push(await inspectPdfFile(file));
      }
      setMergeQueue((prev) => [...prev, ...parsed]);
      setStatusMsg(
        `Added ${parsed.length} PDF${parsed.length === 1 ? "" : "s"} to the merge queue.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load PDF.");
    } finally {
      setBusy(false);
    }
  };

  const handleFileForSingle = async (fileList: FileList) => {
    clearNotices();
    const first = fileList[0];
    if (!first) return;
    setBusy(true);
    try {
      const loaded = await inspectPdfFile(first);
      setActivePdf(loaded);
      setSplitRange(loaded.pageCount >= 2 ? "1-2" : "1");
      setOutputs([]);
      setStatusMsg(`Loaded "${loaded.name}" (${loaded.pageCount} pages).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load PDF.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSample = async () => {
    clearNotices();
    setBusy(true);
    try {
      const nextIndex = sampleCounter;
      const sample = await createSamplePdf(nextIndex);
      setSampleCounter((c) => c + 1);

      if (activeTool === "merge") {
        setMergeQueue((prev) => [...prev, sample]);
        setStatusMsg(
          `Created "${sample.name}" (${sample.pageCount} pages) and added it to the merge queue.`,
        );
      } else {
        setActivePdf(sample);
        setSplitRange(sample.pageCount >= 2 ? "1-2" : "1");
        setOutputs([]);
        setStatusMsg(
          `Created "${sample.name}" (${sample.pageCount} pages) in local memory.`,
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to generate sample PDF.",
      );
    } finally {
      setBusy(false);
    }
  };

  const moveMergeItem = (index: number, delta: -1 | 1) => {
    setMergeQueue((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const removeMergeItem = (id: string) => {
    setMergeQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const handleRunMerge = async () => {
    clearNotices();
    setBusy(true);
    try {
      const result = await mergePdfs(mergeQueue, mergeFilename);
      setOutputs([result]);
      downloadPdfBytes(result.bytes, result.filename);
      setStatusMsg(`${result.summary} — downloaded ${result.filename}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Merge failed.");
    } finally {
      setBusy(false);
    }
  };

  const applySplitPreset = (preset: "all" | "first-half" | "odd" | "even") => {
    if (!activePdf) return;
    const n = activePdf.pageCount;
    if (preset === "all") {
      setSplitRange(n === 1 ? "1" : `1-${n}`);
    } else if (preset === "first-half") {
      const mid = Math.max(1, Math.ceil(n / 2));
      setSplitRange(mid === 1 ? "1" : `1-${mid}`);
    } else if (preset === "odd") {
      const pages = Array.from({ length: n }, (_, i) => i + 1).filter(
        (p) => p % 2 === 1,
      );
      setSplitRange(pages.join(", "));
    } else {
      const pages = Array.from({ length: n }, (_, i) => i + 1).filter(
        (p) => p % 2 === 0,
      );
      setSplitRange(pages.length > 0 ? pages.join(", ") : "1");
    }
  };

  const handleRunSplit = async () => {
    if (!activePdf) return;
    clearNotices();
    setBusy(true);
    try {
      const results = await extractPages(activePdf, splitMode, splitRange);
      setOutputs(results);
      if (results.length === 1) {
        downloadPdfBytes(results[0].bytes, results[0].filename);
        setStatusMsg(
          `${results[0].summary} — downloaded ${results[0].filename}.`,
        );
      } else {
        setStatusMsg(
          `Split into ${results.length} single-page PDFs. Download individually below.`,
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Split failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRunRotate = async () => {
    if (!activePdf) return;
    clearNotices();
    setBusy(true);
    try {
      const result = await rotatePages(
        activePdf,
        rotateAngle,
        rotateScope,
        rotateRange,
      );
      setOutputs([result]);
      downloadPdfBytes(result.bytes, result.filename);
      setStatusMsg(`${result.summary} — downloaded ${result.filename}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Rotation failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRunStamp = async () => {
    if (!activePdf) return;
    clearNotices();
    setBusy(true);
    try {
      const result = await stampPdf(activePdf, {
        enablePageNumbers,
        pageNumberFormat,
        pageNumberPosition,
        pageNumberSize,
        enableWatermark,
        watermarkText,
        watermarkOpacity: watermarkOpacityPct / 100,
        watermarkLayout,
        scope: stampScope,
        selectionExpr: stampRange,
      });
      setOutputs([result]);
      downloadPdfBytes(result.bytes, result.filename);
      setStatusMsg(`${result.summary} — downloaded ${result.filename}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Stamping failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleLoadOutputIntoEditor = async (
    output: GeneratedPdf,
    targetTool: ToolId,
  ) => {
    clearNotices();
    setBusy(true);
    try {
      const loaded = await inspectPdfBytes(output.filename, output.bytes);
      if (targetTool === "merge") {
        setMergeQueue((prev) => [...prev, loaded]);
        setActiveTool("merge");
        setStatusMsg(`Added "${loaded.name}" to the merge queue.`);
      } else {
        setActivePdf(loaded);
        setSplitRange(loaded.pageCount >= 2 ? "1-2" : "1");
        setActiveTool(targetTool);
        setOutputs([]);
        setStatusMsg(`Loaded "${loaded.name}" into ${targetTool}.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load output.");
    } finally {
      setBusy(false);
    }
  };

  const totalMergePages = mergeQueue.reduce(
    (sum, item) => sum + item.pageCount,
    0,
  );
  const inspectedPages =
    outputs.length === 1
      ? outputs[0].pages
      : activeTool === "merge"
        ? mergeQueue.flatMap((file) => file.pages)
        : activePdf?.pages ?? [];

  const inspectedLabel =
    outputs.length === 1
      ? `${outputs[0].filename} · ${outputs[0].pageCount} pages · ${formatBytes(outputs[0].size)}`
      : activeTool === "merge"
        ? mergeQueue.length > 0
          ? `${mergeQueue.length} queued file${mergeQueue.length === 1 ? "" : "s"} · ${totalMergePages} combined pages`
          : "No queued files"
        : activePdf
          ? `${activePdf.name} · ${activePdf.pageCount} pages · ${formatBytes(activePdf.size)}`
          : "No document loaded";

  return (
    <div className="studio-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="8" y1="13" x2="16" y2="13" />
                <line x1="8" y1="17" x2="13" y2="17" />
              </svg>
            </div>
            <div className="brand-copy">
              <div className="brand-title-row">
                <h1 className="brand-title">PDF Studio</h1>
                <span className="privacy-pill">
                  100% Browser-Only · Zero Uploads
                </span>
              </div>
              <p className="brand-subtitle">
                Merge, split, rotate, number, and watermark PDFs locally via
                pdf-lib.
              </p>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={handleCreateSample}
            >
              + Create Sample PDF
            </button>
          </div>
        </div>
      </header>

      <main className="workspace-wrap">
        <nav className="tool-tabs" aria-label="PDF Tools">
          {TOOLS.map((tool) => {
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                className={active ? "tool-tab tool-tab-active" : "tool-tab"}
                onClick={() => switchTool(tool.id)}
              >
                <span className="tool-tab-name">{tool.label}</span>
                <span className="tool-tab-desc">{tool.desc}</span>
              </button>
            );
          })}
        </nav>

        {errorMsg && (
          <div className="alert alert-error" role="alert">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="alert alert-success" role="status">
            {statusMsg}
          </div>
        )}

        <div className="studio-grid">
          <section className="panel" aria-label="Tool Controls">
            {activeTool === "merge" && (
              <>
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">Merge Multiple PDFs</h2>
                    <p className="panel-subtitle">
                      Add two or more PDFs, adjust their sequence, and combine
                      into a single file.
                    </p>
                  </div>
                  {mergeQueue.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-compact"
                      onClick={() => {
                        setMergeQueue([]);
                        setOutputs([]);
                        clearNotices();
                      }}
                    >
                      Clear Queue
                    </button>
                  )}
                </div>

                <DropZone
                  multiple
                  title="Drop PDF files here to add to queue"
                  hint="Files stay inside your browser memory."
                  busy={busy}
                  onFilesSelected={handleFilesForMerge}
                  onCreateSample={handleCreateSample}
                  sampleLabel="Add Sample PDF"
                />

                {mergeQueue.length > 0 && (
                  <ul className="file-list">
                    {mergeQueue.map((item, idx) => (
                      <li key={item.id} className="file-item">
                        <div className="file-item-main">
                          <span className="file-index">{idx + 1}</span>
                          <div className="file-meta">
                            <p className="file-name">{item.name}</p>
                            <p className="file-details">
                              {item.pageCount} page
                              {item.pageCount === 1 ? "" : "s"} ·{" "}
                              {formatBytes(item.size)}
                            </p>
                          </div>
                        </div>
                        <div className="file-controls">
                          <button
                            type="button"
                            className="btn btn-compact"
                            aria-label={`Move ${item.name} up`}
                            disabled={idx === 0}
                            onClick={() => moveMergeItem(idx, -1)}
                          >
                            Up
                          </button>
                          <button
                            type="button"
                            className="btn btn-compact"
                            aria-label={`Move ${item.name} down`}
                            disabled={idx === mergeQueue.length - 1}
                            onClick={() => moveMergeItem(idx, 1)}
                          >
                            Down
                          </button>
                          <button
                            type="button"
                            className="btn btn-compact btn-danger"
                            aria-label={`Remove ${item.name}`}
                            onClick={() => removeMergeItem(item.id)}
                          >
                            Remove
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="control-group">
                  <label className="control-label" htmlFor="merge-filename">
                    Output Filename
                  </label>
                  <input
                    id="merge-filename"
                    type="text"
                    className="text-input"
                    value={mergeFilename}
                    onChange={(e) => setMergeFilename(e.target.value)}
                    placeholder="merged-document"
                  />
                </div>

                <div className="action-bar">
                  <span className="action-note">
                    {mergeQueue.length < 2
                      ? "Add at least 2 PDFs (click Add Sample PDF twice to test)."
                      : `${mergeQueue.length} files · ${totalMergePages} total pages ready`}
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || mergeQueue.length < 2}
                    onClick={handleRunMerge}
                  >
                    {busy ? "Merging..." : "Merge & Download"}
                  </button>
                </div>
              </>
            )}

            {activeTool !== "merge" && (
              <>
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">
                      {activeTool === "split" && "Split & Extract Pages"}
                      {activeTool === "rotate" && "Rotate Pages"}
                      {activeTool === "stamp" && "Page Numbers & Watermark"}
                    </h2>
                    <p className="panel-subtitle">
                      {activeTool === "split" &&
                        "Extract a specific range into one PDF or split into single-page PDFs."}
                      {activeTool === "rotate" &&
                        "Turn all pages or a custom selection by 90°, 180°, or 270°."}
                      {activeTool === "stamp" &&
                        "Stamp crisp page counters and diagonal or header watermarks."}
                    </p>
                  </div>
                  {activePdf && (
                    <button
                      type="button"
                      className="btn btn-compact"
                      onClick={() => {
                        setActivePdf(null);
                        setOutputs([]);
                        clearNotices();
                      }}
                    >
                      Clear File
                    </button>
                  )}
                </div>

                {!activePdf ? (
                  <DropZone
                    multiple={false}
                    title="Drop a PDF here to start"
                    hint="Or generate a ready-made multi-page sample PDF in one click."
                    busy={busy}
                    onFilesSelected={handleFileForSingle}
                    onCreateSample={handleCreateSample}
                    sampleLabel="Create Sample PDF"
                  />
                ) : (
                  <div className="file-item">
                    <div className="file-item-main">
                      <span className="file-index">PDF</span>
                      <div className="file-meta">
                        <p className="file-name">{activePdf.name}</p>
                        <p className="file-details">
                          {activePdf.pageCount} page
                          {activePdf.pageCount === 1 ? "" : "s"} ·{" "}
                          {formatBytes(activePdf.size)}
                        </p>
                      </div>
                    </div>
                    <div className="file-controls">
                      <button
                        type="button"
                        className="btn btn-compact"
                        disabled={busy}
                        onClick={handleCreateSample}
                      >
                        New Sample
                      </button>
                    </div>
                  </div>
                )}

                {activeTool === "split" && (
                  <>
                    <div className="control-group">
                      <span className="control-label">Output Mode</span>
                      <div className="segmented">
                        <button
                          type="button"
                          className={
                            splitMode === "selection"
                              ? "chip-btn chip-btn-active"
                              : "chip-btn"
                          }
                          onClick={() => setSplitMode("selection")}
                        >
                          Extract as Single PDF
                        </button>
                        <button
                          type="button"
                          className={
                            splitMode === "split-each"
                              ? "chip-btn chip-btn-active"
                              : "chip-btn"
                          }
                          onClick={() => setSplitMode("split-each")}
                        >
                          Split into Individual Pages
                        </button>
                      </div>
                    </div>

                    <div className="control-group">
                      <label className="control-label" htmlFor="split-range">
                        {splitMode === "split-each"
                          ? "Pages to split (leave blank for all pages)"
                          : "Page Range (e.g. 1-2, 4)"}
                      </label>
                      <input
                        id="split-range"
                        type="text"
                        className="text-input"
                        value={splitRange}
                        onChange={(e) => setSplitRange(e.target.value)}
                        placeholder="1-2, 4"
                      />
                      {activePdf && (
                        <div className="segmented">
                          <button
                            type="button"
                            className="chip-btn"
                            onClick={() => applySplitPreset("all")}
                          >
                            All (1–{activePdf.pageCount})
                          </button>
                          <button
                            type="button"
                            className="chip-btn"
                            onClick={() => applySplitPreset("first-half")}
                          >
                            First Half
                          </button>
                          <button
                            type="button"
                            className="chip-btn"
                            onClick={() => applySplitPreset("odd")}
                          >
                            Odd Pages
                          </button>
                          <button
                            type="button"
                            className="chip-btn"
                            onClick={() => applySplitPreset("even")}
                          >
                            Even Pages
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="action-bar">
                      <span className="action-note">
                        {activePdf
                          ? `Source has ${activePdf.pageCount} pages`
                          : "Load a PDF or click Create Sample PDF."}
                      </span>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busy || !activePdf}
                        onClick={handleRunSplit}
                      >
                        {busy
                          ? "Processing..."
                          : splitMode === "split-each"
                            ? "Split Pages"
                            : "Extract & Download"}
                      </button>
                    </div>
                  </>
                )}

                {activeTool === "rotate" && (
                  <>
                    <div className="control-group">
                      <span className="control-label">Rotation Angle</span>
                      <div className="segmented">
                        {([90, 180, 270] as const).map((deg) => (
                          <button
                            key={deg}
                            type="button"
                            className={
                              rotateAngle === deg
                                ? "chip-btn chip-btn-active"
                                : "chip-btn"
                            }
                            onClick={() => setRotateAngle(deg)}
                          >
                            {deg === 90
                              ? "90° Clockwise"
                              : deg === 180
                                ? "180° Flip"
                                : "270° (90° CCW)"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="control-group">
                      <span className="control-label">Apply To</span>
                      <div className="segmented">
                        <button
                          type="button"
                          className={
                            rotateScope === "all"
                              ? "chip-btn chip-btn-active"
                              : "chip-btn"
                          }
                          onClick={() => setRotateScope("all")}
                        >
                          All Pages
                        </button>
                        <button
                          type="button"
                          className={
                            rotateScope === "selection"
                              ? "chip-btn chip-btn-active"
                              : "chip-btn"
                          }
                          onClick={() => setRotateScope("selection")}
                        >
                          Specific Pages
                        </button>
                      </div>
                    </div>

                    {rotateScope === "selection" && (
                      <div className="control-group">
                        <label
                          className="control-label"
                          htmlFor="rotate-range"
                        >
                          Page Range (e.g. 1, 3-4)
                        </label>
                        <input
                          id="rotate-range"
                          type="text"
                          className="text-input"
                          value={rotateRange}
                          onChange={(e) => setRotateRange(e.target.value)}
                          placeholder="1, 3-4"
                        />
                      </div>
                    )}

                    <div className="action-bar">
                      <span className="action-note">
                        {activePdf
                          ? `Will rotate ${
                              rotateScope === "all"
                                ? "all pages"
                                : `pages (${rotateRange || "none"})`
                            } by ${rotateAngle}°`
                          : "Load a PDF or click Create Sample PDF."}
                      </span>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busy || !activePdf}
                        onClick={handleRunRotate}
                      >
                        {busy ? "Rotating..." : "Rotate & Download"}
                      </button>
                    </div>
                  </>
                )}

                {activeTool === "stamp" && (
                  <>
                    <div className="toggle-card">
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={enablePageNumbers}
                          onChange={(e) =>
                            setEnablePageNumbers(e.target.checked)
                          }
                        />
                        <span>Add Page Numbers</span>
                      </label>

                      {enablePageNumbers && (
                        <div className="control-row">
                          <div className="control-group">
                            <label
                              className="control-label"
                              htmlFor="page-num-format"
                            >
                              Format
                            </label>
                            <select
                              id="page-num-format"
                              className="select-input"
                              value={pageNumberFormat}
                              onChange={(e) =>
                                setPageNumberFormat(
                                  e.target.value as PageNumberFormat,
                                )
                              }
                            >
                              <option value="page_of">Page 1 of N</option>
                              <option value="slash">1 / N</option>
                              <option value="number_only">1</option>
                            </select>
                          </div>

                          <div className="control-group">
                            <label
                              className="control-label"
                              htmlFor="page-num-pos"
                            >
                              Position
                            </label>
                            <select
                              id="page-num-pos"
                              className="select-input"
                              value={pageNumberPosition}
                              onChange={(e) =>
                                setPageNumberPosition(
                                  e.target.value as PageNumberPosition,
                                )
                              }
                            >
                              <option value="bottom-center">
                                Bottom Center
                              </option>
                              <option value="bottom-right">Bottom Right</option>
                              <option value="bottom-left">Bottom Left</option>
                              <option value="top-right">Top Right</option>
                            </select>
                          </div>
                        </div>
                      )}

                      {enablePageNumbers && (
                        <div className="control-group">
                          <label
                            className="control-label"
                            htmlFor="page-num-size"
                          >
                            Number Font Size
                          </label>
                          <div className="range-row">
                            <input
                              id="page-num-size"
                              type="range"
                              min={8}
                              max={16}
                              value={pageNumberSize}
                              onChange={(e) =>
                                setPageNumberSize(
                                  Number.parseInt(e.target.value, 10),
                                )
                              }
                              className="range-input"
                            />
                            <span className="range-value">
                              {pageNumberSize} pt
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="toggle-card">
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={enableWatermark}
                          onChange={(e) => setEnableWatermark(e.target.checked)}
                        />
                        <span>Add Watermark Text</span>
                      </label>

                      {enableWatermark && (
                        <>
                          <div className="control-row">
                            <div className="control-group">
                              <label
                                className="control-label"
                                htmlFor="watermark-text"
                              >
                                Watermark Text
                              </label>
                              <input
                                id="watermark-text"
                                type="text"
                                className="text-input"
                                value={watermarkText}
                                onChange={(e) =>
                                  setWatermarkText(e.target.value)
                                }
                                placeholder="CONFIDENTIAL"
                              />
                            </div>
                            <div className="control-group">
                              <label
                                className="control-label"
                                htmlFor="watermark-layout"
                              >
                                Placement
                              </label>
                              <select
                                id="watermark-layout"
                                className="select-input"
                                value={watermarkLayout}
                                onChange={(e) =>
                                  setWatermarkLayout(
                                    e.target.value as WatermarkLayout,
                                  )
                                }
                              >
                                <option value="diagonal">
                                  Diagonal Center
                                </option>
                                <option value="header-banner">
                                  Top Header Stamp
                                </option>
                              </select>
                            </div>
                          </div>

                          <div className="control-group">
                            <label
                              className="control-label"
                              htmlFor="watermark-opacity"
                            >
                              Watermark Opacity
                            </label>
                            <div className="range-row">
                              <input
                                id="watermark-opacity"
                                type="range"
                                min={10}
                                max={65}
                                value={watermarkOpacityPct}
                                onChange={(e) =>
                                  setWatermarkOpacityPct(
                                    Number.parseInt(e.target.value, 10),
                                  )
                                }
                                className="range-input"
                              />
                              <span className="range-value">
                                {watermarkOpacityPct}%
                              </span>
                            </div>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="control-group">
                      <span className="control-label">Target Pages</span>
                      <div className="segmented">
                        <button
                          type="button"
                          className={
                            stampScope === "all"
                              ? "chip-btn chip-btn-active"
                              : "chip-btn"
                          }
                          onClick={() => setStampScope("all")}
                        >
                          All Pages
                        </button>
                        <button
                          type="button"
                          className={
                            stampScope === "selection"
                              ? "chip-btn chip-btn-active"
                              : "chip-btn"
                          }
                          onClick={() => setStampScope("selection")}
                        >
                          Specific Pages
                        </button>
                      </div>
                    </div>

                    {stampScope === "selection" && (
                      <div className="control-group">
                        <label className="control-label" htmlFor="stamp-range">
                          Page Range (e.g. 1-3)
                        </label>
                        <input
                          id="stamp-range"
                          type="text"
                          className="text-input"
                          value={stampRange}
                          onChange={(e) => setStampRange(e.target.value)}
                          placeholder="1-2"
                        />
                      </div>
                    )}

                    <div className="action-bar">
                      <span className="action-note">
                        {activePdf
                          ? "Processed locally with embedded Helvetica font"
                          : "Load a PDF or click Create Sample PDF."}
                      </span>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={
                          busy ||
                          !activePdf ||
                          (!enablePageNumbers && !enableWatermark)
                        }
                        onClick={handleRunStamp}
                      >
                        {busy ? "Stamping..." : "Apply & Download"}
                      </button>
                    </div>
                  </>
                )}
              </>
            )}
          </section>

          <section className="panel" aria-label="Document Inspector and Outputs">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Document Inspector & Outputs</h2>
                <p className="panel-subtitle">{inspectedLabel}</p>
              </div>
              {outputs.length > 1 && (
                <button
                  type="button"
                  className="btn btn-compact btn-primary"
                  onClick={() => {
                    outputs.forEach((out) =>
                      downloadPdfBytes(out.bytes, out.filename),
                    );
                  }}
                >
                  Download All ({outputs.length})
                </button>
              )}
            </div>

            {outputs.length > 0 && (
              <div className="output-list">
                {outputs.map((out) => (
                  <div key={out.id} className="output-card">
                    <div className="file-meta">
                      <p className="file-name">{out.filename}</p>
                      <p className="file-details">
                        {out.summary} · {formatBytes(out.size)}
                      </p>
                    </div>
                    <div className="output-card-actions">
                      <button
                        type="button"
                        className="btn btn-compact btn-primary"
                        onClick={() =>
                          downloadPdfBytes(out.bytes, out.filename)
                        }
                      >
                        Download PDF
                      </button>
                      {activeTool !== "rotate" && (
                        <button
                          type="button"
                          className="btn btn-compact"
                          onClick={() =>
                            handleLoadOutputIntoEditor(out, "rotate")
                          }
                        >
                          Rotate
                        </button>
                      )}
                      {activeTool !== "stamp" && (
                        <button
                          type="button"
                          className="btn btn-compact"
                          onClick={() =>
                            handleLoadOutputIntoEditor(out, "stamp")
                          }
                        >
                          Stamp
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {inspectedPages.length === 0 ? (
              <div className="inspector-empty">
                <p>
                  No pages loaded yet. Upload a PDF or click{" "}
                  <strong>Create Sample PDF</strong> to inspect page geometry
                  and run any tool locally.
                </p>
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={handleCreateSample}
                >
                  Create Sample PDF Now
                </button>
              </div>
            ) : (
              <div className="pages-grid">
                {inspectedPages.map((page, idx) => {
                  const effectiveLandscape =
                    page.rotation === 90 || page.rotation === 270
                      ? page.height > page.width
                      : page.width > page.height;
                  return (
                    <div key={`${idx}-${page.pageNumber}`} className="page-card">
                      <div
                        className={
                          effectiveLandscape
                            ? "page-sheet page-sheet-landscape"
                            : "page-sheet"
                        }
                      >
                        <span className="page-sheet-num">
                          {page.pageNumber}
                        </span>
                        {page.rotation !== 0 && (
                          <span className="page-sheet-rot">
                            {page.rotation}°
                          </span>
                        )}
                      </div>
                      <span className="page-meta-label">
                        {page.width} × {page.height} pt
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      <footer className="footer-bar">
        <span>
          PDF Studio · Client-side PDF processing powered by pdf-lib (zero
          server uploads)
        </span>
        <span>All operations execute locally in browser memory</span>
      </footer>
    </div>
  );
}
