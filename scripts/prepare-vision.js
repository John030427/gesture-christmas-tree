import { cp } from 'node:fs/promises'

await cp('node_modules/@mediapipe/tasks-vision/wasm', 'public/mediapipe', { recursive: true })
