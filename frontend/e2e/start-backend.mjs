/**
 * 启动 E2E 专用后端（离线规则模式 + 独立临时数据库）。
 * DB/上传目录都放在 e2e/.tmp，每次启动清空，保证测试可重复。
 */
import { spawn } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..', '..')
const tmp = join(here, '.tmp')

rmSync(tmp, { recursive: true, force: true })
mkdirSync(tmp, { recursive: true })

const port = process.env.E2E_BACKEND_PORT ?? '8010'
const python = process.env.PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3')

const child = spawn(
  python,
  ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', port],
  {
    cwd: join(repoRoot, 'backend'),
    env: {
      ...process.env,
      DB_PATH: join(tmp, 'app.db'),
      OCR_UPLOAD_DIR: join(tmp, 'uploads'),
      // 强制离线规则模式，避免 CI/本机 .env 里的 Key 影响断言。
      LLM_API_KEY: '',
      VISION_API_KEY: '',
      LOG_LEVEL: 'WARNING',
    },
    stdio: 'inherit',
  },
)

function shutdown(signal) {
  if (!child.killed) child.kill(signal)
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('exit', () => shutdown('SIGTERM'))

child.on('exit', (code) => {
  process.exit(code ?? 0)
})
