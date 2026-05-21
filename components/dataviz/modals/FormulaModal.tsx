"use client";

import { useDataViz } from "@/lib/dataviz-store";
import { useState } from "react";

interface FormulaModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function FormulaModal({ isOpen, onClose }: FormulaModalProps) {
  const { columns, addCustomColumn, customColumns } = useDataViz();
  const numericColumns = columns.num;
  const [formulaName, setFormulaName] = useState("");
  const [formulaExpression, setFormulaExpression] = useState("");
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleSubmit = () => {
    setError("");

    if (!formulaName.trim()) {
      setError("Please enter a formula name");
      return;
    }

    if (!formulaExpression.trim()) {
      setError("Please enter a formula expression");
      return;
    }

    // Validate expression contains valid column references
    const columnPattern = /\[([^\]]+)\]/g;
    const matches = formulaExpression.match(columnPattern);
    if (matches) {
      for (const match of matches) {
        const colName = match.slice(1, -1);
        if (!numericColumns.includes(colName)) {
          setError(`Invalid column reference: ${colName}`);
          return;
        }
      }
    }

    // Strip [brackets] from column references to match store's eval format
    const cleanExpression = formulaExpression.replace(/\[([^\]]+)\]/g, '$1')

    addCustomColumn(formulaName, cleanExpression)

    setFormulaName("");
    setFormulaExpression("");
    onClose();
  };

  const insertColumn = (col: string) => {
    setFormulaExpression((prev) => prev + `[${col}]`);
  };

  const insertOperator = (op: string) => {
    setFormulaExpression((prev) => prev + ` ${op} `);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-[#0d0f17] border border-[rgba(255,255,255,0.1)] rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl dv-modal">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold text-white">Formula Builder</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-4">
          {/* Formula Name */}
          <div>
            <label className="block text-sm text-gray-400 mb-2">Formula Name</label>
            <input
              type="text"
              value={formulaName}
              onChange={(e) => setFormulaName(e.target.value)}
              placeholder="e.g., Profit Margin"
              className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-4 py-3 text-white placeholder:text-gray-500 focus:border-[#7c3aed] focus:outline-none"
            />
          </div>

          {/* Expression Input */}
          <div>
            <label className="block text-sm text-gray-400 mb-2">Expression</label>
            <textarea
              value={formulaExpression}
              onChange={(e) => setFormulaExpression(e.target.value)}
              placeholder="e.g., [Revenue] - [Cost]"
              rows={3}
              className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-4 py-3 text-white placeholder:text-gray-500 focus:border-[#7c3aed] focus:outline-none font-mono text-sm"
            />
          </div>

          {/* Column Buttons */}
          <div>
            <label className="block text-sm text-gray-400 mb-2">Insert Column</label>
            <div className="flex flex-wrap gap-2">
              {numericColumns.slice(0, 10).map((col) => (
                <button
                  key={col}
                  onClick={() => insertColumn(col)}
                  className="px-3 py-1.5 text-xs bg-[rgba(124,58,237,0.2)] text-[#a78bfa] rounded-lg hover:bg-[rgba(124,58,237,0.3)] transition-colors"
                >
                  {col}
                </button>
              ))}
            </div>
          </div>

          {/* Operator Buttons */}
          <div>
            <label className="block text-sm text-gray-400 mb-2">Insert Operator</label>
            <div className="flex flex-wrap gap-2">
              {["+", "-", "*", "/", "(", ")", "Math.abs", "Math.sqrt", "Math.pow"].map((op) => (
                <button
                  key={op}
                  onClick={() => insertOperator(op)}
                  className="px-3 py-1.5 text-xs bg-[rgba(255,255,255,0.05)] text-gray-300 rounded-lg hover:bg-[rgba(255,255,255,0.1)] transition-colors font-mono"
                >
                  {op}
                </button>
              ))}
            </div>
          </div>

          {/* Existing Formulas */}
          {customColumns.length > 0 && (
            <div>
              <label className="block text-sm text-gray-400 mb-2">Existing Formulas</label>
              <div className="space-y-2 max-h-32 overflow-y-auto">
                {customColumns.map((f, i) => (
                  <div key={i} className="flex items-center justify-between px-3 py-2 bg-[rgba(255,255,255,0.02)] rounded-lg">
                    <span className="text-sm text-white">{f.name}</span>
                    <span className="text-xs text-gray-500 font-mono">{f.formula}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Error */}
          {error && <div className="text-red-400 text-sm">{error}</div>}

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-4">
            <button onClick={onClose} className="px-4 py-2 text-gray-400 hover:text-white transition-colors">
              Cancel
            </button>
            <button onClick={handleSubmit} className="px-6 py-2 bg-[#7c3aed] text-white rounded-lg hover:bg-[#6d28d9] transition-colors">
              Create Formula
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
