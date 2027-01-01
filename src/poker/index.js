import {
  getDoudizhuSnapshot,
  handleDoudizhuMessage,
  isDoudizhuTrackerActive,
  subscribeDoudizhuViewMount
} from '../handler/doudizhu'
import { shouldHandleDoudizhuMessage } from '../handler/doudizhuProtocol'
import { syncUserIdentity } from '../handler/userIdentity'
import { handleUserProfileSkin } from '../handler/userProfileSkin'
import { attachProtocolRecorder } from '../recorder'
import { mountPokerRecorderControls } from '../recorder/pokerUi'
import { isPokerPage } from '../runtime/environment'
import { installProtocolConsole } from '../runtime/protocolConsole'
import { notifyScriptError } from '../utils/errorNotifier'
import { createPokerHints } from './hints'
import { requestPokerHint } from './hintClient'

const hints = createPokerHints(getDoudizhuSnapshot, requestPokerHint)

function handleMessage(...args) {
  const message = args[args.length - 1]
  if (!message) return
  const className = message.ClassName ?? message.className
  try {
    syncUserIdentity(message, className)
    if (className === 'ClientUserbaseinfoRep' || className === 'ClientUserdetailRep') {
      handleUserProfileSkin(message)
    }
    if (shouldHandleDoudizhuMessage(className, isDoudizhuTrackerActive())) {
      handleDoudizhuMessage(message)
    }
    hints.handleMessage(message)
  } catch (error) {
    console.error('[poker] 协议处理失败:', error)
    notifyScriptError(error, `poker.${className}`)
  }
}

function mountPokerControls() {
  const { recorderContainer } = hints.mount()
  if (import.meta.env.DEV) mountPokerRecorderControls(recorderContainer)
}

function startPoker() {
  // 宿主依赖该环境标记输出协议，与经典版 Init 保持一致。
  window.WDVerSion = '1.0.0'
  const moduleQueue = installProtocolConsole()
  subscribeDoudizhuViewMount(hints.setViewMounted)
  window.__dxcPokerHints = {
    configure: hints.configure,
    getSnapshot: hints.getSnapshot,
    getSkillCounts: hints.getSkillCounts,
    submit: hints.submit,
    getState: hints.getState
  }
  if (import.meta.env.DEV) {
    attachProtocolRecorder(moduleQueue)
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountPokerControls, { once: true })
  } else {
    mountPokerControls()
  }
  moduleQueue.push(handleMessage)
  console.info('三国杀小抄 poker 已启动')
}

if (isPokerPage()) startPoker()
