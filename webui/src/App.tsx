import { useState } from 'react'
import { Toaster } from 'sonner'
import { Sidebar } from '@/components/layout/Sidebar'
import { MainContent } from '@/components/layout/MainContent'
import { CrawlerConfigPanel } from '@/components/config/CrawlerConfigPanel'
import { EnvironmentCheck, isEnvChecked } from '@/components/env/EnvironmentCheck'
import { BrowserGuard } from '@/components/env/BrowserGuard'
import { LicenseDisclaimer, isLicenseAccepted } from '@/components/license/LicenseDisclaimer'
import { useUiStore } from '@/store/uiStore'
import { useHotkeys } from '@/hooks/useHotkeys'

function App() {
  useHotkeys()

  // Initialize by checking localStorage if license has been accepted
  const [licenseAccepted, setLicenseAccepted] = useState(() => isLicenseAccepted())
  // Initialize by checking localStorage if env check has passed
  const [envChecked, setEnvChecked] = useState(() => isEnvChecked())
  // State for showing disclaimer manually
  const [showDisclaimer, setShowDisclaimer] = useState(false)

  const focusMode = useUiStore((state) => state.focusMode)
  const configCollapsed = useUiStore((state) => state.configCollapsed)
  const setConfigCollapsed = useUiStore((state) => state.setConfigCollapsed)

  // 配置面板展开时不再做局部限高裁剪，改为整页滚动，避免内容被切掉看不懂也点不到
  const configExpanded = !focusMode && !configCollapsed

  const handleEnvCheckComplete = () => {
    setEnvChecked(true)
  }

  const handleLicenseAccept = () => {
    setLicenseAccepted(true)
    setShowDisclaimer(false)
  }

  const handleShowDisclaimer = () => {
    setShowDisclaimer(true)
  }

  return (
    <div
      className={`cyber-grid relative flex flex-col ${
        configExpanded ? 'min-h-screen' : 'h-screen overflow-hidden'
      }`}
    >
      {/* License Disclaimer Modal - Shows first or when triggered */}
      {(!licenseAccepted || showDisclaimer) && (
        <LicenseDisclaimer
          onAccept={handleLicenseAccept}
          onClose={showDisclaimer ? () => setShowDisclaimer(false) : undefined}
        />
      )}

      {/* Environment Check Modal - Shows after license accepted */}
      {licenseAccepted && !showDisclaimer && !envChecked && (
        <EnvironmentCheck onCheckComplete={handleEnvCheckComplete} />
      )}

      {/* Top Navigation */}
      <Sidebar onShowDisclaimer={handleShowDisclaimer} />

      {/* Main Area: 配置折叠时固定一屏；展开时整页滚动，内容不被裁剪 */}
      <main
        className={`relative z-10 flex-1 ${
          configExpanded ? '' : 'min-h-0 overflow-hidden'
        }`}
      >
        <div
          className={`mx-auto flex w-full flex-col gap-3 px-4 pb-4 pt-3 md:px-7 ${
            configExpanded ? '' : 'h-full'
          } ${
            focusMode ? 'max-w-[1920px]' : 'max-w-[1680px]'
          }`}
        >
          {!focusMode && <BrowserGuard />}

          {!focusMode && (
            <div className="relative flex-shrink-0">
              <CrawlerConfigPanel
                collapsed={configCollapsed}
                onToggleCollapsed={setConfigCollapsed}
              />
            </div>
          )}

          <div
            className={`flex flex-col ${configExpanded ? 'min-h-[60vh]' : 'min-h-0 flex-1'}`}
          >
            <MainContent />
          </div>
        </div>
      </main>

      {/* Toast notifications */}
      <Toaster
        position="top-right"
        toastOptions={{
          className: 'glass-panel font-sans !text-cyber-text-primary !rounded-xl !shadow-lg !border-cyber-border-subtle',
        }}
      />
    </div>
  )
}

export default App
