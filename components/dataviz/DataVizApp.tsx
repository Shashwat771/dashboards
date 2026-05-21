"use client";

import { DataVizProvider, useDataViz } from "@/lib/dataviz-store";
import { LandingPage } from "./LandingPage";
import { LoadingScreen } from "./LoadingScreen";
import { Dashboard } from "./Dashboard";

function DataVizContent() {
  const { filteredData, isLoading } = useDataViz();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (filteredData.length === 0) {
    return <LandingPage />;
  }

  return <Dashboard />;
}

export function DataVizApp() {
  return (
    <DataVizProvider>
      <DataVizContent />
    </DataVizProvider>
  );
}
