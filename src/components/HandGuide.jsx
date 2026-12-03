import PropTypes from 'prop-types'
const names = { point: '食指', open: '张开手掌', fist: '握拳', pinch: '捏合', none: '手已入镜，请调整手势' }

export function HandGuide({ hands, pose, instruction, progress, onToggle = hands.toggle }) {
  const active = hands.status === 'on'
  const state = active ? (pose && names[pose] ? '识别中 · ' + names[pose] : '摄像头已开启，请把整只手放进画面') :
    hands.message || '摄像头未开启'
  return <div className="hand-guide">
    <div><strong>{instruction}</strong><small role="status">{state}</small></div>
    <button type="button" className="btn ghost" onClick={onToggle} disabled={hands.status === 'loading'}>
      {active ? '关闭摄像头' : hands.status === 'loading' ? '正在启动…' : hands.status === 'error' ? '重试手势' : '开启手势'}
    </button>
    {progress > 0 && <progress aria-label="手势进度" max="1" value={progress} />}
  </div>
}

HandGuide.propTypes = {
  hands: PropTypes.shape({ status: PropTypes.string.isRequired, toggle: PropTypes.func.isRequired, message: PropTypes.string }).isRequired,
  pose: PropTypes.string, instruction: PropTypes.string.isRequired, progress: PropTypes.number, onToggle: PropTypes.func,
}
