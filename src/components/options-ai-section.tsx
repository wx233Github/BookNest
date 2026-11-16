import { RotateCcw } from 'lucide-react';

import { optionsAiFieldMeta } from '@/lib/app-config';
import type { OptionsActionSchema, OptionsFormRowSchema } from '@/lib/app-config';
import type { SettingsData } from '@/lib/dashboard-types';
import type { AIProvider, AIProviderProfile } from '@/core/types/settings';
import type { OptionsFieldPath } from '@/lib/app-config';
import { updateAiProfile } from '@/lib/ai-settings';
import { bindSectionActions, getOptionsActionFeedback } from '@/lib/view-models';
import { OptionsActionButtons, OptionsFormRenderer } from '@/components/options-form-renderer';
import { OptionsActionFeedback } from '@/components/options-action-feedback';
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
  /** 按钮下方的可见反馈：保存/撤销结果优先于连接测试结果 */
  const aiActionFeedback = getOptionsActionFeedback({
    testState: aiTest.state,
    testMessage: aiTest.message,
    saveState,
    isDirty: hasAiPendingChanges,
    saveVariant: 'ai',
    override: aiFeedback,
  });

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
              ...bindSectionActions(footerActions, {
                saveKey: 'saveAi',
                saveState,
                isDirty: hasAiPendingChanges,
                test: { key: 'testAi', state: aiTest.state, ready: isAiTestReady },
                handlers: { testAi: onTestAi, saveAi: onSave },
              }),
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
        </FieldRow>
        <OptionsActionFeedback
          message={aiActionFeedback.message}
          toneClassName={aiActionFeedback.toneClassName}
        />
      </div>
    </>
  );
}
