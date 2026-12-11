import PropTypes from 'prop-types'
import { useEffect, useRef, useState } from 'react'
import { config } from '../config'
import { onHandFrame, useHandPreview, useHands } from '../lib/hands'
import { HandGuide } from './HandGuide'

const samplePhotos = (config.memories || []).filter(photo => photo.src).map(p => ({ ...p, url: './memories/' + p.src }))

// 回忆圣诞树：张开手掌，树和合照一起散成照片云；握拳，聚回发光的圣诞树
export default function ChristmasTree({ onDone, photos = samplePhotos }) {
  const stage = useRef(null), video = useRef(null), cursor = useRef(null), dialog = useRef(null), api = useRef(null)
  const drag = useRef(null), completed = useRef(false)
  const [mode, setMode] = useState('loading') // loading | ready | error
  const [gathered, setGathered] = useState(false), [opened, setOpened] = useState(null)
  const [pose, setPose] = useState(null)
  const hands = useHands()
  useHandPreview(video, hands.status === 'on')

  useEffect(() => {
    let dead = false
    setOpened(null); setMode('loading')
    import('../lib/christmasTree3d.js')
      .then(m => dead ? null : m.createChristmasTree(stage.current, { photos }))
      .then(a => { if (dead) a?.dispose(); else { api.current = a; setMode('ready') } })
      .catch(err => { console.error('圣诞树加载失败：', err); if (!dead) setMode('error') })
    return () => { dead = true; api.current?.dispose(); api.current = null }
  }, [photos])

  useEffect(() => {
    api.current?.setGather(gathered)
    if (gathered && !completed.current) { completed.current = true; onDone?.() }
  }, [gathered, mode, onDone])
  useEffect(() => { if (opened !== null) dialog.current?.showModal() }, [opened])

  // 手势：握拳聚成树，张开手掌散开，食指指向当光标，左右快划旋转，捏合看照片 / 关照片
  useEffect(() => {
    if (hands.status !== 'on') { setPose(null); if (cursor.current) cursor.current.hidden = true; api.current?.hoverAt(null); return }
    let aimed = null
    return onHandFrame(frame => {
      setPose(frame.hand ? frame.gesture : null)
      if (!frame.hand) { aimed = null; cursor.current.hidden = true; api.current?.hoverAt(null); return }
      if (opened !== null) { if (frame.pinchStart) dialog.current?.close(); return }
      if (frame.gesture === 'fist') setGathered(true)
      if (frame.gesture === 'open') setGathered(false)
      const aiming = frame.gesture === 'point' || frame.gesture === 'pinch'
      cursor.current.hidden = !aiming
      if (!aiming) { if (['fist', 'open'].includes(frame.gesture)) aimed = null; api.current?.hoverAt(null); return }
      const { x, y } = frame.cursor
      cursor.current.style.left = 100 * x + '%'; cursor.current.style.top = 100 * y + '%'
      const idx = api.current?.hoverAt(x, y)
      cursor.current.classList.toggle('on-photo', idx != null && idx >= 0)
      if (frame.gesture === 'point' && Math.abs(frame.swipe) > 1.1) api.current?.fling(frame.swipe * 1.2)
      const now = performance.now()
      if (frame.gesture === 'point' && idx >= 0 && idx != null) aimed = { idx, time: now }
      if (frame.pinchStart) {
        const selected = aimed && now - aimed.time <= 300 ? aimed.idx : idx
        if (selected != null && selected >= 0) setOpened(selected)
      }
    })
  }, [hands.status, opened, gathered, photos])

  // 鼠标 / 触屏：拖动旋转，点一下照片看大图
  const norm = e => { const r = stage.current.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] }
  function down(e) { drag.current = { x: e.clientX, dist: 0, id: e.pointerId, t: performance.now() }; api.current?.setDragging(true) }
  function move(e) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) { if (e.pointerType === 'mouse' && hands.status !== 'on') api.current?.hoverAt(...norm(e)); return }
    const dx = e.clientX - d.x; d.x = e.clientX; d.dist += Math.abs(dx)
    if (d.dist > 5) { e.currentTarget.setPointerCapture?.(e.pointerId); api.current?.rotateBy(dx * 0.009); d.v = dx * 0.06 }
  }
  function up(e) {
    const d = drag.current; drag.current = null; api.current?.setDragging(false)
    if (!d) return
    if (d.dist <= 5) { const idx = api.current?.pickAt(...norm(e)); if (idx != null && idx >= 0) setOpened(idx) }
    else if (d.v) api.current?.fling(d.v)
  }

  const photo = opened !== null ? photos[opened] : null
  return <section className="room-scene" aria-labelledby="tree-title">
    <h2 id="tree-title" className="h2">回忆星球 · 圣诞树</h2>
    <div className="roomstage tree-stage" ref={stage} data-shape={gathered ? 'tree' : 'scattered'}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onPointerLeave={e => { if (e.pointerType === 'mouse' && hands.status !== 'on') api.current?.hoverAt(null) }}
      role="img" aria-label="由发光粒子组成的圣诞树，粉青白的彩带螺旋绕上去，树顶有星星，张开手掌后封着照片的玻璃铃铛、彩球、星星和水滴挂饰在雪中飘落">
      {mode === 'loading' && <p className="boxmsg">圣诞树正在亮起来…</p>}
      {mode === 'error' && <p className="boxmsg">请开启浏览器硬件加速，或使用支持 WebGL 2 的浏览器。</p>}
      <p className="tree-title-text" aria-hidden="true">Merry Christmas</p>
      <i className="tree-cursor" ref={cursor} hidden />
      <video ref={video} className={'camview' + (hands.status === 'on' ? ' on' : '')} playsInline muted aria-hidden="true" />
    </div>
    <HandGuide hands={hands} pose={pose} instruction="张掌让圣诞挂饰飘落，握拳把它们挂回树上。" />
    <p className="hint">伸食指移动光标，左右快划旋转。指向任意挂饰，光标亮起后捏合看照片，再捏一次关闭。也可以直接点击挂饰。</p>
    <div className="room-ctrl"><button className="btn" type="button" disabled={mode !== 'ready'} onClick={() => setGathered(v => !v)}>
      {gathered ? '散开挂饰' : '聚成圣诞树'}
    </button></div>
    {photo && <dialog className="tree-dialog" ref={dialog} aria-label="合照大图" onClose={() => setOpened(null)}
        onClick={e => { if (e.target === e.currentTarget) dialog.current.close() }}>
      <figure><small>再捏合一次关闭照片</small><img src={photo.url} alt="回忆合照" />
        {photo.caption && <figcaption>{photo.caption}</figcaption>}
        <button className="btn" onClick={() => dialog.current.close()}>关闭照片</button>
      </figure>
    </dialog>}
  </section>
}

ChristmasTree.propTypes = {
  photos: PropTypes.arrayOf(PropTypes.shape({ url: PropTypes.string.isRequired, caption: PropTypes.string })),
  onDone: PropTypes.func,
}
