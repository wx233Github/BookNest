import { ArrowLeft, ChevronRight, Inbox, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { AutoOrganizeFolderOption, AutoOrganizeRecentFolder, AutoOrganizeSuggestion } from '@/core/types/auto-organize';
import { closeCurrentPage } from '@/lib/page-navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

type Props = {
  suggestions: AutoOrganizeSuggestion[];
  recentFolder: AutoOrganizeRecentFolder | null;
  folderOptions: AutoOrganizeFolderOption[];
  loading: string | null;
  onSelectSuggestion: (suggestionId: string) => void;
  onSelectFolder: (payload: { suggestionId: string; parentId: string; parentPath: string }) => void;
  onTitleChange: (payload: { suggestionId: string; title: string }) => void;
  onApply: (suggestionId: string) => void;
  onDismiss: (suggestionId: string) => void;
};

const normalizeReason = (reason: string) => {
  if (reason.startsWith('AI 请求失败') || reason.startsWith('自动整理分析超时')) {
    return '这次书签整理失败，请手动选目录。';
  }

  if (reason.includes('默认目录')) {
    return '已为你准备一个可手动调整的目录。';
  }

  return reason;
};

const shouldConfirmFolder = (path: string) => !path || path === '未命名文件夹' || path === '根目录';

export function AutoOrganizePage({
  suggestions,
  recentFolder,
  folderOptions,
  loading,
  onSelectSuggestion,
  onSelectFolder,
  onTitleChange,
  onApply,
  onDismiss,
}: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [folderQuery, setFolderQuery] = useState('');
  const [selectedSuggestionId, setSelectedSuggestionId] = useState<string | null>(suggestions[0]?.id ?? null);

  useEffect(() => {
    if (!suggestions.length) {
      setSelectedSuggestionId(null);
      return;
    }

    if (selectedSuggestionId && suggestions.some((item) => item.id === selectedSuggestionId)) {
      return;
    }

    setSelectedSuggestionId(suggestions[0].id);
  }, [selectedSuggestionId, suggestions]);

  useEffect(() => {
    setPickerOpen(false);
    setFolderQuery('');
  }, [selectedSuggestionId]);

  const activeSuggestion = suggestions.find((item) => item.id === selectedSuggestionId) ?? suggestions[0] ?? null;
  const selectedPath = activeSuggestion?.manualParentPath || activeSuggestion?.suggestedParentPath || '';
  const selectedTitle = activeSuggestion?.manualTitle || activeSuggestion?.suggestedTitle || activeSuggestion?.bookmarkTitle || '';
  const needsFolderSelection = shouldConfirmFolder(selectedPath);
  const displayPath = needsFolderSelection ? '请先选择目录' : selectedPath;
  const displayReasons = (activeSuggestion?.reasons.map(normalizeReason) ?? []).slice(0, 2);
  const selectedFolderId = activeSuggestion?.manualParentId || activeSuggestion?.suggestedParentId || '';
  const hasMultipleSuggestions = suggestions.length > 1;

  const closeInboxPage = async () => {
    if (typeof window === 'undefined') {
      return;
    }

    await closeCurrentPage({
      browserTabs: globalThis.browser?.tabs,
      chromeTabs: globalThis.chrome?.tabs,
      windowObject: window,
    });
  };

  const normalizedFolderQuery = folderQuery.trim().toLowerCase();
  const filteredFolderOptions = useMemo(() => {
    const selectableFolders = folderOptions.filter((option) => option.path !== '根目录' && option.title !== '根目录');

    if (!normalizedFolderQuery) {
      return selectableFolders;
    }

    return selectableFolders.filter((option) => {
      const title = option.title.toLowerCase();
      const path = option.path.toLowerCase();
      return title.includes(normalizedFolderQuery) || path.includes(normalizedFolderQuery);
    });
  }, [folderOptions, normalizedFolderQuery]);

  if (!activeSuggestion) {
    return (
      <div className="min-h-screen bg-background px-4 py-3 text-foreground">
        <div className="mx-auto max-w-[392px] space-y-2.5">
          <div className="px-1">
            <div className="text-lg font-semibold text-foreground">书签箱</div>
          </div>
          <Card className="rounded-2xl border border-border/80 shadow-sm">
            <CardContent className="space-y-4 p-4 text-center">
              <div className="space-y-2">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/6 text-primary/90">
                  <Inbox className="h-7 w-7" />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xl font-semibold text-foreground">书签箱是空的</div>
              </div>

              <Button onClick={closeInboxPage} className="h-10 w-full rounded-xl text-sm">
                <ArrowLeft className="h-4 w-4" /> 关闭书签箱
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background px-4 py-4 text-foreground">
      <div className="mx-auto max-w-[392px] space-y-3">
        <div className="px-1">
          <div className="text-lg font-semibold text-foreground">书签箱</div>
        </div>
        <Card className="rounded-3xl border border-border/80 bg-card shadow-sm">
          <CardContent className="space-y-4 p-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="text-lg font-semibold text-foreground">书签箱</div>
                <div className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                  {suggestions.length} 条待处理
                </div>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {suggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === selectedSuggestionId) {
                        return;
                      }
                      setSelectedSuggestionId(item.id);
                      onSelectSuggestion(item.id);
                    }}
                    className={item.id === activeSuggestion.id
                      ? 'min-w-[168px] rounded-2xl bg-primary px-3 py-2.5 text-left text-primary-foreground shadow-sm'
                      : 'min-w-[168px] rounded-2xl bg-muted/55 px-3 py-2.5 text-left text-foreground'}
                  >
                    <div className="truncate text-sm font-semibold">{item.bookmarkTitle}</div>
                    <div className="mt-1 text-[11px] opacity-80">{shouldConfirmFolder(item.manualParentPath || item.suggestedParentPath || '') ? '待选目录' : '已选目录'}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 rounded-2xl bg-muted/35 p-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">目标目录</div>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className={needsFolderSelection
                    ? 'flex w-full items-center justify-between rounded-2xl bg-primary/8 px-4 py-3 text-left text-primary'
                    : 'flex w-full items-center justify-between rounded-2xl bg-background px-4 py-3 text-left text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]'}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-base font-semibold">{displayPath}</div>
                    <div className="mt-1 text-xs text-muted-foreground">点击选择目录</div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0" />
                </button>
              </div>
            </div>

            {displayReasons.length > 0 && (
              <div className="rounded-2xl bg-muted/25 px-3 py-3">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <Sparkles className="h-4 w-4 text-warning" />
                  AI 分析
                </div>
                <div className="mt-3 space-y-2 text-sm text-muted-foreground">
                  {displayReasons.map((reason, index) => (
                    <div key={`${reason}-${index}`} className="rounded-xl bg-background/60 px-3 py-2">
                      {reason}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-semibold text-muted-foreground">
                建议标题
                {selectedTitle !== activeSuggestion.bookmarkTitle && (
                  <span className="ml-2 font-normal text-primary">（已修改）</span>
                )}
              </div>
              <Input value={selectedTitle} onChange={(event) => onTitleChange({ suggestionId: activeSuggestion.id, title: event.target.value })} placeholder="输入建议标题" disabled={Boolean(loading)} />
              {selectedTitle !== activeSuggestion.bookmarkTitle && (
                <div className="text-xs text-muted-foreground">
                  原标题：{activeSuggestion.bookmarkTitle}
                </div>
              )}
            </div>

            {pickerOpen ? (
              <div className="fixed inset-0 z-50">
                <button
                  type="button"
                  aria-label="关闭目录抽屉"
                  className="absolute inset-0 bg-background/70 backdrop-blur-sm"
                  onClick={() => setPickerOpen(false)}
                />
                <div className="absolute inset-x-0 bottom-0 flex h-[78dvh] max-h-[78dvh] flex-col rounded-t-3xl border-x-0 border-b-0 border-t border-border bg-card px-0 pb-5 pt-3 shadow-2xl">
                  <div className="mx-auto h-1.5 w-12 rounded-full bg-muted" />
                  <div className="px-5 pt-2 text-center">
                    <div className="text-lg font-semibold text-foreground">选择目录</div>
                  </div>
                  <div className="mt-3 px-4">
                    <Input
                      value={folderQuery}
                      onChange={(event) => setFolderQuery(event.target.value)}
                      placeholder="搜索目录"
                      disabled={Boolean(loading)}
                    />
                  </div>
                  <div className="mt-3 flex-1 overflow-y-auto px-4">
                    <div className="space-y-1 pb-2">
                      {recentFolder && recentFolder.path !== '根目录' ? (
                        <div className="pb-2">
                          <div className="px-1 pb-2 text-xs font-semibold tracking-[0.16em] text-muted-foreground">最近选择</div>
                          <button
                            type="button"
                              onClick={() => {
                              onSelectFolder({ suggestionId: activeSuggestion.id, parentId: recentFolder.id, parentPath: recentFolder.path });
                              setPickerOpen(false);
                            }}
                            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-muted/45"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-base font-semibold text-foreground">{recentFolder.title}</div>
                              <div className="mt-1 truncate text-xs text-muted-foreground">{recentFolder.path}</div>
                            </div>
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                          </button>
                        </div>
                      ) : null}
                      <div className="px-1 pb-2 text-xs font-semibold tracking-[0.16em] text-muted-foreground">全部目录</div>
                      <div className="divide-y divide-border/70">
                        {filteredFolderOptions.map((option) => {
                          const selected = option.id === selectedFolderId;
                          const segments = option.path.split('/').filter(Boolean);
                          const leaf = segments[segments.length - 1] || option.title || option.path;
                          const parentPath = segments.slice(0, -1).join(' / ');

                          return (
                            <button
                              key={option.id}
                              type="button"
                              onClick={() => {
                                onSelectFolder({ suggestionId: activeSuggestion.id, parentId: option.id, parentPath: option.path });
                                setPickerOpen(false);
                              }}
                              className={selected
                                ? 'flex w-full items-center gap-3 rounded-xl bg-primary/8 px-3 py-3 text-left'
                                : 'flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-muted/45'}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-base font-semibold text-foreground">{leaf}</div>
                                <div className="mt-1 truncate text-xs text-muted-foreground">{parentPath || '根目录'}</div>
                              </div>
                              <ChevronRight className={selected ? 'h-4 w-4 text-primary' : 'h-4 w-4 text-muted-foreground'} />
                            </button>
                          );
                        })}
                      </div>
                      {filteredFolderOptions.length === 0 ? (
                        <div className="px-3 py-6 text-center text-sm text-muted-foreground">没有找到匹配的目录</div>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="sticky bottom-0 grid grid-cols-2 gap-3 bg-card pt-1">
              <Button variant="outline" onClick={() => onDismiss(activeSuggestion.id)} disabled={Boolean(loading)}>
                取消
              </Button>
              <Button onClick={() => onApply(activeSuggestion.id)} disabled={Boolean(loading) || needsFolderSelection}>
                {hasMultipleSuggestions ? '确认并下一条' : '确认'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
