import { sleep } from '@/utils'

export function configureViewport(globalConfig) {
  window.padding = globalConfig.padding || 0
  // 每次读取都按当前视口扣除侧栏，避免 Electron 最大化/还原时读到旧宽度。
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    enumerable: true,
    get() {
      const padding = Math.max(0, Number(window.padding) || 0)
      return document.documentElement.clientWidth - padding
    }
  })
}

export async function waitForFrameEnvironment() {
  while (true) {
    if (
      typeof JSZipUtils !== 'undefined' &&
      typeof CtrUtil !== 'undefined' &&
      typeof CtrUtil?.Ctr?.Ofb_Dec !== 'undefined' &&
      typeof ChannelUtils !== 'undefined' &&
      document.getElementById('bgDiv')
    ) {
      return
    }

    await sleep(1000)
  }
}
