import { describe, expect, it } from "vitest";
import {
  createSamplePdf,
  extractPages,
  inspectPdfBytes,
  mergePdfs,
  parsePageSelection,
  rotatePages,
  stampPdf,
} from "../src/pdfEngine.js";

describe("pdfEngine", () => {
  it("generates sample PDFs and parses page selections", async () => {
    const sample1 = await createSamplePdf(1);
    const sample2 = await createSamplePdf(2);
    expect(sample1.pageCount).toBeGreaterThanOrEqual(2);
    expect(sample2.pageCount).toBeGreaterThanOrEqual(2);
    expect(parsePageSelection("1-2, 2", sample1.pageCount)).toEqual([1, 2]);
  });

  it("merges, extracts, rotates, and stamps real PDF bytes", async () => {
    const sample1 = await createSamplePdf(1);
    const sample2 = await createSamplePdf(2);

    const merged = await mergePdfs([sample1, sample2], "combined");
    expect(merged.filename).toBe("combined.pdf");
    expect(merged.pageCount).toBe(sample1.pageCount + sample2.pageCount);

    const loadedMerged = await inspectPdfBytes(merged.filename, merged.bytes);
    expect(loadedMerged.pageCount).toBe(merged.pageCount);

    const [extracted] = await extractPages(loadedMerged, "selection", "1,3");
    expect(extracted.pageCount).toBe(2);

    const rotated = await rotatePages(loadedMerged, 90, "selection", "2");
    expect(rotated.pages[0].rotation).toBe(0);
    expect(rotated.pages[1].rotation).toBe(90);

    const stamped = await stampPdf(loadedMerged, {
      enablePageNumbers: true,
      pageNumberFormat: "page_of",
      pageNumberPosition: "bottom-center",
      pageNumberSize: 11,
      enableWatermark: true,
      watermarkText: "CONFIDENTIAL",
      watermarkOpacity: 0.25,
      watermarkLayout: "diagonal",
      scope: "all",
      selectionExpr: "",
    });
    expect(stamped.pageCount).toBe(loadedMerged.pageCount);
    expect(stamped.size).toBeGreaterThan(loadedMerged.size);
  });

  it("rejects malformed PDF bytes cleanly", async () => {
    await expect(inspectPdfBytes("broken.pdf", new TextEncoder().encode("not a pdf"))).rejects.toThrow();
  });
});
