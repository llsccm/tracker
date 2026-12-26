import { CharacterConfig } from '@/config/CharacterConfig'
import {
  deletePoolBackup,
  listPoolBackups,
  renamePoolBackup,
  savePoolBackup
} from '@/generalPool/backups'
import { createPoolCloud } from '@/generalPool/cloud'
import { checkPublishData } from '@/generalPool/cloudCodec'
import { applyPool, previewPool, readPoolFile, validatePoolData } from '@/generalPool/local'
import { exportGeneralPool, readPoolState } from '@/generalPool/reader'
import { laya } from '@/runtime/gameAdapter'
import { addTooltip } from '@/utils/notification'
import styles from './generalPool.css?inline'
import { bindDraggableDialog } from './draggableWindow'

function downloadPool(data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.href = url
  link.download = `sgsol-${data.mode}-${data.section}-${data.sourceScheme}-${data.enabledIds.length}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}

function status(row) {
  if (row.permanent === null) return '归属未知'
  if (!row.permanent) return row.usable ? '临时可用' : '未永久拥有'
  if (row.fixed) return '强制开启'
  if (row.closed === null) return '开关未知'
  return row.closed ? '关闭' : '开启'
}

function createPoolDialog() {
  const panel = document.createElement('dialog')
  panel.id = 'dxc-pool'
  panel.setAttribute('aria-labelledby', 'pool-title')
  panel.innerHTML = `
    <style>${styles}</style>
    <header>
      <h2 id="pool-title">将池管理</h2>
      <button type="button" id="pool-close" aria-label="关闭将池管理">关闭</button>
    </header>
    <div id="pool-message" role="status"></div>
    <fieldset>
      <div class="pool-actions">
        <select aria-label="场次" id="pool-mode">
          <option value="">自动识别场次（需打开原生将池）</option>
          <option value="74/4">军八 74/4</option>
          <option value="161/3">斗地主练习 161/3</option>
        </select>
        <button type="button" id="pool-refresh">刷新</button>
      </div>
      <div class="pool-tabs" role="group" aria-label="选择写入将池">
        <button type="button" data-scheme="1" aria-pressed="true">将池一</button>
        <button type="button" data-scheme="2" aria-pressed="false">将池二</button>
        <button type="button" data-scheme="3" aria-pressed="false">将池三</button>
      </div>
      <div id="pool-summary"></div>
      <div class="pool-actions">
        <button type="button" id="pool-import">导入 JSON</button>
        <input id="pool-json" type="file" accept=".json,application/json" hidden />
        <button type="button" id="pool-backup">保存本地备份</button>
        <button type="button" id="pool-save">导出 JSON</button>
      </div>
      <div class="pool-actions">
        <button type="button" id="pool-fetch">获取群名单</button>
        <button type="button" id="pool-publish">群主发布</button>
        <small id="pool-cloud-status"></small>
      </div>
      <section id="pool-release" hidden>
        <strong id="pool-game-source"></strong>
        <div id="pool-remote"></div>
        <div class="pool-warning">所有场次共用一份群名单，覆盖后旧名单将被替换。</div>
        <div class="pool-actions">
          <button type="button" id="pool-back">取消发布</button>
          <button type="button" id="pool-code">选择发布码文件</button>
          <input type="file" id="pool-secret" hidden />
          <button type="button" id="pool-overwrite" disabled>覆盖群名单</button>
        </div>
      </section>
      <details id="pool-history">
        <summary>本地备份</summary>
        <small>仅保存在此浏览器的当前站点，同站点账号共享。清除站点数据会删除备份。</small>
        <div id="pool-backups"></div>
      </details>
      <section id="pool-preview" hidden>
        <strong id="pool-source"></strong>
        <div id="pool-change"></div>
        <div class="pool-warning">名单中未包含的可关闭武将将被关闭。强制武将保留开启。</div>
        <div id="pool-groups"></div>
        <div class="pool-actions">
          <button type="button" id="pool-cancel">取消预览</button>
          <button type="button" id="pool-apply"></button>
        </div>
      </section>
      <div id="pool-current">
        <input type="search" aria-label="搜索武将" placeholder="搜索当前将池 · 武将名或 ID" />
        <div id="pool-list"></div>
      </div>
    </fieldset>`
  document.body.append(panel)
  return panel
}

function generalName(id) {
  return `${CharacterConfig.GetInstance().getGeneralName(id) || '未知武将'} #${id}`
}

function renderGroups(container, groups) {
  container.replaceChildren()
  const titles = {
    close: '需要关闭',
    open: '需要开启',
    fixed: '强制保留',
    kept: '已经开启',
    unowned: '未永久拥有，跳过',
    unknown: '不在本场名单，跳过'
  }
  for (const [key, title] of Object.entries(titles)) {
    const ids = groups[key]
    if (!ids.length) continue
    const group = document.createElement('details')
    group.open = key === 'close' || key === 'open'
    const heading = document.createElement('summary')
    heading.textContent = `${title} · ${ids.length}`
    const names = document.createElement('div')
    names.textContent = ids.map((id) => (key === 'unknown' ? '#' + id : generalName(id))).join('、')
    group.append(heading, names)
    container.append(group)
  }
}

// 入口随脚本注入，兼容尚未更新的远端设置页。
export function mountGeneralPool(root) {
  const settings = root.querySelector('#tab-settings')
  if (!settings || document.getElementById('dxc-pool')) return
  const launch = document.createElement('button')
  launch.type = 'button'
  launch.className = 'calRes'
  launch.textContent = '将池管理'
  launch.setAttribute('aria-haspopup', 'dialog')
  const welfare = settings.querySelector('#openWelfareBtn')
  const actions = document.createElement('div')
  actions.className = 'pool-settings-actions'
  actions.append(launch)
  if (welfare) {
    welfare.before(actions)
    actions.append(welfare)
  } else settings.append(actions)

  const panel = createPoolDialog()
  const find = (selector) => panel.querySelector(selector)
  const mode = find('#pool-mode')
  const save = find('#pool-save')
  const backup = find('#pool-backup')
  const message = find('#pool-message')
  const summary = find('#pool-summary')
  const list = find('#pool-list')
  const search = find('input[type="search"]')
  const file = find('#pool-json')
  const cloud = createPoolCloud()
  const fetchPool = find('#pool-fetch')
  const publish = find('#pool-publish')
  const release = find('#pool-release')
  const secret = find('#pool-secret')
  const code = find('#pool-code')
  const overwrite = find('#pool-overwrite')
  const history = find('#pool-history')
  const preview = find('#pool-preview')
  const apply = find('#pool-apply')
  const close = find('#pool-close')
  let target = 1
  let snapshot
  let switchState
  let pending
  let publication
  let generation = 0
  let submitting = false
  let cancelQuestion

  // 嵌套对话框只限制焦点，等待用户选择期间游戏仍可处理消息。
  function askPool(action, description, initialName) {
    cancelQuestion?.()
    const dialog = document.createElement('dialog')
    dialog.className = 'pool-question'
    dialog.setAttribute('aria-labelledby', 'pool-question-title')
    dialog.setAttribute('aria-describedby', 'pool-question-description')
    dialog.innerHTML = `
      <form>
        <strong id="pool-question-title"></strong>
        <div id="pool-question-description"></div>
        <input type="text" aria-label="备份名称" />
        <footer>
          <button type="button">取消</button>
          <button type="submit"></button>
        </footer>
      </form>
    `
    const form = dialog.querySelector('form')
    const input = form.querySelector('input')
    const cancel = form.querySelector('button[type="button"]')
    const editing = initialName !== undefined
    form.querySelector('strong').textContent = action
    form.querySelector('#pool-question-description').textContent = description
    form.querySelector('button[type="submit"]').textContent = editing ? '保存' : action
    input.hidden = !editing
    input.value = initialName ?? ''
    cancel.autofocus = !editing
    panel.append(dialog)

    return new Promise((resolve) => {
      function finish(value) {
        cancelQuestion = undefined
        dialog.close()
        dialog.remove()
        resolve(value)
      }
      cancelQuestion = () => finish(null)
      cancel.onclick = cancelQuestion
      dialog.oncancel = (event) => {
        event.preventDefault()
        finish(null)
      }
      form.onsubmit = (event) => {
        event.preventDefault()
        finish(editing ? input.value : true)
      }
      dialog.showModal()
      if (editing) input.select()
    })
  }

  function notice(text, error = false) {
    message.textContent = text
    message.classList.toggle('pool-warning', error)
    if (error) {
      addTooltip(message.innerHTML, 'generalPoolTooltip', 4000, '', null, true)
      // 原生模态框在顶层，挂到面板内才能看见提示。
      const tooltip = document.getElementById('generalPoolTooltip')
      if (tooltip) panel.append(tooltip)
    }
  }

  function discardPreview() {
    cancelQuestion?.()
    publication = undefined
    release.hidden = true
    secret.value = ''
    code.textContent = '选择发布码文件'
    overwrite.disabled = true
    pending = undefined
    preview.hidden = true
    find('#pool-current').hidden = false
    find('#pool-groups').replaceChildren()
  }

  function updateCloud(loading = false) {
    const verified = snapshot && !snapshot.issues.length
    fetchPool.textContent = cloud.unconfirmed ? '回读群名单' : '获取群名单'
    fetchPool.disabled = loading || !cloud.configured || (!verified && !cloud.unconfirmed)
    publish.disabled = loading || !cloud.configured || cloud.unconfirmed || !verified
    find('#pool-cloud-status').textContent = !cloud.configured
      ? '此版本未配置群名单'
      : cloud.unconfirmed
        ? '发布结果未确认，请先回读'
        : ''
  }

  function clear(reason) {
    generation++
    discardPreview()
    snapshot = undefined
    switchState = undefined
    updateCloud()
    save.disabled = backup.disabled = true
    summary.textContent = ''
    notice(reason)
    list.replaceChildren()
  }

  function renderRows() {
    if (!snapshot) return
    const filter = search.value.trim()
    const fragment = document.createDocumentFragment()
    for (const row of snapshot.rows) {
      const name = generalName(row.id)
      if (!name.includes(filter)) continue
      const item = document.createElement('div')
      item.textContent = name
      const label = document.createElement('span')
      label.textContent = status(row)
      if (row.permanent && row.closed === false) item.className = 'pool-open'
      item.append(label)
      fragment.append(item)
    }
    list.replaceChildren(fragment.childElementCount ? fragment : '未找到匹配的武将')
    list.scrollTop = 0
  }

  function read(previous) {
    return readPoolState(laya, target, mode.value, previous)
  }

  function display(state) {
    const { pool } = state
    if (pool.error) return notice(pool.error, true)
    summary.textContent = `${pool.mode}/${pool.section} · 绑定将池 ${pool.bound} · 当前目标 ${pool.target}\n已开启 ${pool.enabled}（含强制 ${pool.fixedOpen}） · 永久 ${pool.owned} · 最低 ${pool.minimum ?? '—'}`
    snapshot = pool
    updateCloud()
    renderRows()
    if (pool.issues.length) return notice('未核实 · ' + pool.issues.join('，'), true)
    switchState = state
    notice('已核实 · 当前游戏名单')
    save.disabled = backup.disabled = !pool.enabled
    return state
  }

  function refresh(previous) {
    clear('')
    try {
      return display(read(previous))
    } catch {
      clear('')
      notice('将池读取失败，请刷新', true)
    }
  }

  function showPreview(data, label, cloudSource = false) {
    const state = refresh()
    if (!state) return
    const plan = previewPool(state.pool, data)
    if (plan.error) return notice(plan.error, true)
    pending = { state, plan }
    const { pool } = state
    const { groups, expected, blocked } = plan

    find('#pool-source').textContent = cloudSource
      ? label
      : `${label} · 来源将池 ${plan.data.sourceScheme}`

    find('#pool-change').textContent =
      `将池 ${target} · 开启人数 ${pool.enabled} → ${expected} · 开 ${groups.open.length} / 关 ${groups.close.length}`

    renderGroups(find('#pool-groups'), groups)

    apply.textContent = `应用到 ${pool.mode}/${pool.section} 将池 ${target}`
    apply.disabled = Boolean(blocked)
    history.open = false
    preview.hidden = false
    find('#pool-current').hidden = true

    notice(
      blocked || '待确认 · 尚未修改游戏',
      Boolean(blocked && (groups.open.length || groups.close.length))
    )
  }

  apply.onclick = async () => {
    if (submitting || !pending || apply.disabled) return
    const { state, plan } = pending
    const { open, close, unowned, unknown } = plan.groups

    if (
      !(await askPool(
        '确认修改',
        `${apply.textContent}？\n开启 ${open.length} 名，关闭 ${close.length} 名，跳过 ${unowned.length + unknown.length} 名。\n预计开启 ${plan.expected} 名。确认后将修改游戏内将池。`
      ))
    ) {
      return
    }

    const token = ++generation
    submitting = true
    setControlsDisabled(true)
    notice('正在核对并提交，请稍候…')

    try {
      const result = await applyPool(state, plan.data, () =>
        token === generation ? read() : undefined
      )
      clear('')
      if (result.error) return notice(result.error, true)
      display(result.verified)
      notice(`已复核 · 将池 ${target} 已开启 ${plan.expected} 名`)
    } finally {
      submitting = false
      setControlsDisabled(false)
    }
  }

  function setControlsDisabled(disabled) {
    close.disabled = disabled
    find('fieldset').disabled = disabled
  }

  function currentExport() {
    const previous = exportGeneralPool(snapshot)
    if (previous.error) return previous
    const state = refresh()
    if (!state) return
    const current = exportGeneralPool(state.pool)
    if (JSON.stringify(previous) !== JSON.stringify(current))
      return { error: '将池已变化，请核对新名单再导出' }
    return current
  }

  function describePool(data) {
    return `${data.mode}/${data.section} · ${data.enabledIds.length} 名`
  }

  function describeRemote(data) {
    if (!data) return '群主尚未发布名单'
    return `群名单 · ${describePool(data)} · ${new Date(data.updatedAt).toLocaleString()}`
  }

  async function loadCloud(forPublish) {
    const recovering = cloud.unconfirmed
    const state = refresh()
    if (!state && !recovering) return
    const token = generation
    updateCloud(true)
    notice('正在读取群名单…')

    try {
      const source = forPublish ? checkPublishData(exportGeneralPool(state.pool)) : null
      const remote = await cloud.read(() => token === generation)
      if (token !== generation) return
      const label = describeRemote(remote.data)
      if (recovering) {
        const result = remote.matched ? '已确认上次发布' : '与上次提交不一致'
        return notice(result + ' · ' + label, !remote.matched)
      }
      if (!forPublish && !remote.data) return notice(label)
      if (!forPublish) return showPreview(remote.data, label, true)
      publication = { state, source, remote }
      find('#pool-game-source').textContent =
        `发布游戏将池 ${source.sourceScheme} · ${describePool(source)}`
      find('#pool-remote').textContent = label
      history.open = false
      release.hidden = false
      notice('请核对游戏名单，发布码仅用于本次发布')
    } catch (error) {
      if (token === generation) notice(cloudError(error), true)
    } finally {
      if (token === generation) updateCloud()
    }
  }

  function cloudError(error) {
    if (error.name === 'NotSupportedError') return '浏览器不支持所需加密算法，请更新浏览器'
    return error instanceof DOMException ? '无法读取文件或处理群名单，请检查配置' : error.message
  }

  fetchPool.onclick = () => loadCloud(false)
  publish.onclick = () => loadCloud(true)
  find('#pool-back').onclick = () => {
    discardPreview()
    notice('已取消发布，未修改群名单')
  }
  code.onclick = () => {
    secret.value = ''
    code.textContent = '选择发布码文件'
    overwrite.disabled = true
    secret.click()
  }
  secret.onchange = () => {
    if (!publication || !secret.files.length) return
    code.textContent = '已选择 · 重新选择'
    overwrite.disabled = false
  }
  overwrite.onclick = async () => {
    const selected = secret.files[0]
    if (submitting || !publication || !selected) return
    const { state, source, remote } = publication
    if (
      !(await askPool(
        '覆盖群名单',
        `用游戏将池 ${source.sourceScheme}（${describePool(source)}）覆盖群名单？\n${describeRemote(remote.data)}\n所有场次共用这一份名单。此次操作不会修改游戏。`
      ))
    )
      return
    const token = ++generation
    discardPreview()
    submitting = true
    setControlsDisabled(true)
    notice('正在核对并发布，提交后将回读群名单…')

    try {
      const result = await cloud.publish(source, selected, remote, () => {
        if (generation !== token) throw Error('场景已切换，已取消发布')
        const current = read()
        if (
          state.stage !== current.stage ||
          state.shield !== current.shield ||
          state.own !== current.own ||
          JSON.stringify(source) !== JSON.stringify(exportGeneralPool(current.pool))
        )
          throw Error('游戏将池已变化，请刷新后重新核对')
      })
      notice('已发布并回读确认 · ' + describeRemote(result))
    } catch (error) {
      const suffix = cloud.unconfirmed ? '，发布结果未确认，请先回读群名单' : '，未提交'
      notice(cloudError(error) + suffix, true)
    } finally {
      submitting = false
      setControlsDisabled(false)
      updateCloud()
    }
  }

  function download(data) {
    if (!data) return
    if (data.error) return notice(data.error, true)
    try {
      downloadPool(data)
    } catch {
      notice('将池导出失败，请检查浏览器的下载权限', true)
    }
  }

  let historyRequest = 0
  async function showBackups() {
    const request = ++historyRequest
    const container = find('#pool-backups')
    container.textContent = '正在读取…'
    const result = await listPoolBackups()
    if (request !== historyRequest || !panel.open) return
    container.textContent = result.error ?? (result.value.length ? '' : '暂无备份')

    for (const record of result.value?.reverse() ?? []) {
      const row = document.createElement('div')
      row.className = 'pool-actions'
      const data = validatePoolData(record.data)
      const name = typeof record.name === 'string' ? record.name : ''
      const time = new Date(record.createdAt).toLocaleString()
      const label = name ? `${name} · ${time}` : time
      const text = document.createElement('span')
      text.textContent = data.error
        ? label + ' · 无效备份'
        : `${label} · ${data.mode}/${data.section} · 将池 ${data.sourceScheme} · ${data.enabledIds.length} 名`
      row.append(text)
      const action = (title, handler) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = title
        button.onclick = handler
        row.append(button)
      }

      if (!data.error) {
        action('预览导入', () => showPreview(data, label))
        action('下载', () => download(data))
      }

      action('重命名', async () => {
        const input = await askPool('重命名备份', '输入备份名称，留空恢复默认名称', name)
        if (input === null || input.trim() === name) return
        const result = await renamePoolBackup(record.id, input)
        if (request !== historyRequest || !panel.open) return
        if (result.error) return notice(result.error, true)
        showBackups()
        notice('已更新本地备份名称')
      })

      action('删除', async () => {
        if (!(await askPool('删除备份', '删除此浏览器中的备份？\n' + text.textContent))) return
        const result = await deletePoolBackup(record.id)
        if (!panel.open) return
        if (result.error) return notice(result.error, true)
        showBackups()
      })

      container.append(row)
    }
  }

  save.onclick = () => download(currentExport())

  backup.onclick = async () => {
    const data = currentExport()
    if (!data) return
    if (data.error) return notice(data.error, true)
    const token = generation
    backup.disabled = true
    const result = await savePoolBackup(data)
    if (!panel.open) return
    if (history.open) showBackups()
    backup.disabled = !snapshot?.enabled || Boolean(snapshot.issues.length)
    if (token !== generation) return
    if (result.error) return notice(result.error, true)
    notice('已保存到本地备份')
    history.open = true
  }

  history.ontoggle = () => {
    if (history.open) showBackups()
  }

  find('#pool-import').onclick = () => {
    file.value = ''
    file.click()
  }

  file.onchange = async () => {
    const selected = file.files[0]
    if (!selected) return
    discardPreview()
    updateCloud()
    const token = ++generation
    const data = await readPoolFile(selected)
    if (token !== generation) return
    if (data.error) return notice(data.error, true)
    showPreview(data, selected.name)
  }

  find('#pool-cancel').onclick = () => {
    discardPreview()
    notice('已取消预览，未修改游戏')
  }

  launch.onclick = () => {
    panel.showModal()
    refresh()
    bindDraggableDialog(panel, find('header'))
  }

  close.onclick = () => panel.close()

  panel.oncancel = (event) => {
    if (submitting) event.preventDefault()
  }

  panel.onclose = () => {
    clear('')
    history.open = false
    find('#pool-backups').replaceChildren()
    search.value = ''
  }

  find('#pool-refresh').onclick = () => refresh()
  mode.onchange = () => refresh()
  search.oninput = renderRows

  const schemes = panel.querySelectorAll('[data-scheme]')

  for (const button of schemes) {
    button.onclick = () => {
      target = Number(button.dataset.scheme)
      for (const entry of schemes) entry.setAttribute('aria-pressed', String(entry === button))
      refresh(switchState)
    }
  }

  window.addEventListener('dxc-switch-scene', () => clear('场景已切换，请刷新'))
}
