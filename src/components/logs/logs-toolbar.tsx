import type { ReactNode } from 'react';

export function LogsToolbar({
  search,
  filter,
  actions,
}: {
  search: ReactNode;
  filter: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center">
      <div className="min-w-0 flex-1">{search}</div>
      <div className="shrink-0">{filter}</div>
      <div className="flex shrink-0 items-center justify-end gap-2">{actions}</div>
    </div>
  );
}
