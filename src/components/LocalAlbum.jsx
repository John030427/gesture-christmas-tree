import { useEffect, useRef, useState } from 'react'
import ChristmasTree from './ChristmasTree'
import { droppedFiles, readableImages, storeAlbum } from '../lib/localAlbum'

export default function LocalAlbum() {
  const [photos, setPhotos] = useState(null), [busy, setBusy] = useState(true)
  const [notice, setNotice] = useState('')
  const input = useRef(null), folder = useRef(null), locked = useRef(true)
  function display(files) {
    setPhotos(files.length ? files.map(file => ({ url: URL.createObjectURL(file), caption: file.name })) : null)
  }
  useEffect(() => {
    let live = true
    storeAlbum().then(files => { if (live) display(files) })
      .catch(() => { if (live) setNotice('浏览器存储不可用，仍可临时导入照片。') })
      .finally(() => { if (live) { locked.current = false; setBusy(false) } })
    return () => { live = false }
  }, [])
  useEffect(() => () => photos?.forEach(photo => URL.revokeObjectURL(photo.url)), [photos])

  async function replace(getFiles, reset = false) {
    if (locked.current) return
    locked.current = true; setBusy(true); setNotice('')
    try {
      const files = reset ? [] : await readableImages(await getFiles())
      if (!reset && !files.length) { setNotice('请选择可读取的图片。'); return }
      try { await storeAlbum(files) }
      catch { setNotice('本次更改仅在当前页面有效，浏览器未能保存相册。') }
      display(files)
    } catch { setNotice('读取失败，请重新选择照片或文件夹。') }
    finally { locked.current = false; setBusy(false) }
  }
  function selected(e) {
    const files = Array.from(e.target.files)
    e.target.value = ''
    if (files.length) replace(() => files)
  }
  return <div onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() }}
    onDrop={e => { e.preventDefault(); replace(() => droppedFiles(e.dataTransfer)) }}>
    <ChristmasTree photos={photos || undefined} />
    <section className="album-controls" aria-label="本地相册">
      <strong>{photos ? '本地相册 · ' + photos.length + ' 张' : '示例相册'}</strong>
      <p>拖入照片或文件夹即可替换相册。照片保存在当前浏览器。</p>
      <div className="room-ctrl">
        <button className="btn" disabled={busy} onClick={() => input.current.click()}>选择照片</button>
        <button className="btn ghost" disabled={busy} onClick={() => folder.current.click()}>选择文件夹</button>
        {photos && <button className="btn ghost" disabled={busy} onClick={() => replace(null, true)}>恢复示例</button>}
      </div>
      <input ref={input} hidden multiple type="file" accept="image/*" onChange={selected} />
      <input ref={folder} hidden multiple type="file" webkitdirectory="" onChange={selected} />
      <small role="status">{busy ? '正在读取相册…' : notice}</small>
    </section>
  </div>
}
