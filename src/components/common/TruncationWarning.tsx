import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface TruncationWarningProps {
  /** Human readable names of the result sets that hit their query limit. */
  truncatedSets: string[];
}

/**
 * Shown when a Firestore subscription returned its full query limit, which
 * means older records in the selected range may be missing and totals or
 * CSV exports may under-report.
 */
export const TruncationWarning: React.FC<TruncationWarningProps> = ({
  truncatedSets,
}) => {
  if (truncatedSets.length === 0) return null;
  return (
    <div
      role="alert"
      className="rounded-2xl bg-amber-500/10 border border-amber-500/40 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-200"
    >
      <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
      <span>
        <strong>Results may be incomplete:</strong> {truncatedSets.join(', ')}{' '}
        hit the query limit for this date range, so older records may be
        missing. Totals, analytics, and CSV exports may under-report. Select
        a shorter date range for complete figures.
      </span>
    </div>
  );
};
