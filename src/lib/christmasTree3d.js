// 回忆圣诞树（three.js）：发光粒子树 + 粉青白螺旋彩带 + 树顶星星 + 底部旋转光环 + 下雪。
// 张掌时照片飘落，聚合时照片淡出，显示粒子树。
import * as THREE from 'three'

const TAU = Math.PI * 2
const rnd = (a, b) => a + Math.random() * (b - a)
const hex = h => new THREE.Color(h)

const VS = `
attribute vec3 aTree; attribute vec3 aCloud; attribute vec3 color; attribute float size; attribute float seed;
uniform float uBlend; uniform float uTime; uniform float uScale;
varying vec3 vColor; varying float vTw;
void main() {
  // 每颗粒子有自己的延迟，聚拢/散开时像一阵风卷过去
  float k = clamp(uBlend * 1.7 - seed * 0.7, 0.0, 1.0);
  k = k * k * (3.0 - 2.0 * k);
  // 散开时绕 y 轴慢慢漂
  float a = uTime * 0.06 * (1.0 - k) + seed * 0.3 * (1.0 - k);
  vec3 c = vec3(aCloud.x * cos(a) - aCloud.z * sin(a), aCloud.y + sin(uTime * 0.7 + seed * 20.0) * 0.04, aCloud.x * sin(a) + aCloud.z * cos(a));
  vec3 p = mix(c, aTree, k);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vTw = 0.65 + 0.35 * sin(uTime * 2.6 + seed * 60.0);
  vColor = color;
  gl_PointSize = size * uScale * vTw / -mv.z;
  gl_Position = projectionMatrix * mv;
}`
const VS_STATIC = `
attribute vec3 color; attribute float size; attribute float seed;
uniform float uTime; uniform float uScale;
varying vec3 vColor; varying float vTw;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vTw = 0.7 + 0.3 * sin(uTime * 3.0 + seed * 50.0);
  vColor = color;
  gl_PointSize = size * uScale * vTw / -mv.z;
  gl_Position = projectionMatrix * mv;
}`
const FS = `
uniform float uOpacity;
varying vec3 vColor; varying float vTw;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(vColor * (0.45 + 0.6 * vTw) * a * uOpacity, 1.0);
}`

const H0 = -1.15, H1 = 1.3, R0 = 1.0 // 树底、树顶的高度，树底半径
const radiusAt = y => R0 * (1 - (y - H0) / (H1 - H0))

function cloudPoint(r0 = 0.6, r1 = 2.6) {
  const u = rnd(-1, 1), a = rnd(0, TAU), r = rnd(r0, r1), s = Math.sqrt(1 - u * u)
  return [s * Math.cos(a) * r, u * r * 0.75 + 0.1, s * Math.sin(a) * r]
}

function makeMorphPoints(list, uniforms) {
  const n = list.length, tree = new Float32Array(n * 3), cloud = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), seed = new Float32Array(n)
  list.forEach((p, i) => { tree.set(p.tree, i * 3); cloud.set(p.cloud, i * 3); col.set([p.c.r, p.c.g, p.c.b], i * 3); size[i] = p.s; seed[i] = Math.random() })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(tree.slice(), 3)) // 只用来算包围盒
  g.setAttribute('aTree', new THREE.BufferAttribute(tree, 3)); g.setAttribute('aCloud', new THREE.BufferAttribute(cloud, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6)
  return new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))
}

function cardTexture(url, onLoad) {
  // 白边拍立得：先画一张白卡，照片加载好后裁成 3:4 画上去
  const c = document.createElement('canvas'); c.width = 300; c.height = 380
  const g = c.getContext('2d')
  g.fillStyle = '#fff6e6'; g.fillRect(0, 0, 300, 380)
  g.fillStyle = '#d9cbb3'; g.fillRect(16, 16, 268, 300)
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
  if (url) {
    const im = new Image()
    im.onload = () => {
      const want = 268 / 300, a = im.width / im.height
      let sw = im.width, sh = im.height, sx = 0, sy = 0
      if (a > want) { sw = im.height * want; sx = (im.width - sw) / 2 } else { sh = im.width / want; sy = (im.height - sh) / 2 }
      g.drawImage(im, sx, sy, sw, sh, 16, 16, 268, 300); tex.needsUpdate = true; onLoad?.()
    }
    im.src = url
  }
  return tex
}

export function createChristmasTree(container, { photos = [], cardCount = 16 } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1))
  renderer.setClearColor(0x05060d)
  container.appendChild(renderer.domElement)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50)
  const root = new THREE.Group(); scene.add(root)
  const uniforms = { uBlend: { value: 0 }, uTime: { value: 0 }, uScale: { value: 300 }, uOpacity: { value: 1 } }
  const small = Math.min(container.clientWidth, container.clientHeight) < 500

  // 树身：圆锥里的蓝绿光点，越靠外越密
  const body = []
  for (let i = 0; i < (small ? 3800 : 5200); i++) {
    const y = H0 + Math.pow(Math.random(), 1.15) * (H1 - H0), r = radiusAt(y) * Math.pow(Math.random(), 0.45), a = rnd(0, TAU)
    const c = hex(['#2f6f9e', '#4b93c2', '#6fb7d6', '#9fd6ea', '#3f7fb0'][i % 5]); if (Math.random() < 0.06) c.set('#ffffff')
    body.push({ tree: [Math.cos(a) * r, y, Math.sin(a) * r], cloud: cloudPoint(), c, s: rnd(0.014, 0.024) })
  }
  // 螺旋彩带：粉 → 青 → 白 循环
  const ribbon = [], turns = 4.6, bands = [hex('#ff8fd6'), hex('#59dcff'), hex('#ffffff'), hex('#d78bff')]
  for (let i = 0; i < (small ? 3000 : 4200); i++) {
    const t = Math.random(), y = H0 + 0.05 + t * (H1 - H0 - 0.12), a = t * turns * TAU, r = radiusAt(y) + 0.07 + rnd(-0.015, 0.015)
    const band = (t * 7) % 4, c = bands[Math.floor(band)].clone().lerp(bands[(Math.floor(band) + 1) % 4], band % 1)
    ribbon.push({ tree: [Math.cos(a) * r, y + rnd(-0.035, 0.035), Math.sin(a) * r], cloud: cloudPoint(0.4, 2.4), c, s: rnd(0.02, 0.032) })
  }
  root.add(makeMorphPoints(body, uniforms), makeMorphPoints(ribbon, uniforms))

  // 底部光环：几圈粉紫色的粒子，一直在转（两种状态都在）
  const ringN = small ? 1600 : 2400, rp = new Float32Array(ringN * 3), rc = new Float32Array(ringN * 3), rs = new Float32Array(ringN), rsd = new Float32Array(ringN)
  for (let i = 0; i < ringN; i++) {
    const a = rnd(0, TAU), band = Math.random() < 0.55 ? rnd(1.15, 1.3) : rnd(0.55, 1.1)
    rp.set([Math.cos(a) * band, H0 - 0.08 + rnd(-0.015, 0.015), Math.sin(a) * band], i * 3)
    const c = hex(band > 1.12 ? '#ff6fd1' : '#c79bff').lerp(hex('#ffffff'), Math.random() * 0.25); rc.set([c.r, c.g, c.b], i * 3); rs[i] = rnd(0.016, 0.03); rsd[i] = Math.random()
  }
  const ringGeo = new THREE.BufferGeometry()
  ringGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3)); ringGeo.setAttribute('color', new THREE.BufferAttribute(rc, 3))
  ringGeo.setAttribute('size', new THREE.BufferAttribute(rs, 1)); ringGeo.setAttribute('seed', new THREE.BufferAttribute(rsd, 1))
  const staticMat = new THREE.ShaderMaterial({ vertexShader: VS_STATIC, fragmentShader: FS, uniforms, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
  const ring = new THREE.Points(ringGeo, staticMat); scene.add(ring)

  // 雪：一直往下飘
  const snowN = small ? 1100 : 1700, sp = new Float32Array(snowN * 3), sc = new Float32Array(snowN * 3).fill(0.9), ss = new Float32Array(snowN), ssd = new Float32Array(snowN), sv = new Float32Array(snowN)
  for (let i = 0; i < snowN; i++) { sp.set([rnd(-3.5, 3.5), rnd(-2, 2.6), rnd(-3, 2)], i * 3); ss[i] = rnd(0.012, 0.03); ssd[i] = Math.random(); sv[i] = rnd(0.002, 0.006) }
  const snowGeo = new THREE.BufferGeometry()
  snowGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3)); snowGeo.setAttribute('color', new THREE.BufferAttribute(sc, 3))
  snowGeo.setAttribute('size', new THREE.BufferAttribute(ss, 1)); snowGeo.setAttribute('seed', new THREE.BufferAttribute(ssd, 1))
  scene.add(new THREE.Points(snowGeo, staticMat))

  // 树顶星星
  const starTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')
    const gl = g.createRadialGradient(128, 128, 0, 128, 128, 128); gl.addColorStop(0, 'rgba(255,250,235,.9)'); gl.addColorStop(0.25, 'rgba(255,230,180,.35)'); gl.addColorStop(1, 'rgba(255,230,180,0)')
    g.fillStyle = gl; g.fillRect(0, 0, 256, 256)
    g.fillStyle = '#fffdf5'; g.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 22 : 54, a = k * Math.PI / 5 - Math.PI / 2; g.lineTo(128 + r * Math.cos(a), 128 + r * Math.sin(a)) } g.closePath(); g.fill()
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
  })()
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  star.position.set(0, H1 + 0.12, 0); star.scale.setScalar(0.55); root.add(star)

  // 合照卡片：散开时飘落，聚拢时淡出
  const cards = [], pickables = []
  scene.add(new THREE.HemisphereLight(0xfff2cf, 0x62455e, 1.8))
  const keyLight = new THREE.DirectionalLight(0xffe4ac, 3)
  keyLight.position.set(-2, 4, 3); scene.add(keyLight)
  const profile = [[0.079,-0.055],[0.089,-0.05],[0.09,-0.042],[0.072,-0.031],
    [0.059,0.005],[0.055,0.035],[0.046,0.052],[0.027,0.065],[0,0.068]]
  const shell = new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)), 32)
  const loopGeometry = new THREE.TorusGeometry(0.023, 0.005, 8, 24)
  const beadGeometry = new THREE.SphereGeometry(0.023, 12, 10)
  const hitGeometry = new THREE.SphereGeometry(0.105, 12, 8)
  const invisible = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })

  const n = photos.length ? Math.max(cardCount, photos.length) : cardCount
  for (let i = 0; i < n; i++) {
    const photo = photos.length ? photos[i % photos.length] : null
    const tex = cardTexture(photo ? photo.url : null)
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.38), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }))
    const t = (i + 0.5) / n, y = H0 + 0.25 + t * (H1 - H0 - 0.55), a = t * 3.3 * TAU + 0.6, r = radiusAt(y) + 0.06
    const cloud = new THREE.Vector3(...cloudPoint(0.9, 2.2)); cloud.y = THREE.MathUtils.clamp(cloud.y, -1.0, 1.45)
    m.userData = { index: photo ? i % photos.length : -1, tree: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), cloud, hover: 0, seed: Math.random() }
    const border = new THREE.Mesh(new THREE.PlaneGeometry(0.318, 0.398),
      new THREE.MeshBasicMaterial({ color: 0xffcf75, side: THREE.DoubleSide }))
    border.position.z = -0.002
    border.visible = false
    m.add(border)
    m.userData.border = border
    m.userData.fallTime = 0
    const gold = new THREE.MeshPhongMaterial({ color: 0xeab253, specular: 0xfff7dd, shininess: 74, side: THREE.DoubleSide })
    const bell = new THREE.Group()
    const handle = new THREE.Mesh(loopGeometry, gold), clapper = new THREE.Mesh(beadGeometry, gold)
    handle.position.y = 0.087; clapper.position.y = -0.061
    bell.add(new THREE.Mesh(shell, gold), handle, clapper)
    const hit = new THREE.Mesh(hitGeometry, invisible)
    hit.userData.card = m
    bell.add(hit)
    root.add(m, bell); cards.push(m); pickables.push(m, hit)
    Object.assign(m.userData, { bell, gold })
  }

  // 状态
  let blend = 0, target = 0, yaw = 0, spin = 0, raf = 0, visible = true, hover = null, last = performance.now(), dragging = false
  const t0 = performance.now(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  function resize() {
    const w = container.clientWidth, h = container.clientHeight
    renderer.setSize(w, h, false); camera.aspect = w / h
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const dist = Math.max(4.2, 1.9 / (tanH * Math.min(1, camera.aspect)))
    camera.position.set(0, 0.35, dist); camera.lookAt(0, 0.05, 0); camera.updateProjectionMatrix()
    uniforms.uScale.value = renderer.domElement.height / (2 * tanH)
  }
  resize(); const ro = new ResizeObserver(resize); ro.observe(container)
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) loop() }); io.observe(container)

  const tmp = new THREE.Vector3()
  function loop() {
    if (!visible) { raf = 0; return }
    const now = performance.now(), dt = Math.min(0.06, (now - last) / 1000); last = now
    const t = (now - t0) / 1000
    blend += (target - blend) * (calm ? 1 : 1 - Math.exp(-dt * 1.8))
    uniforms.uBlend.value = blend; uniforms.uTime.value = t
    if (!dragging && !hover) { yaw += (spin + (calm ? 0 : 0.18 + 0.12 * blend)) * dt; spin *= Math.exp(-dt * 1.5) }
    root.rotation.y = yaw
    ring.rotation.y = -t * 0.35
    star.material.opacity = Math.max(0, blend * 1.4 - 0.4); star.material.rotation = Math.sin(t * 0.8) * 0.2
    // 雪
    for (let i = 0; i < snowN; i++) { sp[i * 3 + 1] -= calm ? 0 : sv[i]; sp[i * 3] += Math.sin(t + ssd[i] * 20) * 0.001; if (sp[i * 3 + 1] < -2) sp[i * 3 + 1] = 2.6 }
    snowGeo.attributes.position.needsUpdate = true
    // 卡片：在树上和云里之间插值；散开时朝向镜头

    cards.forEach(m => {
      const u = m.userData, k0 = THREE.MathUtils.clamp(blend * 1.6 - u.seed * 0.6, 0, 1), k = k0 * k0 * (3 - 2 * k0)
      const highlighted = hover === m && !target
      u.border.visible = highlighted
      if (!highlighted) u.fallTime += dt
      const fallTime = u.fallTime
      tmp.copy(u.cloud); if (!calm) {
        const cycle = (u.seed + fallTime * (0.034 + u.seed * 0.015)) % 1
        tmp.y = 1.65 - cycle * 3.25
        tmp.x += Math.sin(fallTime * 0.68 + u.seed * 9) * 0.17
        m.material.opacity = Math.min(1, cycle * 12, (1 - cycle) * 12) * (1 - k)
      } else m.material.opacity = 1 - k
      m.visible = m.material.opacity > 0.012
      m.position.lerpVectors(tmp, u.tree, k)
      const bellScale = THREE.MathUtils.smoothstep(k, 0.38, 0.94)
      u.bell.visible = bellScale > 0.01
      u.bell.position.copy(m.position)
      u.bell.rotation.z = calm ? 0 : Math.sin(t * 1.3 + u.seed * 12) * 0.09
      u.bell.scale.setScalar(bellScale * (hover === m ? 1.25 : 1))
      u.gold.emissive.setHex(hover === m ? 0x845010 : 0x211304)
      if (!m.visible) return
      u.hover += ((hover === m ? 1 : 0) - u.hover) * 0.2
      m.scale.setScalar((1.35 - 0.85 * k) * (1 + u.hover * 0.25))
      m.lookAt(camera.position)
      m.rotateZ(calm ? 0 : Math.sin(fallTime * 0.75 + u.seed * 13) * 0.13)
    })
    renderer.render(scene, camera)
    raf = requestAnimationFrame(loop)
  }
  loop()

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
  function pick(nx, ny) {
    ndc.set(nx * 2 - 1, -(ny * 2 - 1)); ray.setFromCamera(ndc, camera)
    for (const { object } of ray.intersectObjects(pickables, false)) {
      const card = object.userData.card
      if (card) {
        if (card.userData.bell.visible && card.userData.bell.scale.x > 0.5) return card
      } else if (object.visible && object.material.opacity > 0.25) return object
    }
    return null
  }

  return {
    setGather(v) { target = v ? 1 : 0; if (v) hover = null },
    rotateBy(dx) { yaw += dx },
    setDragging(v) { dragging = v },
    fling(v) { hover = null; spin = THREE.MathUtils.clamp(v, -3, 3) },
    // 归一化坐标（0~1）下的照片；返回合照序号，-1 表示占位卡，null 表示没点中
    hoverAt(nx, ny) { hover = nx == null ? null : pick(nx, ny); return hover ? hover.userData.index : null },
    pickAt(nx, ny) { const m = pick(nx, ny); return m ? m.userData.index : null },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect()
      scene.traverse(o => { o.geometry?.dispose(); const m = o.material; if (m) { m.map?.dispose(); m.dispose() } })
      renderer.dispose(); renderer.domElement.remove()
    },
  }
}
