import { logic } from './logic.js'
import { Init } from './dom.js'
import { attachProtocolRecorder } from './recorder'
import { notifyScriptError } from './utils/errorNotifier.js'
import { isPokerPage } from './runtime/environment.js'
import { installProtocolConsole } from './runtime/protocolConsole.js'

function startClassic() {
  console.info(
    '%c三国杀小抄',
    'font-weight: bold; color: white; background-color: #525288; padding: 1px 4px; border-radius: 4px;'
  )

  const moduleQueue = installProtocolConsole()
  if (import.meta.env.DEV) {
    attachProtocolRecorder(moduleQueue)
  }

  main('INIT')
    .then((ready) => {
      if (ready) moduleQueue.push(main)
    })
    .catch((error) => {
      console.error('[INIT] 初始化失败:', error)
      notifyScriptError(error, 'main.INIT')
    })
}

function main() {
  const args = Array.prototype.slice.call(arguments)

  try {
    if (args[0] === 'INIT') return Init()
    return logic(args[args.length - 1])
  } catch (e) {
    console.error(e.message)
    console.error(e.stack)
    notifyScriptError(e, `main.${args[0] || 'logic'}`)
  }
}

if (!isPokerPage()) startClassic()
