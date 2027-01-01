const PANEL_ID = 'pokerHintPanel'

export function mountPokerHints({ onConfigure, automatic, baseUrl, mounted }) {
  const root = document.createElement('div')
  root.id = 'pokerHints'
  root.innerHTML = `
    <details id="${PANEL_ID}">
      <summary>斗地主助手</summary>
      <label><input data-auto type="checkbox" /> 出牌提示（技能版 / DouZero）</label>
      <label>本地服务 <input data-service type="url" aria-label="本地提示服务地址" /></label>
      <p data-status aria-live="polite">出牌提示已关闭</p>
      <div data-recorder></div>
    </details>
    <section class="poker-hint-result" data-model="v5" aria-label="技能版出牌提示" hidden>
      <header>
        <div class="poker-hint-model"><strong>技能版 V5</strong><span data-elapsed></span></div>
        <span data-count>最多 5 项</span>
      </header>
      <p data-message aria-live="polite"></p>
      <ol data-candidates></ol>
    </section>
    <section class="poker-hint-result" data-model="douzero" aria-label="DouZero 出牌提示" hidden>
      <header>
        <div class="poker-hint-model"><strong>DouZero</strong><span data-elapsed></span></div>
        <span data-count>最多 5 项</span>
      </header>
      <p data-message aria-live="polite"></p>
      <ol data-candidates></ol>
    </section>
  `
  const style = document.createElement('style')
  style.textContent = `
    #${PANEL_ID}, #pokerHints .poker-hint-result {
      position: fixed; z-index: 2147483646; box-sizing: border-box;
      padding: 10px 12px; border: 1px solid #a79058; border-radius: 6px;
      background: rgba(30, 30, 30, .95); color: #eee; font: 13px/1.6 sans-serif;
      max-height: calc(100vh - 24px); overflow: auto;
    }
    #${PANEL_ID} { right: 12px; bottom: 12px; max-width: calc(100vw - 24px); }
    #${PANEL_ID} summary, #${PANEL_ID} input[type="checkbox"] { cursor: pointer; }
    #${PANEL_ID} label { display: block; margin: 8px 0; }
    #${PANEL_ID} input[type="url"] {
      box-sizing: border-box; width: 220px; max-width: 100%; padding: 3px 6px;
      background: #383838; color: #eee; border: 1px solid #a79058; font: inherit;
    }
    #pokerHints p { margin: 6px 0 0; overflow-wrap: anywhere; }
    #${PANEL_ID} [data-status] { color: #c9bea7; }
    #pokerHints .poker-hint-result {
      top: 0; width: 360px; max-width: calc(50vw - 6px); padding: 3px 6px;
      border-radius: 0 0 4px 4px; line-height: 1.4; pointer-events: none;
    }
    #pokerHints [data-model="v5"] { left: 4px; }
    #pokerHints [data-model="douzero"] { right: 4px; }
    #pokerHints .poker-hint-result header { display: flex; justify-content: space-between; gap: 4px; }
    #pokerHints .poker-hint-model { display: flex; align-items: baseline; gap: 4px; }
    #pokerHints .poker-hint-result header strong { color: #f2d891; }
    #pokerHints .poker-hint-result header span { color: #bbb; font-size: 12px; }
    #pokerHints .poker-hint-result p { margin: 2px 0 0; }
    #pokerHints [data-candidates] { margin: 2px 0 0; padding-left: 18px; }
    #pokerHints [data-candidates]:empty, #pokerHints p:empty { display: none; }
    #pokerHints [data-candidates] li { padding: 2px 0; overflow-wrap: anywhere; }
    #pokerHints .poker-hint-candidate { display: flex; justify-content: space-between; gap: 4px; }
    #pokerHints [data-candidates] strong { font-weight: normal; }
    #pokerHints [data-candidates] li:first-child strong { color: #f2d891; font-weight: bold; }
    #pokerHints [data-candidates] li + li { border-top: 1px solid #494337; }
    #pokerHints [data-candidates] small { color: #c9bea7; white-space: nowrap; }
  `
  root.appendChild(style)
  const address = root.querySelector('[data-service]')
  const enabled = root.querySelector('[data-auto]')
  const status = root.querySelector('[data-status]')
  const panels = [...root.querySelectorAll('[data-model]')]
  let viewMounted = mounted
  const syncResultPanels = () => {
    panels.forEach((panel) => {
      if (!viewMounted || !enabled.checked) {
        panel.remove()
        return
      }
      panel.hidden = false
      root.appendChild(panel)
    })
  }
  const setOptions = (options) => {
    address.value = options.baseUrl
    address.setCustomValidity('')
    enabled.checked = options.automatic
    syncResultPanels()
  }
  const configure = () => {
    try {
      onConfigure({ automatic: enabled.checked, baseUrl: address.value.trim() })
    } catch (error) {
      address.setCustomValidity(error.message)
      address.reportValidity()
    }
  }
  enabled.addEventListener('change', () => onConfigure({ automatic: enabled.checked }))
  address.addEventListener('change', configure)
  setOptions({ automatic, baseUrl })
  document.body.appendChild(root)
  return {
    recorderContainer: root.querySelector('[data-recorder]'),
    setOptions,
    setViewMounted(mounted) {
      viewMounted = mounted
      syncResultPanels()
    },
    update({ text, result }) {
      status.textContent = text ?? '已更新出牌提示'
      panels.forEach((panel) => {
        renderModel(panel, text, result)
      })
    }
  }
}

function renderModel(panel, text, result) {
  const message = panel.querySelector('[data-message]')
  const list = panel.querySelector('[data-candidates]')
  const count = panel.querySelector('[data-count]')
  const elapsed = panel.querySelector('[data-elapsed]')
  list.replaceChildren()
  count.textContent = '最多 5 项'
  count.title = ''
  elapsed.textContent = ''
  if (text != null) {
    message.textContent = text
    return
  }
  const model = result[panel.dataset.model]
  elapsed.textContent = `${Math.round(result.ms)} ms`
  count.textContent = ''
  if (model.status !== 'ok') {
    message.textContent =
      model.status === 'skipped' ? `跳过：${model.reason}` : `错误：${model.error}`
    return
  }
  const candidates = model.candidates?.length ? model.candidates : model.best ? [model.best] : []
  const visible = candidates.slice(0, 5)
  count.textContent = `${visible.length}/5`
  count.title = '最多显示 5 项，按服务实际返回数量展示'
  message.textContent = candidates.length ? '' : '暂无可用候选'
  visible.forEach((candidate) => {
    const item = document.createElement('li')
    const row = document.createElement('div')
    row.className = 'poker-hint-candidate'
    const cards = document.createElement('strong')
    cards.textContent = candidate.text
    const metrics = document.createElement('small')
    const winRate = (candidate.winRateEstimate * 100).toFixed(1)
    const qValue = candidate.qValue.toFixed(3)
    metrics.textContent = `Q=${qValue} · ${winRate}%`
    metrics.title = `估算胜率 ${winRate}% · Q=${qValue}`
    row.append(cards, metrics)
    item.appendChild(row)
    list.appendChild(item)
  })
}
