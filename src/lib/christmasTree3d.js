// 回忆圣诞树（three.js）：发光粒子树 + 粉青白螺旋彩带 + 树顶星星 + 底部旋转光环 + 下雪。
// 张掌时玻璃挂饰在雪中飘落，握拳时挂回粒子树上，每件挂饰里封着一张照片。
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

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

// 玻璃挂饰：物理材质的薄壁淡色玻璃，带折射和环境反光；照片是封在挂饰中间的一张相片。
// HAZE 是玻璃的乳白程度：0 为完全清透，调高后照片更朦胧，指向挂饰时会变回清透。
const HAZE = 0

// 摄影棚反射环境：玻璃和金属上那几块亮窗一样的反光，是看起来像真东西的关键
function studioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment()
  const texture = pmrem.fromScene(room, 0.04).texture
  pmrem.dispose(); room.dispose()
  return texture
}

// 正方形照片。竖图稍微往上取，人像的脸更容易留在挂饰中间。原图仍然留在相册里。
function photoTextures(photos) {
  const cache = new Map()
  return photos.map(({ url }) => {
    if (cache.has(url)) return cache.get(url)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 512
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    const image = new Image()
    image.onload = () => {
      const w = image.naturalWidth, h = image.naturalHeight, side = Math.min(w, h)
      canvas.getContext('2d').drawImage(image, (w - side) / 2, (h - side) * (h > w ? .35 : .5), side, side, 0, 0, 512, 512)
      texture.needsUpdate = true
    }
    image.src = url
    cache.set(url, texture)
    return texture
  })
}

function starOutline(outer = 0.105, inner = 0.047) {
  const shape = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + i * Math.PI / 5, radius = i % 2 ? inner : outer
    shape[i ? 'lineTo' : 'moveTo'](radius * Math.cos(angle), radius * Math.sin(angle))
  }
  shape.closePath()
  return shape
}

// 旋转体轮廓先过一条样条，玻璃的外形才圆润
const smooth = profile => new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(64)
const lathe = profile => new THREE.LatheGeometry(smooth(profile), 64)

// 相片按旋转体轮廓往里收一点，正好装在玻璃里
function insetOutline(profile, inset) {
  const right = smooth(profile).filter(p => p.x > inset + 0.004).map(p => new THREE.Vector2(p.x - inset, p.y))
  const shape = new THREE.Shape(right)
  for (let i = right.length - 1; i >= 0; i--) shape.lineTo(-right[i].x, right[i].y)
  shape.closePath()
  return shape
}

// 照片铺满造型外框：取中间的正方形
function photoCard(shape, [cx, cy, size]) {
  const geometry = new THREE.ShapeGeometry(shape, 48)
  const pos = geometry.attributes.position, uv = geometry.attributes.uv
  for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + (pos.getX(i) - cx) / size, 0.5 + (pos.getY(i) - cy) / size)
  return geometry
}

// 挂饰金属帽：一圈压纹
function crimpedCap(r, h) {
  const geometry = new THREE.CylinderGeometry(r, r * 1.08, h, 64, 3)
  const pos = geometry.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), d = Math.hypot(x, z)
    if (d < r * 0.98) continue
    const k = 1 + 0.045 * Math.cos(Math.atan2(z, x) * 18)
    pos.setX(i, x * k); pos.setZ(i, z * k)
  }
  geometry.computeVertexNormals()
  return geometry
}

// 四种挂饰：body 是玻璃外形，card 是里面的照片，box 是照片外框，tints 是轮流使用的玻璃颜色
function ornamentDesigns() {
  const metal = new THREE.MeshStandardMaterial({ color: 0xf0cd84, metalness: 1, roughness: 0.14, envMapIntensity: 2 })
  const loop = new THREE.TorusGeometry(0.016, 0.0022, 10, 32)
  function fitting(geometry, y) {
    const mesh = new THREE.Mesh(geometry, metal)
    mesh.position.y = y
    return mesh
  }

  const bellProfile = [[0.093,-0.06],[0.094,-0.054],[0.084,-0.044],[0.07,-0.03],[0.061,-0.01],[0.056,0.014],
    [0.054,0.036],[0.047,0.055],[0.033,0.069],[0.016,0.077],[0.001,0.079]]
  const dropProfile = [[0.001,-0.138],[0.01,-0.12],[0.027,-0.09],[0.046,-0.056],[0.059,-0.026],[0.063,-0.002],
    [0.059,0.024],[0.047,0.047],[0.031,0.064],[0.018,0.074],[0.001,0.078]]
  const circle = new THREE.Shape(); circle.absarc(0, 0, 0.077, 0, TAU)
  const ball = { body: new THREE.SphereGeometry(0.08, 64, 48), card: circle, box: [0, 0, 0.15],
    parts: [fitting(crimpedCap(0.021, 0.022), 0.083), fitting(loop, 0.104)],
    tints: ['#ffffff', '#ffd9df', '#d6ecff', '#fff0c9'] }
  const bell = { body: lathe(bellProfile), card: insetOutline(bellProfile, 0.005), box: [0, 0.01, 0.17],
    parts: [fitting(new THREE.SphereGeometry(0.013, 24, 16), -0.064), fitting(crimpedCap(0.012, 0.012), 0.084), fitting(loop, 0.101)],
    tints: ['#fff0c9', '#ffd9df', '#ffffff', '#e9e0ff'] }
  const star = { body: new THREE.ExtrudeGeometry(starOutline(), { depth: 0.024, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 4 }).translate(0, 0, -0.012),
    card: starOutline(0.104, 0.046), box: [0, 0.004, 0.19],
    parts: [fitting(loop, 0.128)],
    tints: ['#fff4d6', '#d6ecff', '#ffffff', '#fff0c9'] }
  const drop = { body: lathe(dropProfile), card: insetOutline(dropProfile, 0.005), box: [0, -0.03, 0.13],
    parts: [fitting(crimpedCap(0.016, 0.018), 0.083), fitting(loop, 0.1), fitting(new THREE.SphereGeometry(0.006, 16, 12), -0.141)],
    tints: ['#e9e0ff', '#dcf5e8', '#ffd9df', '#ffffff'] }
  for (const design of [ball, bell, star, drop]) design.card = photoCard(design.card, design.box)
  return [bell, ball, star, drop]
}

function glassMaterial(tint) {
  return new THREE.MeshPhysicalMaterial({
    color: tint, metalness: 0, roughness: 0.04, transmission: 1 - HAZE, thickness: 0.006, ior: 1.45,
    clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.6, depthWrite: false,
  })
}

export function createChristmasTree(container, { photos = [], cardCount = 12 } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1))
  renderer.setClearColor(0x090f1a)
  renderer.toneMapping = THREE.NeutralToneMapping
  container.appendChild(renderer.domElement)
  const scene = new THREE.Scene()
  const backdrop = document.createElement('canvas')
  backdrop.width = backdrop.height = 256
  const bg = backdrop.getContext('2d')
  const light = bg.createRadialGradient(122,138,0,122,138,172)
  light.addColorStop(0, '#1b3540'); light.addColorStop(0.48, '#10232f'); light.addColorStop(1, '#090f1a')
  bg.fillStyle = light; bg.fillRect(0,0,256,256)
  scene.background = new THREE.CanvasTexture(backdrop)
  scene.background.colorSpace = THREE.SRGBColorSpace
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50)
  const root = new THREE.Group(); scene.add(root)
  const uniforms = { uBlend: { value: 0 }, uTime: { value: 0 }, uScale: { value: 300 }, uOpacity: { value: 1 } }
  const small = Math.min(container.clientWidth, container.clientHeight) < 500
  renderer.transmissionResolutionScale = small ? 0.75 : 1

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
  const snowN = small ? 420 : 720, sp = new Float32Array(snowN * 3), sc = new Float32Array(snowN * 3).fill(0.9), ss = new Float32Array(snowN), ssd = new Float32Array(snowN), sv = new Float32Array(snowN)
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
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
  star.position.set(0, H1 + 0.12, 0); star.scale.setScalar(0.55); root.add(star)

  // 玻璃挂饰：散开时在雪中飘落，聚拢时挂回树上，每件对应一张照片
  const cards = [], pickables = []
  scene.environment = studioEnvironment(renderer)
  scene.add(new THREE.HemisphereLight(0xfff2cf, 0x3a3150, 0.5))
  const keyLight = new THREE.DirectionalLight(0xffe4ac, 2)
  keyLight.position.set(-2, 4, 3); scene.add(keyLight)
  const designs = ornamentDesigns()
  const textures = photoTextures(photos)
  const hitGeometry = new THREE.SphereGeometry(0.115, 12, 8)
  const invisible = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })

  const n = photos.length ? Math.max(cardCount, photos.length) : cardCount
  for (let i = 0; i < n; i++) {
    // 每轮四件挂饰换一次造型顺序，同一张照片会出现在不同造型里
    const round = Math.floor(i / designs.length), design = designs[(i + round) % designs.length]
    const index = photos.length ? i % photos.length : -1
    const t = (i + 0.5) / n, y = H0 + 0.25 + t * (H1 - H0 - 0.55), a = t * 3.3 * TAU + 0.6, r = radiusAt(y) + 0.06
    const angle = i * TAU / n
    const cloud = new THREE.Vector3(1.45 * Math.cos(angle), 1.45 - 2.9 * ((i * 0.618034) % 1),
      1.05 * Math.sin(angle))
    const seed = (i * 0.618034 + 0.11) % 1
    const glass = glassMaterial(design.tints[round % design.tints.length])
    const m = new THREE.Group()
    const hit = new THREE.Mesh(hitGeometry, invisible)
    m.add(...design.parts.map(part => part.clone()), new THREE.Mesh(design.body, glass), hit)
    let print = null
    if (index >= 0) {
      print = new THREE.MeshBasicMaterial({ map: textures[index], color: 0xd9d9d9, toneMapped: false })
      m.add(new THREE.Mesh(design.card, print))
    }
    m.userData = { index, glass, print, tree: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), cloud, hover: 0, seed, fallTime: 0 }
    root.add(m); cards.push(m); pickables.push(hit)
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
    // 挂饰：在树上和云里之间插值；始终朝向镜头

    cards.forEach(m => {
      const u = m.userData, k0 = THREE.MathUtils.clamp(blend * 1.6 - u.seed * 0.6, 0, 1), k = k0 * k0 * (3 - 2 * k0)
      const highlighted = hover === m
      let edge = 1
      if (!highlighted) u.fallTime += dt
      const fallTime = u.fallTime
      tmp.copy(u.cloud); if (!calm) {
        const cycle = (u.seed + fallTime * (0.034 + u.seed * 0.015)) % 1
        tmp.y = 1.65 - cycle * 3.25
        tmp.x += Math.sin(fallTime * 0.68 + u.seed * 9) * 0.17
        edge = Math.min(1, cycle * 12, (1 - cycle) * 12)
      }
      m.position.lerpVectors(tmp, u.tree, k)
      u.hover += ((highlighted ? 1 : 0) - u.hover) * 0.2
      u.glass.roughness = THREE.MathUtils.lerp(0.04, 0.01, u.hover)
      u.glass.transmission = THREE.MathUtils.lerp(1 - HAZE, 1, u.hover)
      if (u.print) u.print.color.setScalar(THREE.MathUtils.lerp(0.85, 1, u.hover))
      const scale = THREE.MathUtils.lerp(2.85 * edge, 1.38, k)
      m.visible = scale > 0.025
      m.scale.setScalar(scale * (1 + u.hover * 0.26))
      m.lookAt(camera.position)
      m.rotateZ(calm ? 0 : Math.sin(fallTime * 1.2 + u.seed * 12) * 0.16)
    })
    renderer.render(scene, camera)
    raf = requestAnimationFrame(loop)
  }
  loop()

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
  function pick(nx, ny) {
    ndc.set(nx * 2 - 1, -(ny * 2 - 1)); ray.setFromCamera(ndc, camera)
    for (const { object } of ray.intersectObjects(pickables, false)) {
      if (object.parent.visible && object.parent.scale.x > 0.24) return object.parent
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
      const geometries = new Set(), materials = new Set()
      scene.traverse(o => {
        if (o.geometry) geometries.add(o.geometry)
        if (o.material) for (const material of [].concat(o.material)) materials.add(material)
      })
      geometries.forEach(g => g.dispose())
      materials.forEach(m => { m.map?.dispose(); m.dispose() })
      new Set(textures).forEach(texture => texture.dispose())
      scene.environment.dispose(); scene.background.dispose(); renderer.dispose(); renderer.domElement.remove()
    },
  }
}
