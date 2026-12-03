import { optionsAiFieldMeta } from '@/lib/app-config';
import type { OptionsActionSchema, OptionsFormRowSchema } from '@/lib/app-config';
import type { SettingsData } from '@/lib/dashboard-types';
import type { AIProvider, AIProviderProfile } from '@/core/types/settings';
import type { OptionsFieldPath } from '@/lib/app-config';
import { updateAiProfile } from '@/lib/ai-settings';
import { bindSectionActions } from '@/lib/view-models';
import { OptionsActionButtons, OptionsFormRenderer } from '@/components/options-form-renderer';
import { OptionsActionFeedback } from '@/components/options-action-feedback';
import { SettingsSection } from '@/components/settings-section';
import { Badge } from '@/components/ui/badge';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type AiTestState = { state: 'idle' | 'testing' | 'success' | 'error' | 'stale'; message: string };

type ProviderMeta = {
  supported: boolean;
};

export type OptionsAiSectionProps = {
  settings: SettingsData;
  schema: ReadonlyArray<OptionsFormRowSchema>;
  onSettingsChange: (next: SettingsData) => void;
  getFieldValue: (settings: SettingsData, path: OptionsFieldPath) => string | number | boolean | null | undefined;
  onFieldChange: (path: OptionsFieldPath, value: string | boolean) => void;
  activeProvider: AIProvider;
  activeProfile: AIProviderProfile;
  draft: SettingsData;
  selectedAiProvider: AIProvider;
  providerMeta: ProviderMeta;
  footerActions: ReadonlyArray<OptionsActionSchema>;
  aiTest: AiTestState;
  isAiTestReady: boolean;
  testFeedback: { message: string | null; toneClassName: string };
  onTestAi: () => void;
};

/** ai 分区界面：两个分区（功能开关 / 模型接入）共用同一套骨架 */
export function OptionsAiSection({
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
  isAiTestReady,
  testFeedback,
  onTestAi,
}: OptionsAiSectionProps) {
  const rowsOf = (section: OptionsFormRowSchema['section']) => schema.filter((row) => row.section === section);
  const renderRows = (rows: ReadonlyArray<OptionsFormRowSchema>) => (
    <OptionsFormRenderer
      settings={settings}
      schema={rows}
      onSettingsChange={onSettingsChange}
      getFieldValue={getFieldValue}
      onFieldChange={onFieldChange}
    />
  );

  return (
    <>
      <SettingsSection label="功能开关">{renderRows(rowsOf('feature'))}</SettingsSection>

      <SettingsSection
        label="模型接入"
        divided
        action={
          <OptionsActionButtons
            actions={bindSectionActions(footerActions, {
              test: { key: 'testAi', state: aiTest.state, ready: isAiTestReady },
              handlers: { testAi: onTestAi },
            }).map((action) => ({ ...action, className: 'h-9 w-full' }))}
          />
        }
        hint={
          isAiTestReady
            ? '测的是当前填写的值，不需要先保存。'
            : '要测连接，先填好 API Key 与模型名称。'
        }
      >
        {!providerMeta.supported ? (
          <Badge variant="warning" className="border-none">
            当前版本暂不支持 {activeProvider}，请改用受支持的 provider。
          </Badge>
        ) : null}

        {renderRows(rowsOf('access'))}

        {/* 接口模式属于服务接入，紧跟地址与密钥，不能排到模型之后 */}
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

        {renderRows(rowsOf('tuning'))}
      </SettingsSection>

      <OptionsActionFeedback message={testFeedback.message ?? ''} toneClassName={testFeedback.toneClassName} className="mt-2" />
    </>
  );
}
