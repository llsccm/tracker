import { getProtocolRecorderApi, type ProtocolRecorderStatus } from './index'

function formatStatusText(status: ProtocolRecorderStatus): string {
  if (status.limitReached) return `已达上限 (${status.count})`
  if (status.active) return `录制中 · ${status.count} 条`
  if (status.count > 0) return `已停止 · ${status.count} 条`
  return '未录制'
}

export function bindProtocolRecorderControls(panel: HTMLElement): () => void {
  const api = getProtocolRecorderApi()
  const recordSwitch = panel.querySelector<HTMLInputElement>('#protocolRecordSwitch')
  const exportBtn = panel.querySelector<HTMLButtonElement>('#protocolRecordExport')
  const clearBtn = panel.querySelector<HTMLButtonElement>('#protocolRecordClear')
  const statusText = panel.querySelector<HTMLElement>('#protocolRecordStatus')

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

  const unsubscribe = api.subscribe(render)
  render(api.status())
  return unsubscribe
}
