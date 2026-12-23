export interface SummaryModelView {
  id: string;
  label: string;
  unavailable?: string;
}

export interface SummaryFamily {
  id: string;
  label: string;
  processor: string;
  models: SummaryModelView[];
}

export interface SummaryCatalog {
  families: SummaryFamily[];
  suggestedModel: string;
}

export const summaryLimits = { textLength: 16000, bodyBytes: 100 * 1024, timeoutMs: 90_000 };
