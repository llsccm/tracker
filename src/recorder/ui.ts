import { getProtocolRecorderApi, type ProtocolRecorderStatus } from './index'

const PANEL_ID = 'protocolRecorderPanel'
const STYLE_ID = 'protocolRecorderStyle'

let unsubscribeStatus: (() => void) | null = null

const PANEL_STYLES = `
#protocolRecorderPanel {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
#protocolRecorderPanel .protocol-recorder-actions {
  display: flex;
  gap: 6px;
  padding: 0 10px;
}
#protocolRecorderPanel .protocol-recorder-btn {
  flex: 1;
  height: 24px;
  margin: 0;
  font-size: 12px;
  line-height: 22px;
}
#protocolRecorderPanel .protocol-recorder-btn:disabled {
  color: #777;
  border-color: #777;
  cursor: not-allowed;
}
#protocolRecorderPanel .protocol-recorder-status {
  color: var(--text-gold);
  font-size: 12px;
  text-align: center;
}
#protocolRecorderPanel .protocol-recorder-status[data-recording='true'] {
  color: #ff7b54;
}
`

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = PANEL_STYLES
  document.head.appendChild(style)
}

function formatStatusText(status: ProtocolRecorderStatus): string {
  if (status.limitReached) return `已达上限 (${status.count})`
  if (status.active) return `录制中 · ${status.count} 条`
  if (status.count > 0) return `已停止 · ${status.count} 条`
  return '未录制'
}

export function mountProtocolRecorderControls(): boolean {
  if (typeof document === 'undefined') return false
  if (document.getElementById(PANEL_ID)) return true

  const parent = document.getElementById('tab-settings')
  const anchor = parent?.querySelector('.pool-settings-actions, #openWelfareBtn')
  if (!anchor || !parent) return false

  ensureStyles()

  const api = getProtocolRecorderApi()
  const panel = document.createElement('div')
  panel.id = PANEL_ID
  panel.innerHTML = `
    <div class="switch-container-row">
      <div class="switch-container" data-tooltip="仅开发环境：内存采集记牌协议">
        <label class="explanation" for="protocolRecordSwitch">协议录制</label>
        <label class="switch">
          <input id="protocolRecordSwitch" type="checkbox" />
          <span class="slider"></span>
          <span class="status"></span>
        </label>
      </div>
    </div>
    <div class="protocol-recorder-actions">
      <button class="calRes protocol-recorder-btn" id="protocolRecordExport" type="button" disabled>导出协议</button>
      <button class="calRes protocol-recorder-btn" id="protocolRecordClear" type="button" disabled>清空记录</button>
    </div>
    <div class="protocol-recorder-status" id="protocolRecordStatus" data-recording="false" aria-live="polite">未录制</div>
  `

  parent.insertBefore(panel, anchor)

  const recordSwitch = panel.querySelector<HTMLInputElement>('#protocolRecordSwitch')
  const exportBtn = panel.querySelector<HTMLButtonElement>('#protocolRecordExport')
  const clearBtn = panel.querySelector<HTMLButtonElement>('#protocolRecordClear')
  const statusText = panel.querySelector<HTMLDivElement>('#protocolRecordStatus')

  const render = (status: ProtocolRecorderStatus): void => {
    if (recordSwitch) recordSwitch.checked = status.active
    if (exportBtn) exportBtn.disabled = status.count === 0
    if (clearBtn) clearBtn.disabled = !status.active && status.count === 0
    if (statusText) {
      statusText.dataset.recording = String(status.active)
      statusText.textContent = formatStatusText(status)
    }
  }

  recordSwitch?.addEventListener('change', () => {
    if (recordSwitch.checked) api.start()
    else api.stop()
  })

  exportBtn?.addEventListener('click', () => {
    api.export()
  })

  clearBtn?.addEventListener('click', () => {
    api.clear()
  })

  unsubscribeStatus?.()
  unsubscribeStatus = api.subscribe(render)
  render(api.status())

  return true
}
