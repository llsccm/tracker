export function installProtocolConsole(pageWindow = window) {
  const moduleQueue = []
  pageWindow._SGSMODULE = moduleQueue

  const originalConsole = pageWindow.console
  pageWindow.console = new Proxy(originalConsole, {
    set(target, prop, value, receiver) {
      if (prop === 'log') return true
      return Reflect.set(target, prop, value, receiver)
    }
  })

  Object.defineProperty(originalConsole, 'log', {
    value(...args) {
      const msg = args[0]
      if (
        pageWindow._debug &&
        msg != null &&
        typeof msg === 'object' &&
        msg.className !== 'decodeSSCChatmsgNtf'
      ) {
        originalConsole.info(...args)
      }
      moduleQueue.forEach((fn) => fn?.(...args))
    },
    writable: true,
    configurable: true,
    enumerable: true
  })

  return moduleQueue
}
