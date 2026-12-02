import { Eye, EyeOff, Lock } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { bindSectionActions } from '@/lib/view-models';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/section-card';
import { OptionsActionFeedback } from '@/components/options-action-feedback';
import { OptionsActionButtons, OptionsFormRenderer } from '@/components/options-form-renderer';
import { FieldRow } from '@/components/ui/field';

import type { OptionsPageState } from './use-options-page-state';

/** cloud 分区界面：只负责布局，状态与行为来自 useOptionsPageState。 */
export function CloudTab({ page }: { page: OptionsPageState }) {
  const {
    cloudFeedback,
    cloudSection,
    computedCloudFormSchema,
    draft,
    isDirty,
    isWebdavTestReady,
    onDraftChange,
    saveState,
    setShowEncryptionPassword,
    showEncryptionPassword,
    webdavTest,
  } = page;

  return (
<SectionCard>
  <div className="mb-4 text-base font-semibold text-foreground">{cloudSection.title}</div>
  <div className="space-y-4 text-sm">
    <OptionsFormRenderer
      settings={draft}
      schema={computedCloudFormSchema}
      onSettingsChange={onDraftChange}
    />
    <div className="mt-4 rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <div className="text-sm font-semibold text-foreground">启用加密</div>
          <div className="text-xs text-muted-foreground">云端数据将以 AES-256-GCM 加密后存储。</div>
        </div>
        <Switch
          checked={draft.webdav.encryptionEnabled === true}
          onCheckedChange={(checked) => onDraftChange({ ...draft, webdav: { ...draft.webdav, encryptionEnabled: checked } })}
          disabled={!draft.webdav.enabled}
        />
      </div>
      {draft.webdav.encryptionEnabled === true ? (
        <div className="mt-3 relative">
          <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9 pr-8"
            type={showEncryptionPassword ? 'text' : 'password'}
            placeholder="设置加密密码"
            value={draft.webdav.encryptionPassword ?? ''}
            onChange={(event) => onDraftChange({ ...draft, webdav: { ...draft.webdav, encryptionPassword: event.target.value } })}
            disabled={!draft.webdav.enabled}
          />
          <Button
            variant="ghost"
            size="sm"
            className="absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2 p-0 text-muted-foreground hover:text-foreground"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setShowEncryptionPassword(!showEncryptionPassword)}
            disabled={!draft.webdav.enabled}
          >
            {showEncryptionPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </Button>
        </div>
      ) : null}
    </div>

    <FieldRow className="items-center">
    <OptionsActionButtons
      actions={bindSectionActions(cloudSection.footerActions, {
        saveKey: 'saveCloud',
        saveState,
        isDirty,
        test: { key: 'testWebdav', state: webdavTest.state, ready: isWebdavTestReady },
      })}
    />
    </FieldRow>
    <OptionsActionFeedback message={cloudFeedback.message} toneClassName={cloudFeedback.toneClassName} />
  </div>
</SectionCard>
  );
}
