// 手势识别：摄像头画面只在本机浏览器里处理，不录制、不上传。
// 模型和 wasm 都放在项目自己的 public/ 里，国内网络也能加载。

const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

// 根据 21 个手部关键点判断手势。纯函数，方便单独测试。
// 返回 { name: 'open'|'fist'|'point'|'pinch'|'none', pinchRatio, tip:{x,y} }
export function classify(lm) {
  const wrist = lm[0]
  const palm = d(wrist, lm[9]) || 1e-6
  // 手指伸直：指尖到手腕的距离明显大于指根到手腕的距离
  const ext = (tip, mcp) => d(wrist, lm[tip]) / (d(wrist, lm[mcp]) || 1e-6) > 1.55
  const index = ext(8, 5), middle = ext(12, 9), ring = ext(16, 13), pinky = ext(20, 17)
  const count = index + middle + ring + pinky
  const pinchRatio = d(lm[4], lm[8]) / palm
  // 捏合时食指是半弯的；握拳时食指完全收进去，靠这个区分两者
  const indexHalf = d(wrist, lm[8]) / (d(wrist, lm[5]) || 1e-6) > 1.15
  let name = 'none'
  if (pinchRatio < 0.32 && indexHalf && !(middle && ring && pinky)) name = 'pinch'
  else if (count >= 4) name = 'open'
  else if (count === 0) name = 'fist'
  else if (index && count === 1) name = 'point'
  return { name, pinchRatio, tip: { x: lm[8].x, y: lm[8].y } }
}

// 连续几帧里出现最多的手势才算数，避免抖动
export class Stabilizer {
  constructor(size = 5, need = 3) { this.buf = []; this.size = size; this.need = need; this.value = 'none' }
  push(name) {
    this.buf.push(name); if (this.buf.length > this.size) this.buf.shift()
    const c = {}; for (const n of this.buf) c[n] = (c[n] || 0) + 1
    const [best, n] = Object.entries(c).sort((a, b) => b[1] - a[1])[0]
    if (n >= this.need) this.value = best
    return this.value
  }
}

// 打开摄像头 + 加载模型 + 每帧识别。onFrame 每帧回调 { gesture, cursor, swipe, pinchStart, hand }
export class GestureTracker {
  constructor(video, onFrame, onError) {
    this.video = video; this.onFrame = onFrame; this.onError = onError
    this.stab = new Stabilizer(); this.running = false
    this.cursor = { x: 0.5, y: 0.5 }; this.lastTip = null; this.lastT = 0; this.prev = 'none'
  }
  async start(onCameraReady) {
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
    if (this.stopped) { this.stop(); return }
    this.video.srcObject = this.stream
    await this.video.play()
    onCameraReady()

    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
    const base = new URL('./mediapipe', location.href).href
    const model = new URL('./models/hand_landmarker.task', location.href).href
    const fileset = await FilesetResolver.forVisionTasks(base)
    const opts = d => ({ baseOptions: { modelAssetPath: model, delegate: d }, runningMode: 'VIDEO', numHands: 1 })
    if (this.stopped) return
    // Leave the GPU available for the cake renderer, including on WebGL-limited devices.
    this.lm = await HandLandmarker.createFromOptions(fileset, opts('CPU'))
    if (this.stopped) { this.stop(); return }
    this.running = true
    this.loop()
  }
  loop = () => {
    if (!this.running) return
    const v = this.video
    if (v.readyState >= 2 && v.currentTime !== this.vt) {
      this.vt = v.currentTime
      const now = performance.now()
      let res
      try { res = this.lm.detectForVideo(v, now) }
      catch (err) { this.onError(err); return }
      const lm = res.landmarks?.[0]
      let gesture = 'none', swipe = 0, hand = false
      if (lm) {
        hand = true
        const c = classify(lm)
        gesture = this.stab.push(c.name)
        // 画面是镜像的：x 取反，用户往右手就往右
        const tx = 1 - c.tip.x, ty = c.tip.y
        const mx = Math.min(1, Math.max(0, (tx - 0.15) / 0.7)), my = Math.min(1, Math.max(0, (ty - 0.12) / 0.66))
        this.cursor.x += (mx - this.cursor.x) * 0.45; this.cursor.y += (my - this.cursor.y) * 0.45
        if (this.lastTip && now - this.lastT < 200) swipe = (tx - this.lastTip) / ((now - this.lastT) / 1000)
        this.lastTip = tx; this.lastT = now
      } else {
        gesture = this.stab.push('none'); this.lastTip = null
      }
      const pinchStart = gesture === 'pinch' && this.prev !== 'pinch'
      this.prev = gesture
      this.onFrame({ gesture, cursor: { ...this.cursor }, swipe, pinchStart, hand })
    }
    this.raf = requestAnimationFrame(this.loop)
  }
  stop() {
    this.stopped = true; this.running = false; cancelAnimationFrame(this.raf)
    this.stream?.getTracks().forEach(t => t.stop())
    this.video.srcObject = null
    this.lm?.close?.(); this.lm = null
  }
}
