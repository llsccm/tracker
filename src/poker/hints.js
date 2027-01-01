import { getHintUrl, PokerHintClient } from './hintClient'
import { PokerHintSnapshot } from './hintSnapshot'
import { mountPokerHints } from './hintUi'

const HINT_MESSAGES = new Set([
  'decodeMsgGameStart',
  'decodeMsgBroadcastGeneralNotify',
  'MsgGameOver',
  'ClientLeavetableRep',
  'decodeSyncGameSeat',
  'decodeMsgCurGamePhaseNtf',
  'decodeMsgRequestPlayCardNotify',
  'decodeMsgBroadcastPlayCardShow',
  'decodeMsgBroadcastMoveCard',
  'decodeMsgBroadcastCardZoneType',
  'decodeMsgIdentitySyncResponse',
  'decodeSNoticeOp',
  'decodeSSyncUseSkill'
])

export function createPokerHints(getTrackerSnapshot, send) {
  const observation = new PokerHintSnapshot()
  let ui = null
  let viewMounted = false
  let automatic = true
  let baseUrl = 'http://127.0.0.1:3001'
  let currentState = { text: '等待自己的出牌回合' }
  const client = new PokerHintClient(send, (state) => {
    currentState = state
    ui?.update(state)
  })
  const getSnapshot = () => observation.build(getTrackerSnapshot())
  const submit = (snapshot) => client.submit(snapshot, baseUrl)
  const requestCurrent = () => {
    if (!automatic) return
    try {
      void submit(getSnapshot()).catch(() => {})
    } catch (error) {
      client.invalidate(error.message)
    }
  }
  const configure = (options) => {
    if (options.baseUrl != null) {
      getHintUrl(options.baseUrl)
      baseUrl = options.baseUrl
    }
    if (options.automatic != null) automatic = options.automatic
    ui?.setOptions({ automatic, baseUrl })
    client.invalidate(automatic ? '等待自己的出牌回合' : '出牌提示已关闭')
    requestCurrent()
  }
  return {
    configure,
    getSnapshot,
    getSkillCounts: () => observation.getSkillCounts(),
    submit,
    getState: () => currentState,
    setViewMounted(mounted) {
      viewMounted = mounted
      ui?.setViewMounted(mounted)
      if (!mounted) client.invalidate(automatic ? '等待自己的出牌回合' : '出牌提示已关闭')
    },
    mount() {
      if (ui) return ui
      ui = mountPokerHints({
        onConfigure: configure,
        automatic,
        baseUrl,
        mounted: viewMounted
      })
      ui.update(currentState)
      return ui
    },
    handleMessage(message) {
      const name = message.ClassName ?? message.className
      if (!HINT_MESSAGES.has(name)) return
      const previousRequest = observation.request
      observation.observe(message)
      // 同一行动者的阶段通知可紧随请求到达，不使该请求失效。
      const invalidated =
        name !== 'decodeMsgCurGamePhaseNtf' || observation.request !== previousRequest
      if (invalidated) {
        client.invalidate(automatic ? '等待自己的出牌回合' : '出牌提示已关闭')
      }
      if (name === 'decodeMsgRequestPlayCardNotify' || (invalidated && observation.qiangyiReturn))
        requestCurrent()
    }
  }
}
