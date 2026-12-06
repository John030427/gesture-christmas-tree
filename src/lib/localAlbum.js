export function storeAlbum(files) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('gesture-tree-album', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('albums')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const write = files !== undefined
      const tx = db.transaction('albums', write ? 'readwrite' : 'readonly')
      const store = tx.objectStore('albums')
      const op = write ? store.put(files, 'current') : store.get('current')
      tx.oncomplete = () => { db.close(); resolve(write ? files : op.result || []) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  })
}

async function readEntry(entry) {
  if (entry.isFile) return [await new Promise((ok, fail) => entry.file(ok, fail))]
  const reader = entry.createReader(), files = []
  for (;;) {
    const batch = await new Promise((ok, fail) => reader.readEntries(ok, fail))
    if (!batch.length) return files
    for (const child of batch) files.push(...await readEntry(child))
  }
}

export async function droppedFiles(transfer) {
  const fallback = Array.from(transfer.files)
  const entries = Array.from(transfer.items).map(item => item.webkitGetAsEntry?.()).filter(Boolean)
  if (!entries.length) return fallback
  return (await Promise.all(entries.map(readEntry))).flat()
}

export async function readableImages(files) {
  const result = []
  for (const file of files) {
    if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|avif)$/i.test(file.name)) continue
    const image = new Image(), url = URL.createObjectURL(file)
    try {
      image.src = url
      await image.decode()
      result.push(file)
    } catch { /* Skip unreadable files in a mixed selection. */ }
    finally { URL.revokeObjectURL(url) }
  }
  return result
}
