import { globalConfig } from '../appState/state'
import { user } from '../appState/user'

export function handleUserProfileSkin(msg) {
  if (!globalConfig.blockSkinStateSwitch) return
  if (msg.ProtoObj?.nickname_usertempid === user.userID) return
  // 动态三国秀
  if (msg.Info) msg.Info.IsUseDySkinShow = false
}
