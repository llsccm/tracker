import { user } from '../appState/user'

const USER_IDENTITY_MESSAGES = new Set([
  'ClientLoginRep',
  'ClientUserDataCounterNtf',
  'SmsgUpdateTaskListToClient',
  'ClientGuildMemberChangeNtf'
])

export function syncUserIdentity(msg, className) {
  if (user.userID !== 0 || !USER_IDENTITY_MESSAGES.has(className)) return false

  // 渠道服没有 localStorage.SGS_LASTLOGIN_ACCOUNT，通过协议同步身份。
  user.userID = msg.userID
  user.nickname = msg.Nickname || user.nickname || ''
  return true
}
