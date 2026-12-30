import { create } from 'zustand'

export type MissionView = 'console' | 'raw'
export type TelemetryTab = 'throughput' | 'timeline'

const TELEMETRY_KEY = 'crawler_studio_telemetry_ui'
const CONFIG_KEY = 'crawler_studio_config_collapsed'

function loadTelemetryUi(): { open: boolean; tab: TelemetryTab } {
  try {
    const raw = localStorage.getItem(TELEMETRY_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { open?: unknown; tab?: unknown }
      return {
        open: typeof parsed.open === 'boolean' ? parsed.open : true,
        tab: parsed.tab === 'timeline' ? 'timeline' : 'throughput',
      }
    }
  } catch {
    /* ignore corrupted storage */
  }
  return { open: true, tab: 'throughput' }
}

function saveTelemetryUi(open: boolean, tab: TelemetryTab) {
  try {
    localStorage.setItem(TELEMETRY_KEY, JSON.stringify({ open, tab }))
  } catch {
    /* ignore */
  }
}

// 默认折叠配置区：首屏直接看到指挥舱与实时遥测，一键展开即可配置
function loadConfigCollapsed(): boolean {
  try {
    const raw = localStorage.getItem(CONFIG_KEY)
    if (raw !== null) return raw === 'true'
  } catch {
    /* ignore */
  }
  return true
}

const initial =
  typeof window === 'undefined'
    ? { open: true, tab: 'throughput' as TelemetryTab, configCollapsed: true }
    : { ...loadTelemetryUi(), configCollapsed: loadConfigCollapsed() }

/** 界面布局状态：视图切换、专注模式、配置区折叠、遥测面板共享给组件与快捷键。 */
interface UiState {
  view: MissionView
  focusMode: boolean
  configCollapsed: boolean
  telemetryOpen: boolean
  telemetryTab: TelemetryTab
  setView: (view: MissionView) => void
  setFocusMode: (on: boolean) => void
  toggleFocusMode: () => void
  setConfigCollapsed: (collapsed: boolean) => void
  toggleTelemetry: () => void
  setTelemetryTab: (tab: TelemetryTab) => void
}

export const useUiStore = create<UiState>((set) => ({
  view: 'console',
  focusMode: false,
  configCollapsed: initial.configCollapsed,
  telemetryOpen: initial.open,
  telemetryTab: initial.tab,

  setView: (view) => set({ view }),
  setFocusMode: (focusMode) => set({ focusMode }),
  toggleFocusMode: () => set((s) => ({ focusMode: !s.focusMode })),
  setConfigCollapsed: (configCollapsed) => {
    try {
      localStorage.setItem(CONFIG_KEY, String(configCollapsed))
    } catch {
      /* ignore */
    }
    set({ configCollapsed })
  },

  toggleTelemetry: () =>
    set((s) => {
      const open = !s.telemetryOpen
      saveTelemetryUi(open, s.telemetryTab)
      return { telemetryOpen: open }
    }),
  setTelemetryTab: (telemetryTab) =>
    set((s) => {
      saveTelemetryUi(s.telemetryOpen, telemetryTab)
      return { telemetryTab, telemetryOpen: true }
    }),
}))
