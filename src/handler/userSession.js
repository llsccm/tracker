import { initFrame } from '../dom'
import { user } from '@/appState'
import { syncUserIdentity } from './userIdentity'

export function handleUserSession(msg, className) {
  if (!syncUserIdentity(msg, className)) return

  const frameReady = initFrame()
  console.info('[logic] userID: %s', msg.userID)
  frameReady
    .then(() => {
      const uuidElement = document.getElementById('uuid')
      if (uuidElement) uuidElement.textContent = 'id：' + user.userID

      const nicknameElement = document.getElementById('nickName')
      if (nicknameElement) nicknameElement.textContent = '昵称：' + user.nickname
    })
    .catch((error) => {
      console.error('[logic] initFrame failed:', error)
    })
}
