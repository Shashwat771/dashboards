"use client";

import { useDataViz } from "@/lib/dataviz-store";
import { useEffect, useState } from "react";
import { Topbar } from "./Topbar";
import { TabsBar } from "./TabsBar";
import { FilterStrip } from "./FilterStrip";
import { SummaryDashboard } from "./dashboards/SummaryDashboard";
import { OverviewDashboard } from "./dashboards/OverviewDashboard";
import { TrendsDashboard } from "./dashboards/TrendsDashboard";
import { SegmentsDashboard } from "./dashboards/SegmentsDashboard";
import { StatisticsDashboard } from "./dashboards/StatisticsDashboard";
import { CorrelationsDashboard } from "./dashboards/CorrelationsDashboard";
import { RankingsDashboard } from "./dashboards/RankingsDashboard";
import { ExplorerDashboard } from "./dashboards/ExplorerDashboard";
import { TimelineDashboard } from "./dashboards/TimelineDashboard";
import { CustomViewsDashboard } from "./dashboards/CustomViewsDashboard";
import { AiStudioDashboard } from "./dashboards/AiStudioDashboard";
import { FormulaModal } from "./modals/FormulaModal";
import { ExportModal } from "./modals/ExportModal";
import { AiPanel } from "./AiPanel";
import { AiReportModal } from "./AiReportModal";
import { CommandPalette } from "./CommandPalette";

export function Dashboard() {
  const { rawData, currentTab } = useDataViz();
  const [isFormulaModalOpen, setIsFormulaModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isAiPanelOpen, setIsAiPanelOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);

  /* Global Cmd+K / Ctrl+K → open command palette */
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && (e.key === 'k' || e.key === 'K')) {
        // Don't hijack if user is typing in textarea/contenteditable
        if (target && (target.tagName === 'TEXTAREA' || target.isContentEditable)) {
          return;
        }
        e.preventDefault();
        setIsPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const [geminiApiKey, setGeminiApiKeyRaw] = useState<string>('');
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = window.localStorage.getItem('GEMINI_API_KEY') || '';
    if (saved) setGeminiApiKeyRaw(saved);
  }, []);
  const setGeminiApiKey = (k: string) => {
    setGeminiApiKeyRaw(k);
    if (typeof window !== 'undefined') {
      try {
        if (k && k.trim()) window.localStorage.setItem('GEMINI_API_KEY', k.trim());
        else window.localStorage.removeItem('GEMINI_API_KEY');
      } catch { /* localStorage unavailable */ }
    }
  };

  const renderDashboard = () => {
    switch (currentTab) {
      case "summary":       return <SummaryDashboard />;
      case "overview":      return <OverviewDashboard />;
      case "trends":        return <TrendsDashboard />;
      case "segments":      return <SegmentsDashboard />;
      case "statistics":    return <StatisticsDashboard />;
      case "correlations":  return <CorrelationsDashboard />;
      case "rankings":      return <RankingsDashboard />;
      case "explorer":      return <ExplorerDashboard />;
      case "timeline":      return <TimelineDashboard />;
      case "custom-views":  return <CustomViewsDashboard onOpenAi={() => setIsAiPanelOpen(true)} />;
      case "ai-studio":     return <AiStudioDashboard />;
      default:              return <SummaryDashboard />;
    }
  };

  return (
    <div
      data-testid="dashboard-shell"
      className="aurora-bg min-h-screen relative text-[var(--aurora-ink)]"
    >
      {/* Topbar */}
      <Topbar
        onOpenFormula={() => setIsFormulaModalOpen(true)}
        onOpenExport={() => setIsExportModalOpen(true)}
        onOpenAi={() => setIsAiPanelOpen(true)}
        onOpenReport={() => setIsReportModalOpen(true)}
        onOpenPalette={() => setIsPaletteOpen(true)}
      />

      {/* Tabs */}
      <TabsBar />

      {/* Filter Strip */}
      <FilterStrip />

      {/* Main Content */}
      <main className="px-[var(--px)] py-4 sm:py-6 pb-28 sm:pb-24">
        <div className="max-w-[1800px] mx-auto">{renderDashboard()}</div>
      </main>

      {/* Mobile-first floating AI button */}
      <button
        data-testid="fab-ai-button"
        onClick={() => setIsAiPanelOpen(true)}
        aria-label="Open AI Assistant"
        className="fab-ai"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2 L13.8 8.2 L20 10 L13.8 11.8 L12 18 L10.2 11.8 L4 10 L10.2 8.2 Z" />
          <circle cx="19" cy="5" r="1.5" />
          <circle cx="5" cy="19" r="1.5" />
        </svg>
      </button>

      {/* Status Footer — slim aurora bar (compact on mobile) */}
      <footer
        data-testid="dashboard-footer"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--aurora-line)] bg-[var(--aurora-card-strong)] backdrop-blur-xl px-[var(--px)] py-[8px] sm:py-[10px]"
      >
        <div className="flex items-center justify-between max-w-[1800px] mx-auto gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 overflow-x-auto scrollbar-none flex-nowrap">
            <span className="aurora-chip flex-shrink-0" style={{ background: 'rgba(16,185,129,0.12)', borderColor: 'rgba(16,185,129,0.35)', color: '#10b981' }}>
              <span className="w-[6px] h-[6px] rounded-full bg-[#10b981] aurora-pulse-dot" />
              LIVE
            </span>
            <span className="aurora-chip flex-shrink-0">
              Rows <strong className="ml-1.5 text-[var(--aurora-ink)] font-bold">{rawData.length.toLocaleString()}</strong>
            </span>
            <span className="aurora-chip flex-shrink-0" style={{ background: 'rgba(99,102,241,0.10)', borderColor: 'rgba(99,102,241,0.30)', color: '#6366f1' }}>
              <strong className="font-bold">{currentTab}</strong>
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
            <span className="font-jb text-[10px] uppercase tracking-[0.18em] text-[var(--aurora-mute)]">
              DataViz Studio · v10 Aurora
            </span>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <FormulaModal isOpen={isFormulaModalOpen} onClose={() => setIsFormulaModalOpen(false)} />
      <ExportModal isOpen={isExportModalOpen} onClose={() => setIsExportModalOpen(false)} />
      <AiPanel isOpen={isAiPanelOpen} onClose={() => setIsAiPanelOpen(false)} apiKey={geminiApiKey} onApiKeyChange={setGeminiApiKey} />
      <AiReportModal isOpen={isReportModalOpen} onClose={() => setIsReportModalOpen(false)} apiKey={geminiApiKey} onApiKeyChange={setGeminiApiKey} />

      {/* Command Palette (⌘K / Ctrl+K) */}
      <CommandPalette
        open={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        onOpenAi={() => setIsAiPanelOpen(true)}
        onOpenReport={() => setIsReportModalOpen(true)}
        onOpenFormula={() => setIsFormulaModalOpen(true)}
        onOpenExport={() => setIsExportModalOpen(true)}
      />
    </div>
  );
}
