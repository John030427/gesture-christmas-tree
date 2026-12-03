// 全站共用一个手势识别：在吹蜡烛那一幕开过摄像头，到回忆星球就不用再开一次。
import { useEffect, useState } from 'react'
import { GestureTracker } from './gestures'

let tracker = null
let status = 'off' // off | loading | on | error
let message = ''
const frameListeners = new Set()
const statusListeners = new Set()

function setStatus(s, msg = '') {
  status = s; message = msg
  statusListeners.forEach(fn => fn({ status, message }))
}

export async function startHands() {
  if (tracker || status === 'loading') return
  if (!navigator.mediaDevices?.getUserMedia) { setStatus('error', '这个浏览器不能用摄像头，用按钮或手指也可以玩。'); return }
  setStatus('loading', '请在浏览器弹窗中允许使用摄像头。')
  const video = document.createElement('video')
  video.playsInline = true; video.muted = true
  function failed(err) {
    if (tracker !== tr) return
    tr.stop(); tracker = null
    console.warn('手势识别中断', err)
    const reason = { NotAllowedError: '摄像头权限未开启。请在网站权限中允许摄像头后重试。', NotFoundError: '没有找到摄像头。可以用下方按钮操作。', NotReadableError: '摄像头被占用。关闭其他使用摄像头的应用后重试。' }
    setStatus('error', reason[err?.name] || '手势识别启动失败，请重试。也可以使用下方按钮。')
  }
  const tr = new GestureTracker(video, f => frameListeners.forEach(fn => fn(f)), failed)
  tracker = tr
  try {
    await tr.start(() => { if (tracker === tr) setStatus('loading', '已打开摄像头，正在加载手势模型…') })
    if (tracker === tr) setStatus('on')
  } catch (err) { failed(err) }
}

export function stopHands() {
  tracker?.stop(); tracker = null; setStatus('off')
}

// 订阅每一帧的手势；返回取消订阅的函数
export function onHandFrame(fn) { frameListeners.add(fn); return () => frameListeners.delete(fn) }
export function handStream() { return tracker?.stream || null }

// React 里用：拿到当前状态，以及开关
export function useHands() {
  const [s, setS] = useState({ status, message })
  useEffect(() => { statusListeners.add(setS); setS({ status, message }); return () => statusListeners.delete(setS) }, [])
  return { ...s, start: startHands, stop: stopHands, toggle: () => (tracker ? stopHands() : startHands()) }
}

// 把摄像头画面接到一个 <video> 上做小预览
export function useHandPreview(videoRef, on) {
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    v.srcObject = on ? handStream() : null
    if (on) v.play().catch(() => {})
  }, [on, videoRef])
}
