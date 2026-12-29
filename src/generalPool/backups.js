import { validatePoolData } from './local'

const storeName = 'backups'

// 每次操作持有一个短连接。等事务完成再提示成功，避免把请求成功误作已落盘。
async function transact(mode, operation) {
  let db
  try {
    db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('dxc-general-pool', 1)
      let blocked = false
      request.onupgradeneeded = () => {
        request.result.createObjectStore(storeName, { keyPath: 'id', autoIncrement: true })
      }
      request.onblocked = () => {
        blocked = true
        reject()
      }
      request.onerror = () => reject()
      request.onsuccess = () => {
        if (blocked) request.result.close()
        else resolve(request.result)
      }
    })
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode)
      const request = operation(tx.objectStore(storeName))
      tx.oncomplete = () => resolve({ value: request.result })
      tx.onabort = () => reject()
    })
  } catch {
    return { error: '本地备份操作失败，请检查浏览器存储权限和空间。仍可使用 JSON 文件' }
  } finally {
    db?.close()
  }
}

export function listPoolBackups() {
  return transact('readonly', (store) => store.getAll())
}

export async function savePoolBackup(input) {
  const data = validatePoolData(input)
  if (data.error) return data
  return transact('readwrite', (store) => store.add({ createdAt: Date.now(), data }))
}

export async function renamePoolBackup(id, name) {
  // 同一事务内读取并更新，避免用旧列表重新写入已删除的备份。
  const result = await transact('readwrite', (store) => {
    const request = store.get(id)
    request.onsuccess = () => {
      const record = request.result
      if (record) store.put({ ...record, name: name.trim() })
    }
    return request
  })
  if (result.error) return result
  if (!result.value) return { error: '备份已删除，请重新展开本地备份' }
  return { value: id }
}

export function deletePoolBackup(id) {
  return transact('readwrite', (store) => store.delete(id))
}
