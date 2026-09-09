export type ReviewRuntimeCardState = {
  title: string;
  statusLabel: '运行中' | '已中断';
  progressLabel?: string | null;
  percent: number;
  summaryText?: string | null;
  summaryHighlight?: string | null;
};

export function buildRuntimeSummary(state: ReviewRuntimeCardState): string {
  if (state.summaryText && state.summaryHighlight) {
    return `${state.summaryText} · ${state.summaryHighlight}`;
  }
  return state.summaryText ?? state.summaryHighlight ?? '';
}
