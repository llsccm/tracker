import { bindProtocolRecorderControls } from './controls'

const PANEL_ID = 'protocolRecorderPanel'
const PANEL_STYLES = `
#protocolRecorderPanel {
  box-sizing: border-box;
  max-width: calc(100vw - 24px);
  margin-top: 8px;
  padding: 10px;
  border: 1px solid #a79058;
  border-radius: 6px;
  background: #242424;
  color: #eee;
  font: 13px/1.6 sans-serif;
}
#protocolRecorderPanel summary {
  cursor: pointer;
}
#protocolRecorderPanel .protocol-recorder-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}
#protocolRecorderPanel button {
  padding: 4px 8px;
  border: 1px solid #a79058;
  border-radius: 3px;
  background: #383838;
  color: #eee;
  font: inherit;
  cursor: pointer;
}
#protocolRecorderPanel button:disabled {
  opacity: .5;
  cursor: default;
}
#protocolRecorderPanel [data-recording='true'] {
  color: #ff7b54;
}
`

export function mountPokerRecorderControls(container: HTMLElement): void {
  if (document.getElementById(PANEL_ID)) return

  const panel = document.createElement('details')
  panel.id = PANEL_ID
  panel.innerHTML = `
    <summary>协议录制 · DEV · <span id="protocolRecordStatus" data-recording="false" aria-live="polite">未录制</span></summary>
    <label><input id="protocolRecordSwitch" type="checkbox" /> 录制协议</label>
    <div class="protocol-recorder-actions">
      <button id="protocolRecordExport" type="button" disabled>导出协议</button>
      <button id="protocolRecordClear" type="button" disabled>清空记录</button>
    </div>
  `
  const style = document.createElement('style')
  style.textContent = PANEL_STYLES
  panel.appendChild(style)
  container.appendChild(panel)
  bindProtocolRecorderControls(panel)
}
