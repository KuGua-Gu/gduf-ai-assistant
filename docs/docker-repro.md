# 复现记录：空目录 → 可演示（本地 + Docker）

> 目的：对应最终交付要求“全新环境复现记录、Docker 持久化证明”。
> 记录人：OCR 与工程（成员 4）。日期：2026-12-01。

## 1. 测试环境

| 项 | 值 |
| --- | --- |
| 操作系统 | Windows 11（10.0.26200） |
| Python | 3.11.5（venv 隔离） |
| Node / npm | 24.21.0 / 11.x（前端构建） |
| Git | 2.56.0 |
| Docker | **本机未安装**（WSL 无发行版）；Docker 路径由 GitHub Actions `Compose smoke` 验证 |

## 2. 方法 A：空目录克隆 + README 本地步骤（已实测）

```powershell
# 1) 空目录克隆（GitHub 直连不稳，使用镜像）
git clone https://gh-proxy.com/https://github.com/KuGua-Gu/gduf-ai-assistant.git gduf-repro
cd gduf-repro

# 2) 安装依赖（README「环境搭建」）
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# 3) 配置 Key（README「环境搭建」第 3 步；本机复用智谱 Key）
Copy-Item .env.example .env   # 填入 LLM_* 与 VISION_*

# 4) 导入演示数据（README「初始化示例数据」）
cd backend
..\.venv\Scripts\python.exe -m app.db.init_db
..\.venv\Scripts\python.exe -m app.db.init_db   # 再跑一次验证幂等

# 5) 启动（README「启动」）
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

实测结果：

| 检查点 | 命令 | 结果 |
| --- | --- | --- |
| 依赖安装 | `pip install -r backend/requirements.txt` | 成功（requirements 已改为 ASCII 注释，见问题记录） |
| 示例数据首次导入 | `python -m app.db.init_db` | `新增 16 条，跳过 0 条，共 16 条` |
| 示例数据重复导入 | 同上再执行 | `新增 0 条，跳过 16 条，共 16 条` |
| 健康检查 | `GET /api/health` | `status=ok`，`llm_configured=true`（配置 Key 后） |
| 文本记账 | `POST /api/chat {"message":"昨天打车 32 块"}` | `intent=record_expense`，生成 1 张确认卡片（交通 32.00 元 / 11-30） |
| 确认入账 | `POST /api/chat/confirm` | `created=1`，`已入账 1 笔` |
| 预算 | `POST /api/chat {"message":"这个月餐饮预算 1500"}` | `已设置好：2026年12月餐饮预算 1500.00 元` |
| OCR 上传 | `POST /api/ocr/upload`（receipt-01.png） | `image_id` 32 位，`size=19561` |
| OCR 识别 | `POST /api/chat {"message":"识别这张小票","image_id":...}` | 卡片 `106.30 / 沙县小吃 / 2026-11-08 / source=ocr` |
| OCR 确认 | `POST /api/chat/confirm` | `created=1` |
| 最终账目 | `GET /api/transactions?limit=200` | **18 条**（16 条种子 + 2 笔新记） |
| 进程重启后 | 停掉 uvicorn 再启动 | **仍 18 条**，`data/uploads/` 中仍有 1 个上传文件 |

## 3. 方法 B：Docker Compose（CI 自动执行，含持久化）

工作流：[`.github/workflows/compose-smoke.yml`](../.github/workflows/compose-smoke.yml)

执行步骤（每次 PR / push main 自动跑）：

1. `cp .env.example .env` → `docker compose config --quiet`（语法校验）
2. `docker compose up -d --build`（多阶段：Node 构建前端 → Python 运行镜像）
3. 轮询 `/api/health`，断言 `status=ok`、`db_writable=true`
4. `GET /` 校验前端静态产物已由 FastAPI 托管
5. `docker compose exec -T app python -m app.db.init_db` → 断言“新增 16 条”
6. `GET /api/transactions` → 断言 16 条
7. OCR：上传 `receipt-01.png` → `/api/chat` 带 `image_id` → `/api/chat/confirm` → 断言 `created=1`
8. **`docker compose restart app`** → 断言 17 条、`/app/data/uploads` 仍有文件
9. **`docker compose down` + `up -d`（删除容器、保留 ./data 绑定挂载）** → 断言仍 17 条
10. 收集 `docker compose ps`、容器日志、各步 JSON 作为 artifact，最后 `down -v` 清理

证据（每次运行的 Actions 页面）：

- 最近一次运行（2026-12-01，PR #12）：<https://github.com/KuGua-Gu/gduf-ai-assistant/actions/runs/46663998256>（conclusion: success）
- 运行记录：Actions → **Compose smoke** → 最新一次 run
- 产物：`compose-smoke-evidence`，包含 `health.json`、`health-after-restart.json`、`health-after-recreate.json`、`seed.txt`、`tx*.json`、`upload.json`、`chat.json`、`confirm-out.json`、`compose-ps.txt`、`compose-logs.txt`

> 说明：本机无 Docker，因此“删除容器重建”的持久化由上述 CI 流程完成；绑定挂载 `./data:/app/data` 在 `down`/`up` 之间保持不变，步骤 9 就是该场景的直接验证。

## 4. 与 README 命令的一致性

| README 写的命令 | 实测 |
| --- | --- |
| `pip install -r backend/requirements.txt` | ✅（需在仓库根目录执行） |
| `cd backend && python -m app.db.init_db` | ✅ 首次 16 条、二次 0 条 |
| `cd backend && uvicorn app.main:app --reload --port 8000` | ✅ 本记录用 `python -m uvicorn`，等价 |
| `cp .env.example .env` + 填 Key | ✅ 未填 Key 时自动降级（规则模型 + OCR 桩） |
| `docker compose up --build` | ✅ 由 CI 执行（本机无 Docker） |

## 5. 已知限制

- 本机无 Docker，Docker 的构建与持久化证据来自 CI（可复跑、可下载 artifact）；
- 合成小票 ≠ 真实拍照，OCR 10/10 仅代表合成样本；
- 若在 Windows 上遇到 `pip` 读取 requirements 报 `UnicodeDecodeError`，说明该版本 pip 用 GBK 解码文件；仓库已将 `requirements.txt` 注释改为 ASCII，避免此问题。
