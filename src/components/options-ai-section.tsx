import { RotateCcw } from 'lucide-react';

import { optionsAiFieldMeta } from '@/lib/app-config';
import type { OptionsActionSchema, OptionsFormRowSchema } from '@/lib/app-config';
import type { SettingsData } from '@/lib/dashboard-types';
import type { AIProvider, AIProviderProfile } from '@/core/types/settings';
import type { OptionsFieldPath } from '@/lib/app-config';
import { updateAiProfile } from '@/lib/ai-settings';
import { getOptionsSaveFeedback, getOptionsTestFeedbackTone } from '@/lib/view-models';
import { cn } from '@/lib/utils';
import { OptionsActionButtons, OptionsFormRenderer } from '@/components/options-form-renderer';
import { Badge } from '@/components/ui/badge';
import { Field, FieldDescription, FieldLabel, FieldRow } from '@/components/ui/field';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type AiTestState = { state: 'idle' | 'testing' | 'success' | 'error' | 'stale'; message: string };
type AiFeedback = { tone: 'success' | 'error' | 'info'; message: string } | null;

type ProviderMeta = {
  supported: boolean;
};

export function OptionsAiSection({
  title,
  settings,
  schema,
  onSettingsChange,
  getFieldValue,
  onFieldChange,
  activeProvider,
  activeProfile,
  draft,
  selectedAiProvider,
  providerMeta,
  footerActions,
  aiTest,
  saveState,
  isAiTestReady,
  hasAiPendingChanges,
  shouldShowUndoAiChanges,
  onUndoAiChanges,
  aiFeedback,
  onTestAi,
  onSave,
}: {
  title: string;
  settings: SettingsData;
  schema: ReadonlyArray<OptionsFormRowSchema>;
  onSettingsChange: (nextSettings: SettingsData) => void;
  getFieldValue: (settings: SettingsData, path: OptionsFieldPath) => string | number | boolean | null | undefined;
  onFieldChange: (path: OptionsFieldPath, value: string | boolean) => void;
  activeProvider: AIProvider;
  activeProfile: AIProviderProfile;
  draft: SettingsData;
  selectedAiProvider: AIProvider;
  providerMeta: ProviderMeta;
  footerActions: ReadonlyArray<OptionsActionSchema & { onClick?: () => void }>;
  aiTest: AiTestState;
  saveState: 'idle' | 'saving' | 'saved' | 'saved_partial' | 'error';
  isAiTestReady: boolean;
  hasAiPendingChanges: boolean;
  shouldShowUndoAiChanges: boolean;
  onUndoAiChanges: () => void;
  aiFeedback: AiFeedback;
  onTestAi: () => void;
  onSave: () => void;
}) {
  return (
    <>
      <div className="mb-4 text-base font-semibold text-foreground">{title}</div>
      <div className="space-y-4 text-sm">
        <OptionsFormRenderer
          settings={settings}
          schema={schema}
          onSettingsChange={onSettingsChange}
          getFieldValue={getFieldValue}
          onFieldChange={onFieldChange}
        />
        {activeProvider === 'openai' ? (
          <Field>
            <FieldLabel>{optionsAiFieldMeta.openaiApiModeLabel}</FieldLabel>
            <Select
              value={activeProfile.openaiApiMode ?? 'chat_completions'}
              onValueChange={(value) =>
                onSettingsChange(
                  updateAiProfile(draft, selectedAiProvider, (profile) => ({
                    ...profile,
                    openaiApiMode: value as NonNullable<SettingsData['ai']['openaiApiMode']>,
                  }))
                )
              }
              disabled={!draft.ai.enabled}
            >
              <SelectTrigger>
                <SelectValue placeholder={optionsAiFieldMeta.openaiApiModeLabel} />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {optionsAiFieldMeta.openaiApiModeOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldDescription>{optionsAiFieldMeta.openaiApiModeDescription}</FieldDescription>
          </Field>
        ) : null}
        {!providerMeta.supported ? (
          <Badge variant="warning" className="border-none">
            当前版本暂不支持 {activeProvider}，请改用受支持的 provider。
          </Badge>
        ) : null}
        <FieldRow className="items-center">
          <OptionsActionButtons
            actions={[
              ...footerActions.map((action) => ({
                ...action,
                onClick: action.key === 'testAi' ? onTestAi : action.key === 'saveAi' ? onSave : action.onClick,
                loading: action.key === 'testAi' ? aiTest.state === 'testing' : saveState === 'saving',
                status: action.key === 'saveAi' && saveState === 'saved' ? ('success' as const) : action.key === 'saveAi' && saveState === 'error' ? ('error' as const) : undefined,
                disabled: action.key === 'testAi'
                  ? aiTest.state === 'testing' || !isAiTestReady
                  : saveState === 'saving' || !hasAiPendingChanges,
              })),
              ...(shouldShowUndoAiChanges
                ? [{
                    key: 'undoAi' as const,
                    label: '撤销修改',
                    icon: RotateCcw,
                    variant: 'ghost' as const,
                    size: 'sm' as const,
                    onClick: onUndoAiChanges,
                    disabled: saveState === 'saving',
                    title: '恢复当前供应商上一次保存的配置',
                  }]
                : []),
            ]}
          />
          <div className="sr-only" aria-live="polite">
            {!aiTest.message && getOptionsSaveFeedback({ saveState, isDirty: hasAiPendingChanges, variant: 'ai' }) ? (
              getOptionsSaveFeedback({ saveState, isDirty: hasAiPendingChanges, variant: 'ai' })
            ) : null}
            {aiFeedback ? (
              <span className={cn(aiFeedback.tone === 'success' ? 'text-success' : aiFeedback.tone === 'error' ? 'text-destructive' : 'text-muted-foreground')}>{aiFeedback.message}</span>
            ) : aiTest.message ? (
              <span className={cn(getOptionsTestFeedbackTone(aiTest.state))}>{aiTest.message}</span>
            ) : null}
          </div>
        </FieldRow>
      </div>
    </>
  );
}
