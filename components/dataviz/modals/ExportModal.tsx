"use client";

import { useDataViz } from "@/lib/dataviz-store";
import { useState } from "react";
import { useTheme } from "next-themes";
import {
  buildBrandedReport,
  computeKpisForTab,
  fetchAiExecutiveSummary,
  REPORT_TABS,
  type CapturedTab,
} from "@/lib/pdf-report";
import type { DashboardTab } from "@/lib/dataviz-types";

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type Fmt = "csv" | "json" | "pdf" | "png" | "report";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function ExportModal({ isOpen, onClose }: ExportModalProps) {
  const { filteredData, rawData, columns, fileName, filterState, currentTab, setCurrentTab } =
    useDataViz();
  const { resolvedTheme } = useTheme();
  const [fmt, setFmt] = useState<Fmt>("report");
  const [includeHeaders, setIncludeHeaders] = useState(true);
  const [includeAi, setIncludeAi] = useState(true);
  const [aiKey, setAiKey] = useState("");
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<string>("");

  if (!isOpen) return null;

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportCSV = () => {
    const cols = columns.all;
    const lines: string[] = [];
    if (includeHeaders) lines.push(cols.join(","));
    filteredData.forEach((row) => {
      lines.push(
        cols
          .map((c) => {
            const v = String(row[c] ?? "");
            return v.includes(",") || v.includes('"') || v.includes("\n")
              ? `"${v.replace(/"/g, '""')}"`
              : v;
          })
          .join(",")
      );
    });
    downloadBlob(
      new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" }),
      `${fileName || "export"}.csv`
    );
  };

  const exportJSON = () => {
    downloadBlob(
      new Blob([JSON.stringify(filteredData, null, 2)], { type: "application/json" }),
      `${fileName || "export"}.json`
    );
  };

  const findDashboard = (): HTMLElement | null =>
    (document.querySelector('[data-testid="timeline-dashboard"]') ||
      document.querySelector('[data-testid="explorer-dashboard"]') ||
      document.querySelector(".dashboard-content") ||
      document.querySelector("main")) as HTMLElement | null;

  const exportPNG = async () => {
    setExporting(true);
    try {
      const html2canvas = (await import("html2canvas")).default;
      const target = findDashboard();
      if (!target) throw new Error("Dashboard not found");
      const canvas = await html2canvas(target, {
        backgroundColor: resolvedTheme === "light" ? "#f8f9fc" : "#04050a",
        scale: 2,
        useCORS: true,
        logging: false,
      });
      canvas.toBlob((blob) => {
        if (!blob) return;
        downloadBlob(blob, `${fileName || "dashboard"}.png`);
        onClose();
      }, "image/png");
    } catch (e) {
      console.error("PNG export failed", e);
      alert("PNG export failed: " + (e instanceof Error ? e.message : String(e)));
    } finally {
      setExporting(false);
    }
  };

  const exportPDF = async () => {
    setExporting(true);
    try {
      const html2canvas = (await import("html2canvas")).default;
      const jsPDF = (await import("jspdf")).default;
      const target = findDashboard();
      if (!target) throw new Error("Dashboard not found");

      const canvas = await html2canvas(target, {
        backgroundColor: resolvedTheme === "light" ? "#f8f9fc" : "#04050a",
        scale: 2,
        useCORS: true,
        logging: false,
      });

      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const imgWidth = 297;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      let y = 0;
      const pageH = 210;
      while (y < imgHeight) {
        if (y > 0) pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, -y, imgWidth, imgHeight);
        y += pageH;
      }
      pdf.save(`${fileName || "dashboard"}.pdf`);
      onClose();
    } catch (e) {
      console.error("PDF export failed", e);
      alert("PDF export failed: " + (e instanceof Error ? e.message : String(e)));
    } finally {
      setExporting(false);
    }
  };

  const exportBrandedReport = async () => {
    setExporting(true);
    setProgress("Preparing report…");
    const originalTab = currentTab;
    try {
      const html2canvas = (await import("html2canvas")).default;
      const isLight = resolvedTheme === "light";
      const bg = isLight ? "#f8f9fc" : "#04050a";

      // 1. Capture each dashboard tab in order
      const captured: CapturedTab[] = [];
      for (let i = 0; i < REPORT_TABS.length; i++) {
        const t = REPORT_TABS[i];
        setProgress(`Capturing ${t.label} (${i + 1}/${REPORT_TABS.length})…`);
        setCurrentTab(t.id as DashboardTab);
        // wait for React render + chart animations
        await sleep(900);
        const target = findDashboard();
        if (!target) throw new Error("Dashboard root not found while capturing");

        // Hide the AI Oracle card if present (it's only visual filler in the report)
        const canvas = await html2canvas(target, {
          backgroundColor: bg,
          scale: 1.8,
          useCORS: true,
          logging: false,
          // limit huge captures for performance
          windowWidth: target.scrollWidth,
        });

        const kpis = computeKpisForTab(t.id as DashboardTab, filteredData, columns);

        captured.push({
          tab: t.id as DashboardTab,
          label: t.label,
          kpis,
          imgData: canvas.toDataURL("image/png"),
          imgW: canvas.width,
          imgH: canvas.height,
        });
      }

      // 2. Restore the originally active tab
      setCurrentTab(originalTab);

      // 3. AI Executive Summary (optional / best-effort)
      let aiSummary: string | null = null;
      if (includeAi) {
        setProgress("Generating AI executive summary…");
        try {
          aiSummary = await fetchAiExecutiveSummary(filteredData, columns, fileName, aiKey);
        } catch (err) {
          console.warn("AI summary failed; continuing without it:", err);
          aiSummary = `AI summary could not be generated: ${
            err instanceof Error ? err.message : String(err)
          }. Configure GEMINI_API_KEY in your environment or paste a key in the AI panel to enable this section.`;
        }
      }

      // 4. Build the PDF
      setProgress("Assembling branded PDF…");
      const pdf = buildBrandedReport({
        fileName: fileName || "dataset",
        rowCount: filteredData.length,
        totalRows: rawData.length,
        columnCount: columns.all.length,
        filters: filterState,
        isLight,
        aiSummary,
        tabs: captured,
      });

      const safeName = (fileName || "dataviz_report").replace(/\.[^.]+$/, "");
      pdf.save(`${safeName}_report.pdf`);
      setProgress("Done");
      onClose();
    } catch (e) {
      console.error("Branded report failed", e);
      alert("Branded report failed: " + (e instanceof Error ? e.message : String(e)));
    } finally {
      // Always try to restore tab
      try {
        setCurrentTab(originalTab);
      } catch {}
      setExporting(false);
      setProgress("");
    }
  };

  const handleExport = async () => {
    if (fmt === "csv") {
      exportCSV();
      onClose();
    } else if (fmt === "json") {
      exportJSON();
      onClose();
    } else if (fmt === "png") {
      await exportPNG();
    } else if (fmt === "pdf") {
      await exportPDF();
    } else if (fmt === "report") {
      await exportBrandedReport();
    }
  };

  return (
    <div
      data-testid="export-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-2 sm:p-4"
      onClick={(e) => e.target === e.currentTarget && !exporting && onClose()}
    >
      <div className="bg-[var(--surface)] border border-[var(--border-2)] rounded-2xl w-full max-w-md max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl dv-modal">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold text-[var(--foreground)]">Export</h2>
          <button
            data-testid="export-close"
            onClick={onClose}
            disabled={exporting}
            className="text-[var(--foreground-dim)] hover:text-[var(--foreground)] transition-colors disabled:opacity-40"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm text-[var(--foreground-muted)] mb-3">
              Export Format
            </label>
            <div className="grid grid-cols-5 gap-2">
              {(["csv", "json", "png", "pdf", "report"] as const).map((f) => (
                <button
                  key={f}
                  data-testid={`export-fmt-${f}`}
                  onClick={() => setFmt(f)}
                  disabled={exporting}
                  className={`px-2 py-3 rounded-lg border text-[10px] font-semibold tracking-wider uppercase transition-colors disabled:opacity-50 ${
                    fmt === f
                      ? "bg-[#7c3aed] border-[#7c3aed] text-white"
                      : "bg-[var(--surface-2)] border-[var(--border-2)] text-[var(--foreground-muted)] hover:border-[var(--border-3)]"
                  }`}
                >
                  {f === "report" ? "Report" : f}
                </button>
              ))}
            </div>
          </div>

          {(fmt === "csv" || fmt === "json") && (
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="includeHeaders"
                checked={includeHeaders}
                onChange={(e) => setIncludeHeaders(e.target.checked)}
                className="w-4 h-4 rounded border-gray-600 bg-gray-700"
              />
              <label htmlFor="includeHeaders" className="text-sm text-[var(--foreground-muted)]">
                Include column headers
              </label>
            </div>
          )}

          {fmt === "report" && (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="includeAi"
                  data-testid="report-include-ai"
                  checked={includeAi}
                  onChange={(e) => setIncludeAi(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-600 bg-gray-700"
                />
                <label htmlFor="includeAi" className="text-sm text-[var(--foreground-muted)]">
                  Include AI Executive Summary (Gemini)
                </label>
              </div>
              {includeAi && (
                <input
                  type="password"
                  data-testid="report-ai-key"
                  placeholder="Optional Gemini API key (uses server key if empty)"
                  value={aiKey}
                  onChange={(e) => setAiKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--surface-2)] border border-[var(--border-2)] text-sm text-[var(--foreground)] placeholder-[var(--foreground-dim)] focus:outline-none focus:border-[#7c3aed]"
                />
              )}
            </div>
          )}

          <div className="p-3 bg-[var(--surface-2)]/60 rounded-lg text-sm text-[var(--foreground-muted)]">
            {fmt === "csv" || fmt === "json"
              ? `Exporting ${filteredData.length.toLocaleString()} rows × ${columns.all.length} columns`
              : fmt === "png"
              ? "Captures the active dashboard view as a high-res PNG image."
              : fmt === "pdf"
              ? "Captures the active dashboard view as a multi-page PDF."
              : "Generates a branded multi-page report: Cover · TOC · AI Summary · all 9 dashboards with KPI boxes. Theme follows the current light/dark toggle."}
          </div>

          {exporting && progress && (
            <div
              data-testid="export-progress"
              className="p-3 bg-[#7c3aed]/10 border border-[#7c3aed]/30 rounded-lg text-sm text-[#a78bfa] flex items-center gap-2"
            >
              <span className="w-3 h-3 rounded-full bg-[#7c3aed] animate-pulse" />
              {progress}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4">
            <button
              onClick={onClose}
              disabled={exporting}
              className="px-4 py-2 text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              data-testid="export-confirm"
              onClick={handleExport}
              disabled={exporting}
              className="px-6 py-2 bg-[#7c3aed] text-white rounded-lg hover:bg-[#6d28d9] transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {exporting ? "Exporting…" : fmt === "report" ? "Generate Report" : "Export"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
