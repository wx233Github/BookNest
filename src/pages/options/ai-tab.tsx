import { SectionCard } from '@/components/section-card';
import { OptionsAiSection } from '@/components/options-ai-section';

import type { OptionsPageState } from './use-options-page-state';

/** ai 分区界面：只负责布局，状态与行为来自 useOptionsPageState。 */
export function AiTab({ page }: { page: OptionsPageState }) {
  const {
    activeProfile,
    activeProvider,
    aiSection,
    aiSectionRef,
    aiTest,
    computedAiFormSchema,
    displayedAiSettings,
    draft,
    getAiFieldValue,
    handleAiFieldChange,
    handleAiSettingsChange,
    handleTestAi,
    aiTestFeedback,
    isAiTestReady,
    providerMeta,
    selectedAiProvider,
  } = page;

  return (
<SectionCard>
  <div ref={aiSectionRef}>
    <OptionsAiSection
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
      isAiTestReady={isAiTestReady}
      testFeedback={aiTestFeedback}
      onTestAi={handleTestAi}
    />
  </div>
</SectionCard>
  );
}
