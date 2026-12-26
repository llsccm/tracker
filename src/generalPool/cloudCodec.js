import { signAsync, verifyAsync } from '@noble/ed25519'
import { validatePoolData } from './local'

const bytes = (value) => new TextEncoder().encode(value)
const digest = (value) => crypto.subtle.digest('SHA-256', bytes(value))
const encode = (data) =>
  btoa(String.fromCharCode(...new Uint8Array(data)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
const decode = (value) =>
  Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))

export async function readPublishCode(file) {
  if (!file || file.size > 128) throw Error('请选择不超过 128 字节的发布码文件')
  const code = (await file.text()).trim()
  if (!/^[a-f0-9]{64}$/.test(code)) throw Error('发布码文件格式错误')
  return code
}

export function checkPublishData(input) {
  const data = validatePoolData(input)
  if (data.error) throw Error(data.error)
  if (data.mode > 9999999 || data.section > 9999999) throw Error('云端名单场次无效')
  if (data.enabledIds.length < 48 || data.enabledIds.length > 2048)
    throw Error('群名单须包含 48 至 2048 名武将')
  return data
}

// 部分浏览器有 Web Crypto，但没有原生 Ed25519。验签失败和密钥错误不触发回退。
async function verifySignature(message, signature, publicKey) {
  try {
    const key = await crypto.subtle.importKey('raw', publicKey, 'Ed25519', false, ['verify'])
    return await crypto.subtle.verify('Ed25519', key, signature, message)
  } catch (error) {
    if (error.name !== 'NotSupportedError') throw error
    return verifyAsync(signature, message, publicKey, { zip215: false })
  }
}

async function signPayload(message, seed) {
  try {
    // RFC 8410 的 Ed25519 PKCS#8 前缀，后接 32 字节种子。
    const pkcs8 = new Uint8Array(48)
    pkcs8.set([48, 46, 2, 1, 0, 48, 5, 6, 3, 43, 101, 112, 4, 34, 4, 32])
    pkcs8.set(seed, 16)
    const key = await crypto.subtle.importKey('pkcs8', pkcs8, 'Ed25519', false, ['sign'])
    return await crypto.subtle.sign('Ed25519', key, message)
  } catch (error) {
    if (error.name !== 'NotSupportedError') throw error
    return signAsync(message, seed)
  }
}

async function verifyPool(token, publicKey) {
  const value = token.replace(/\s/g, '')
  if (
    value.length > 20000 ||
    !/^SG(?:744|_\d{1,7}_\d{1,7})\.\d{13}\.[0-9a-z-]+\.[\w-]{86}$/.test(value)
  )
    throw Error('群名单格式错误')
  const [prefix, time, items, signature] = value.split('.')
  const payload = value.slice(0, value.lastIndexOf('.'))
  if (!(await verifySignature(bytes(payload), decode(signature), decode(publicKey))))
    throw Error('群主签名不匹配，请核对群配置或发布码')

  const [, mode, section] = prefix === 'SG744' ? ['SG', 74, 4] : prefix.split('_')
  const data = checkPublishData({
    format: 'sgsol-pool/v1',
    mode: Number(mode),
    section: Number(section),
    // 云端协议没有来源方案，仅用于复用本地名单校验。
    sourceScheme: 1,
    enabledIds: items.split('-').map((id) => parseInt(id, 36))
  })
  return { ...data, updatedAt: Number(time) }
}

async function groupCipher(groupCode) {
  const raw = await digest('sgsol-group-v1:' + groupCode)
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function openPool(value, config) {
  if (!value || value === 'SG744_EMPTY_V1') return null
  if (value.length > 32000 || !/^P1\.[\w-]{16}\.[\w-]+$/.test(value))
    throw Error('云端数据格式异常')
  const [, iv, ciphertext] = value.split('.')
  let plain
  try {
    const key = await groupCipher(config.groupCode)
    plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: decode(iv) },
      key,
      decode(ciphertext)
    )
  } catch (error) {
    if (error.name === 'NotSupportedError') throw error
    throw Error('群名单解密失败，请核对群配置', { cause: error })
  }
  return verifyPool(new TextDecoder().decode(plain), config.publicKey)
}

export async function sealPool(input, file, config) {
  const { mode, section, enabledIds } = checkPublishData(input)
  const code = await readPublishCode(file)
  const prefix = mode === 74 && section === 4 ? 'SG744' : `SG_${mode}_${section}`
  const ids = enabledIds.map((id) => id.toString(36)).join('-')
  const payload = `${prefix}.${Date.now()}.${ids}`
  const seed = await digest('sgsol-744-sign-v1:' + code)
  const signature = await signPayload(bytes(payload), new Uint8Array(seed))
  const token = payload + '.' + encode(signature)
  const { updatedAt } = await verifyPool(token, config.publicKey)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = await groupCipher(config.groupCode)
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cipher, bytes(token))
  const value = 'P1.' + encode(iv) + '.' + encode(encrypted)
  const hash = await digest('sgsol-textdb-v1:' + code)
  const password = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
  return { updatedAt, value, password }
}
