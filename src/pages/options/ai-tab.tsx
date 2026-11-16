import { SectionCard } from '@/components/section-card';
import { OptionsAiSection } from '@/components/options-ai-section';

import type { OptionsPageState } from './use-options-page-state';

/** ai 分区界面：只负责布局，状态与行为来自 useOptionsPageState。 */
export function AiTab({ page }: { page: OptionsPageState }) {
  const {
    activeProfile,
    activeProvider,
    aiFeedback,
    aiSection,
    aiSectionRef,
    aiTest,
    computedAiFormSchema,
    displayedAiSettings,
    draft,
    getAiFieldValue,
    handleAiFieldChange,
    handleAiSettingsChange,
    handleSave,
    handleTestAi,
    handleUndoAiChanges,
    hasAiPendingChanges,
    isAiTestReady,
    providerMeta,
    saveState,
    selectedAiProvider,
    shouldShowUndoAiChanges,
  } = page;

  return (
<SectionCard>
  <div ref={aiSectionRef}>
    <OptionsAiSection
      title={aiSection.title}
      settings={displayedAiSettings}
      schema={computedAiFormSchema}
      onSettingsChange={handleAiSettingsChange}
      getFieldValue={getAiFieldValue}
      onFieldChange={handleAiFieldChange}
      activeProvider={activeProvider}
      activeProfile={activeProfile}
      draft={draft}
      selectedAiProvider={selectedAiProvider}
      providerMeta={providerMeta}
      footerActions={aiSection.footerActions}
      aiTest={aiTest}
      saveState={saveState}
      isAiTestReady={isAiTestReady}
      hasAiPendingChanges={hasAiPendingChanges}
      shouldShowUndoAiChanges={shouldShowUndoAiChanges}
      onUndoAiChanges={handleUndoAiChanges}
      aiFeedback={aiFeedback}
      onTestAi={handleTestAi}
      onSave={handleSave}
    />
  </div>
</SectionCard>
  );
}
