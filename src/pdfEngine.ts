import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

export interface PageMeta {
  pageNumber: number;
  width: number;
  height: number;
  rotation: number;
}

export interface LoadedPdf {
  id: string;
  name: string;
  bytes: Uint8Array;
  size: number;
  pageCount: number;
  pages: PageMeta[];
  title?: string;
}

export interface GeneratedPdf {
  id: string;
  filename: string;
  bytes: Uint8Array;
  size: number;
  pageCount: number;
  pages: PageMeta[];
  summary: string;
}

export type PageNumberFormat = "page_of" | "slash" | "number_only";
export type PageNumberPosition =
  | "bottom-center"
  | "bottom-right"
  | "bottom-left"
  | "top-right";
export type WatermarkLayout = "diagonal" | "header-banner";

export interface StampOptions {
  enablePageNumbers: boolean;
  pageNumberFormat: PageNumberFormat;
  pageNumberPosition: PageNumberPosition;
  pageNumberSize: number;
  enableWatermark: boolean;
  watermarkText: string;
  watermarkOpacity: number;
  watermarkLayout: WatermarkLayout;
  scope: "all" | "selection";
  selectionExpr: string;
}

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function stripPdfExt(filename: string): string {
  return filename.replace(/\.pdf$/i, "") || "document";
}

function extractPagesMeta(doc: PDFDocument): PageMeta[] {
  return doc.getPages().map((page, idx) => {
    const { width, height } = page.getSize();
    return {
      pageNumber: idx + 1,
      width: Math.round(width),
      height: Math.round(height),
      rotation: ((page.getRotation().angle % 360) + 360) % 360,
    };
  });
}

export async function inspectPdfBytes(
  name: string,
  bytes: Uint8Array,
): Promise<LoadedPdf> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.toLowerCase().includes("encrypt")) {
      throw new Error(
        `"${name}" is password-protected or encrypted. Remove encryption before editing in the browser.`,
      );
    }
    throw new Error(`Could not read "${name}" as a valid PDF file.`);
  }

  const pages = extractPagesMeta(doc);
  if (pages.length === 0) {
    throw new Error(`"${name}" contains zero pages.`);
  }

  return {
    id: makeId(),
    name,
    bytes,
    size: bytes.byteLength,
    pageCount: pages.length,
    pages,
    title: doc.getTitle() || undefined,
  };
}

export async function inspectPdfFile(file: File): Promise<LoadedPdf> {
  const buffer = await file.arrayBuffer();
  return inspectPdfBytes(file.name, new Uint8Array(buffer));
}

export async function createSamplePdf(variant: number = 1): Promise<LoadedPdf> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  const isBrief = variant % 2 === 0;
  const pageCount = isBrief ? 3 : 4;
  const filename = isBrief
    ? `sample-technical-brief-${variant}.pdf`
    : `sample-quarterly-pack-${variant}.pdf`;

  doc.setTitle(
    isBrief ? "Technical Brief (Sample)" : "Quarterly Pack (Sample)",
  );
  doc.setAuthor("PDF Studio");

  const sectionTitles = isBrief
    ? [
        "1. Architecture Overview",
        "2. Security & Zero-Upload Model",
        "3. Verification Checklist",
      ]
    : [
        "Executive Summary",
        "Operational Metrics",
        "Client Distribution",
        "Appendix & Notes",
      ];

  for (let i = 0; i < pageCount; i += 1) {
    const isLandscape = i === 2 && !isBrief;
    const page = doc.addPage(isLandscape ? [842, 595] : [595, 842]);
    const { width, height } = page.getSize();

    page.drawRectangle({
      x: 36,
      y: height - 92,
      width: width - 72,
      height: 56,
      color: rgb(0.96, 0.96, 0.97),
      borderColor: rgb(0.84, 0.84, 0.86),
      borderWidth: 1,
    });

    page.drawText(
      isBrief ? "TECHNICAL BRIEF" : "QUARTERLY OPERATIONS PACK",
      {
        x: 52,
        y: height - 60,
        size: 13,
        font: fontBold,
        color: rgb(0.09, 0.09, 0.11),
      },
    );

    page.drawText(`Sample Document #${variant} · Page ${i + 1} of ${pageCount}`, {
      x: 52,
      y: height - 78,
      size: 9.5,
      font: fontMono,
      color: rgb(0.4, 0.4, 0.45),
    });

    page.drawText(sectionTitles[i] ?? `Section ${i + 1}`, {
      x: 36,
      y: height - 134,
      size: 18,
      font: fontBold,
      color: rgb(0.09, 0.09, 0.11),
    });

    page.drawLine({
      start: { x: 36, y: height - 146 },
      end: { x: width - 36, y: height - 146 },
      thickness: 1,
      color: rgb(0.88, 0.88, 0.9),
    });

    const lines = [
      "Generated locally in your browser via pdf-lib with zero network requests.",
      "Use this sample document to test merging, page extraction, rotation,",
      "page numbering, and diagonal watermarking immediately.",
      "",
      `Page Geometry: ${Math.round(width)} x ${Math.round(height)} pt (${
        isLandscape ? "A4 Landscape" : "A4 Portrait"
      })`,
      `Document Variant: ${isBrief ? "Brief (3 pages)" : "Pack (4 pages)"}`,
    ];

    lines.forEach((line, lineIdx) => {
      if (!line) return;
      page.drawText(line, {
        x: 36,
        y: height - 178 - lineIdx * 20,
        size: 11,
        font: line.startsWith("Page Geometry") || line.startsWith("Document")
          ? fontMono
          : fontRegular,
        color: rgb(0.24, 0.24, 0.28),
      });
    });

    page.drawRectangle({
      x: 36,
      y: 72,
      width: width - 72,
      height: 110,
      borderColor: rgb(0.84, 0.84, 0.86),
      borderWidth: 1,
      color: rgb(0.985, 0.985, 0.99),
    });

    page.drawText("SPECIMEN BLOCK", {
      x: 52,
      y: 152,
      size: 10,
      font: fontBold,
      color: rgb(0.35, 0.35, 0.4),
    });

    page.drawText(`Page Index: ${i + 1} / ${pageCount}`, {
      x: 52,
      y: 126,
      size: 22,
      font: fontBold,
      color: rgb(0.15, 0.15, 0.18),
    });

    page.drawText("Client-side PDF processing verified.", {
      x: 52,
      y: 96,
      size: 10,
      font: fontRegular,
      color: rgb(0.45, 0.45, 0.5),
    });
  }

  const bytes = await doc.save();
  return inspectPdfBytes(filename, bytes);
}

export function parsePageSelection(expr: string, totalPages: number): number[] {
  const cleaned = expr.trim();
  if (!cleaned) {
    throw new Error("Enter a page range such as 1-3 or 1, 3, 4.");
  }

  const parts = cleaned.split(",");
  const seen = new Set<number>();
  const ordered: number[] = [];

  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) continue;

    if (part.includes("-")) {
      const bounds = part.split("-").map((s) => s.trim());
      if (bounds.length !== 2 || !/^\d+$/.test(bounds[0]) || !/^\d+$/.test(bounds[1])) {
        throw new Error(`Invalid range "${part}". Use start-end like 1-3.`);
      }
      const start = Number.parseInt(bounds[0], 10);
      const end = Number.parseInt(bounds[1], 10);
      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        throw new Error(
          `Range "${part}" is out of bounds for a ${totalPages}-page PDF.`,
        );
      }
      const step = start <= end ? 1 : -1;
      for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
        if (!seen.has(p)) {
          seen.add(p);
          ordered.push(p);
        }
      }
    } else {
      if (!/^\d+$/.test(part)) {
        throw new Error(`Invalid page token "${part}".`);
      }
      const pageNum = Number.parseInt(part, 10);
      if (pageNum < 1 || pageNum > totalPages) {
        throw new Error(
          `Page ${pageNum} is out of bounds for a ${totalPages}-page PDF.`,
        );
      }
      if (!seen.has(pageNum)) {
        seen.add(pageNum);
        ordered.push(pageNum);
      }
    }
  }

  if (ordered.length === 0) {
    throw new Error("No valid pages selected.");
  }
  return ordered;
}

export async function mergePdfs(
  items: LoadedPdf[],
  outputName: string,
): Promise<GeneratedPdf> {
  if (items.length < 2) {
    throw new Error("Add at least two PDF files to merge.");
  }

  const merged = await PDFDocument.create();
  for (const item of items) {
    const src = await PDFDocument.load(item.bytes);
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const page of copied) {
      merged.addPage(page);
    }
  }

  const bytes = await merged.save();
  const pages = extractPagesMeta(merged);
  const safeName = stripPdfExt(outputName.trim() || "merged-document");

  return {
    id: makeId(),
    filename: `${safeName}.pdf`,
    bytes,
    size: bytes.byteLength,
    pageCount: pages.length,
    pages,
    summary: `Merged ${items.length} files (${pages.length} total pages)`,
  };
}

export async function extractPages(
  source: LoadedPdf,
  mode: "selection" | "split-each",
  selectionExpr: string,
): Promise<GeneratedPdf[]> {
  const src = await PDFDocument.load(source.bytes);
  const baseName = stripPdfExt(source.name);

  if (mode === "split-each") {
    const targetPages = selectionExpr.trim()
      ? parsePageSelection(selectionExpr, source.pageCount)
      : Array.from({ length: source.pageCount }, (_, i) => i + 1);

    const results: GeneratedPdf[] = [];
    for (const pageNum of targetPages) {
      const out = await PDFDocument.create();
      const [copied] = await out.copyPages(src, [pageNum - 1]);
      out.addPage(copied);
      const bytes = await out.save();
      const pages = extractPagesMeta(out);
      results.push({
        id: makeId(),
        filename: `${baseName}-page-${pageNum}.pdf`,
        bytes,
        size: bytes.byteLength,
        pageCount: 1,
        pages,
        summary: `Single page ${pageNum} of ${source.pageCount}`,
      });
    }
    return results;
  }

  const selected = parsePageSelection(selectionExpr, source.pageCount);
  const out = await PDFDocument.create();
  const copied = await out.copyPages(
    src,
    selected.map((n) => n - 1),
  );
  for (const page of copied) {
    out.addPage(page);
  }

  const bytes = await out.save();
  const pages = extractPagesMeta(out);
  return [
    {
      id: makeId(),
      filename: `${baseName}-extracted.pdf`,
      bytes,
      size: bytes.byteLength,
      pageCount: pages.length,
      pages,
      summary: `Extracted ${pages.length} page${pages.length === 1 ? "" : "s"} (${selected.join(", ")})`,
    },
  ];
}

export async function rotatePages(
  source: LoadedPdf,
  angle: 90 | 180 | 270,
  scope: "all" | "selection",
  selectionExpr: string,
): Promise<GeneratedPdf> {
  const doc = await PDFDocument.load(source.bytes);
  const targetPages =
    scope === "all"
      ? Array.from({ length: source.pageCount }, (_, i) => i + 1)
      : parsePageSelection(selectionExpr, source.pageCount);

  const pageSet = new Set(targetPages);
  doc.getPages().forEach((page, idx) => {
    if (pageSet.has(idx + 1)) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + angle) % 360));
    }
  });

  const bytes = await doc.save();
  const pages = extractPagesMeta(doc);
  const baseName = stripPdfExt(source.name);

  return {
    id: makeId(),
    filename: `${baseName}-rotated-${angle}.pdf`,
    bytes,
    size: bytes.byteLength,
    pageCount: pages.length,
    pages,
    summary: `Rotated ${targetPages.length} page${targetPages.length === 1 ? "" : "s"} by ${angle}°`,
  };
}

function formatPageLabel(
  pageNumber: number,
  totalPages: number,
  format: PageNumberFormat,
): string {
  switch (format) {
    case "page_of":
      return `Page ${pageNumber} of ${totalPages}`;
    case "slash":
      return `${pageNumber} / ${totalPages}`;
    case "number_only":
      return `${pageNumber}`;
  }
}

export async function stampPdf(
  source: LoadedPdf,
  options: StampOptions,
): Promise<GeneratedPdf> {
  if (!options.enablePageNumbers && !options.enableWatermark) {
    throw new Error("Enable page numbers, watermark text, or both.");
  }
  if (options.enableWatermark && !options.watermarkText.trim()) {
    throw new Error("Enter watermark text to stamp.");
  }

  const doc = await PDFDocument.load(source.bytes);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const targetPages =
    options.scope === "all"
      ? Array.from({ length: source.pageCount }, (_, i) => i + 1)
      : parsePageSelection(options.selectionExpr, source.pageCount);
  const pageSet = new Set(targetPages);
  const totalPages = doc.getPageCount();

  doc.getPages().forEach((page, idx) => {
    const pageNumber = idx + 1;
    if (!pageSet.has(pageNumber)) return;

    const { width, height } = page.getSize();

    if (options.enableWatermark) {
      const text = options.watermarkText.trim();
      const opacity = Math.min(0.8, Math.max(0.05, options.watermarkOpacity));

      if (options.watermarkLayout === "diagonal") {
        const fontSize = Math.max(22, Math.min(64, Math.round(width * 0.085)));
        const textWidth = fontBold.widthOfTextAtSize(text, fontSize);
        const angleRad = (45 * Math.PI) / 180;
        const x = width / 2 - (textWidth / 2) * Math.cos(angleRad);
        const y = height / 2 - (textWidth / 2) * Math.sin(angleRad);
        page.drawText(text, {
          x,
          y,
          size: fontSize,
          font: fontBold,
          color: rgb(0.22, 0.22, 0.25),
          opacity,
          rotate: degrees(45),
        });
      } else {
        const fontSize = 11;
        const textWidth = fontBold.widthOfTextAtSize(text, fontSize);
        page.drawText(text, {
          x: Math.max(24, (width - textWidth) / 2),
          y: height - 28,
          size: fontSize,
          font: fontBold,
          color: rgb(0.22, 0.22, 0.25),
          opacity: Math.min(0.9, opacity + 0.15),
        });
      }
    }

    if (options.enablePageNumbers) {
      const label = formatPageLabel(
        pageNumber,
        totalPages,
        options.pageNumberFormat,
      );
      const size = Math.min(18, Math.max(8, options.pageNumberSize));
      const textWidth = fontRegular.widthOfTextAtSize(label, size);
      const margin = 28;

      let x = (width - textWidth) / 2;
      let y = margin;

      if (options.pageNumberPosition === "bottom-left") {
        x = margin;
        y = margin;
      } else if (options.pageNumberPosition === "bottom-right") {
        x = Math.max(margin, width - textWidth - margin);
        y = margin;
      } else if (options.pageNumberPosition === "top-right") {
        x = Math.max(margin, width - textWidth - margin);
        y = Math.max(margin, height - margin);
      }

      page.drawText(label, {
        x,
        y,
        size,
        font: fontRegular,
        color: rgb(0.2, 0.2, 0.24),
      });
    }
  });

  const bytes = await doc.save();
  const pages = extractPagesMeta(doc);
  const baseName = stripPdfExt(source.name);

  const actions: string[] = [];
  if (options.enablePageNumbers) actions.push("page numbers");
  if (options.enableWatermark) actions.push(`watermark "${options.watermarkText.trim()}"`);

  return {
    id: makeId(),
    filename: `${baseName}-stamped.pdf`,
    bytes,
    size: bytes.byteLength,
    pageCount: pages.length,
    pages,
    summary: `Applied ${actions.join(" + ")} to ${targetPages.length} page${targetPages.length === 1 ? "" : "s"}`,
  };
}

export function downloadPdfBytes(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes.slice().buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
