import { Eye, EyeOff, Lock } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { bindSectionActions, groupOptionsFormRows } from '@/lib/view-models';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/section-card';
import { OptionsActionFeedback } from '@/components/options-action-feedback';
import { OptionsActionButtons, OptionsFormRenderer } from '@/components/options-form-renderer';
import { optionsCloudFieldMeta } from '@/lib/app-config';
import type { OptionsFormRowSchema } from '@/lib/app-config';

import type { OptionsPageState } from './use-options-page-state';

/** 卡片内的小标题：比字段标签高一级，比页头低一级 */
const sectionLabelClassName = 'mb-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground';

/** cloud 分区界面：只负责布局，状态与行为来自 useOptionsPageState。 */
export function CloudTab({ page }: { page: OptionsPageState }) {
  const {
    cloudFeedback,
    cloudSection,
    computedCloudFormSchema,
    draft,
    isWebdavTestReady,
    onDraftChange,
    setShowEncryptionPassword,
    showEncryptionPassword,
    webdavTest,
  } = page;

  // 连接类字段固定在第一张卡；其余按 schema 顺序渲染，依赖块夹在它依赖的开关后面
  const connectionRows = computedCloudFormSchema.filter((row) => (row.section ?? 'connection') === 'connection');
  const automationGroups = groupOptionsFormRows(
    computedCloudFormSchema.filter((row) => (row.section ?? 'connection') !== 'connection')
  );

  // 行间距由外层统一给：表单渲染器本身不带纵向间距，缺了会挤成一坨
  const renderRows = (rows: ReadonlyArray<OptionsFormRowSchema>) => (
    <div className="space-y-4 text-sm">
      <OptionsFormRenderer settings={draft} schema={rows} onSettingsChange={onDraftChange} />
    </div>
  );

  return (
    // 宽屏并排、窄屏堆叠：单张卡在桌面 900px 宽里会大半留白
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <SectionCard>
        <p className={sectionLabelClassName}>{optionsCloudFieldMeta.connectionSectionTitle}</p>
        {renderRows(connectionRows)}

        <div className="mt-4 rounded-lg border border-border bg-card p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-sm font-semibold text-foreground">启用加密</div>
              <div className="text-xs text-muted-foreground">云端数据将以 AES-256-GCM 加密后存储。</div>
            </div>
            <Switch
              className="mt-0.5 shrink-0"
              checked={draft.webdav.encryptionEnabled === true}
              onCheckedChange={(checked) => onDraftChange({ ...draft, webdav: { ...draft.webdav, encryptionEnabled: checked } })}
              disabled={!draft.webdav.enabled}
            />
          </div>
          {draft.webdav.encryptionEnabled === true ? (
            <div className="relative mt-3">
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

        <div className="mt-4">
          <OptionsActionButtons
            actions={bindSectionActions(cloudSection.footerActions, {
              test: { key: 'testWebdav', state: webdavTest.state, ready: isWebdavTestReady },
            }).map((action) => ({ ...action, className: 'h-9 w-full' }))}
          />
          {/* 测的是草稿值：说清楚，否则会以为「测通了就等于配好了」 */}
          <p className="mt-1.5 text-xs text-muted-foreground">测的是当前填写的值，不需要先保存。</p>
        </div>
        <OptionsActionFeedback message={cloudFeedback.message} toneClassName={cloudFeedback.toneClassName} className="mt-2" />
      </SectionCard>

      <SectionCard>
        <p className={sectionLabelClassName}>{optionsCloudFieldMeta.automationSectionTitle}</p>
        {automationGroups.map((group) => {
          const key = group.rows.map((row) => (row.kind === 'field' ? row.field.path : row.fields.map((f) => f.path).join('-'))).join('-');
          if (group.section !== 'dependent') {
            return <div key={key}>{renderRows(group.rows)}</div>;
          }

          // 依赖块：缩进到开关文字的位置，并写明它依赖谁
          return (
            <div key={key} className="ml-12 mt-3 border-l-2 border-border pl-3">
              <p className="mb-2 text-[11px] font-bold tracking-wide text-[hsl(var(--warning))]">
                {optionsCloudFieldMeta.dependentBlockLabel}
              </p>
              {renderRows(group.rows)}
            </div>
          );
        })}
      </SectionCard>
    </div>
  );
}
