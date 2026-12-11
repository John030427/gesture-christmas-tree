# 手势圣诞树

张开手掌，玻璃铃铛、彩球、星星和水滴挂饰在雪中飘落。握拳，同一批挂饰回到树上，蓝绿色粒子沿螺旋彩带聚成一棵带星顶的圣诞树。打开页面就能用鼠标或触屏玩，点击「开启手势」并允许摄像头后即可隔空操作。每件玻璃挂饰里封着一张按造型裁切的照片，透过玻璃就能看到，点击或捏合可查看完整原图。

## 本地运行

安装 Node.js 22 后，在 Windows 双击 [start-local.cmd](start-local.cmd)。首次启动自动安装依赖、构建并打开浏览器。依赖安装后可离线启动。服务只监听本机，在服务窗口按 Ctrl+C 可停止。

其他系统也可以在仓库根目录运行以下命令，再打开 [本机圣诞树](http://127.0.0.1:4173/)。修改照片后重启即可生效，开发时可用 `npm run dev` 开启热更新。

~~~sh
npm ci
npm start
~~~

## 怎么玩

| 操作 | 效果 |
| --- | --- |
| 张开一只手掌 | 散开为挂饰雨 |
| 握拳 | 聚成粒子圣诞树，每件挂饰都能打开对应原图 |
| 伸食指 | 移动光标，指向照片 |
| 用食指快速左右划 | 旋转场景 |
| 对准任意挂饰后捏合拇指和食指 | 打开照片，再捏一次关闭 |
| 点击聚合或散开按钮，拖动场景，点击照片 | 用鼠标或触屏完成相应操作 |

所有手势提示都在画面下方。建议让整只手进入镜头。网页需要支持 WebGL 2 的浏览器。摄像头需要 HTTPS 或 localhost，并由浏览器授权。MediaPipe 在设备上处理画面，模型和 WebAssembly 由本站提供。

## 替换照片

网页下方支持多选照片、导入文件夹，也可以把文件夹拖到场景上。导入会替换当前相册，照片保存在此浏览器的 IndexedDB 中，刷新后自动恢复。点击「恢复示例」即可移除已保存的相册。食指指中挂饰时光标亮起，挂饰放大并暂停飘落；从指向切换到捏合有 300 毫秒容错。

自定义默认相册时，可替换附带的两张原创冬景插画。将要展示的 JPG、PNG 或 WebP 放入 public/memories/，在 src/config.js 的 memories 数组填写文件名和大图说明。卡片会从中间裁切，打开大图能看到完整构图。

~~~js
memories: [
  { src: 'snow-walk.jpg', caption: '那天我们一起踩过的新雪' },
]
~~~

## 构建与部署

~~~sh
npm run build
npm run preview
~~~

构建目录为 dist/，可直接上传到静态托管。使用 Cloudflare Pages 连接此仓库时，选择构建命令 npm run build，输出目录 dist。开发和构建前都会从已安装的 MediaPipe 包复制匹配版本的 WASM。

## 代码与提示词

- src/lib/christmasTree3d.js 管理粒子、雪、彩带、挂饰造型和视线拾取。
- src/lib/gestures.js 处理手部关键点、手势稳定和捏合开始事件。src/lib/hands.js 管理摄像头状态与预览。
- src/components/ChristmasTree.jsx 连接识别结果、场景按钮和照片大图。
- public/models/hand_landmarker.task 是 MediaPipe Hand Landmarker 模型。模型说明见 [Google AI Edge](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker)。
- [可复制的开发与定制提示词](PROMPTS.md)
