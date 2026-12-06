# 个人记账与消费分析 AI 助手

2026 GDUF 人工智能工作室二轮考核 · 方向一 · 选题 A
团队仓库：<https://github.com/KuGua-Gu/gduf-ai-assistant>

## 项目简介

用自然语言完成记账、查账和预算管理：一句「午饭 25 元」，Agent 自动解析金额、类别与日期，生成确认卡片，用户确认后才真正入账；也可以直接问「上个月吃饭花了多少」「这个月哪类花得最多」，或设置、查询月度预算。

项目同时打通了小票/支付截图链路：前端上传图片拿到 `image_id` 后随消息提交，Agent 调用 OCR 服务生成草稿，识别缺失的字段会先追问。对套现、伪造流水、代借贷款等越界请求，Agent 在进入模型前直接拒绝。

当前仓库是**可完整运行的全栈应用**：Agent 核心、SQLite 业务层、React 前端、OCR 服务与容器化部署均已合入 `main`，四条链路都能端到端演示。未配置模型 Key 时自动降级为离线规则模型 + OCR 桩，评审现场不依赖外网额度也能跑通全流程。确认入账带幂等保护，重复点击或网络重试不会产生重复账单。

## 四项 MVP 与交付状态

| MVP | 用户路径 | 实现位置 | 状态 |
| --- | --- | --- | --- |
| ① 自然语言记账 | 「午饭 25」→ 确认卡片 → 确认入账 | `agent/orchestrator.py`、`agent/tools.py`、`api/chat.py` | 已验证：含多笔、AA、相对日期、缺字段追问 |
| ② 小票/截图记账 | 上传图片 → OCR 草稿 → 修正 → 确认入账（`source="ocr"`） | `api/ocr.py`、`services/ocr_service.py`、前端上传 | 已验证：合成小票 10/10、拍照退化 5/5、真实账单（本地脱敏）5/5 |
| ③ 消费统计与图表 | 「这个月餐饮花了多少」/ 账单页筛选 / 分类饼图与趋势图 | `get_stats`、`api/stats.py`、`api/transactions.py`、ECharts | 已验证：统计数字来自 SQL，前端可视化 |
| ④ 预算管理 | 「这个月吃饭预算 1500」→ 查询剩余与超支提醒 | `set_budget`、`get_budget_status`、`api/budgets.py` | 已验证：类别/总额预算、余额与超支状态 |

## 评审快速启动（三条路线）

| 路线 | 适用场景 | 命令 |
| --- | --- | --- |
| Docker 一键（推荐） | 评委机无 Python/Node，只要 Docker | `cp .env.example .env` → `docker compose up --build` → 打开 <http://127.0.0.1:8000> |
| 本地全栈 | 现场演示与调试 | `pip install -r backend/requirements.txt` → `cd backend && uvicorn app.main:app --port 8000`；另开终端 `cd frontend && npm ci && npm run dev` → <http://localhost:5173> |
| 无 Key 降级 | 现场无网络/无额度 | 跳过 `.env` 中的 Key，直接启动；Agent 走规则模型、OCR 走桩，`/api/health` 返回 `llm_configured:false` |

评审前可按 [`docs/final-delivery-checklist.md`](docs/final-delivery-checklist.md) 的 10 分钟检查表逐项确认。

## 技术栈

| 层次 | 选型 |
| --- | --- |
| 语言 / 运行时 | Python 3.11 部署基线，本地已验证 3.14.2 |
| Web 框架 | FastAPI 0.115 + Uvicorn 0.34 |
| 数据校验 / 配置 | Pydantic 2.12 + pydantic-settings |
| 存储 | SQLite（Agent 会话记忆 + 业务账单/预算表，WAL 模式；单文件零运维） |
| 大模型 | OpenAI 兼容协议，可切换 DeepSeek / 智谱 GLM / 通义千问（openai SDK 1.59） |
| 测试 | pytest 8.3 |
| 前端 | React 18 + TypeScript 5 + Vite 6 + ECharts 5 + Tailwind 3 + axios（成员 3 已交付） |
| 前端测试 | Vitest 3 + Testing Library + Playwright（27 项单测 + 4 条 E2E，已接入 CI） |
| OCR | 视觉大模型（OpenAI 兼容多模态）+ 无 Key 桩兜底；上传接口 `POST /api/ocr/upload` |

## 目录结构

```text
.
├── README.md                       # 项目说明（成员 1）
├── .env.example                    # 环境变量模板（成员 1）
├── .gitignore                      # 忽略 .env / data/ / *.db 等
├── Dockerfile                      # 运行镜像（成员 4）
├── docker-compose.yml              # 一键启动与数据卷（成员 4）
├── .dockerignore                   # 构建上下文裁剪
├── backend/
│   ├── requirements.txt            # Python 依赖
│   └── app/
│       ├── main.py                 # FastAPI 入口、CORS、统一错误格式（成员 1）
│       ├── config.py               # 环境变量配置（成员 1）
│       ├── agent/                  # Agent 核心（成员 1）
│       │   ├── orchestrator.py     # 意图路由、工具循环、草稿确认、异常兜底
│       │   ├── tools.py            # 工具定义、Schema 导出、参数校验与执行
│       │   ├── llm_client.py       # OpenAI 兼容客户端、重试与用量日志
│       │   ├── mock_llm.py         # 离线规则模型（测试/无 Key 演示）
│       │   ├── memory.py           # SQLite 会话记忆与摘要压缩
│       │   ├── prompts.py          # system prompt、澄清话术
│       │   ├── safety.py           # 越界请求识别
│       │   ├── schemas.py          # 请求/响应、草稿、待确认动作
│       │   ├── categories.py       # 类别体系、金额/日期解析
│       │   └── errors.py           # 异常体系与兜底话术
│       ├── api/
│       │   ├── chat.py             # POST /api/chat、/confirm、DELETE session（成员 1）
│       │   ├── business_schemas.py # 业务 REST 请求/响应模型（成员 2）
│       │   ├── business_deps.py    # 业务 SQLite 服务依赖（成员 2）
│       │   ├── transactions.py     # 账单查询、修改、删除接口（成员 2）
│       │   ├── stats.py            # 消费统计接口（成员 2）
│       │   ├── budgets.py          # 预算设置与查询接口（成员 2）
│       │   ├── ocr.py              # 小票上传接口 POST /api/ocr/upload（成员 4）
│       │   ├── errors.py           # 业务 API 错误类型（成员 2）
│       │   └── deps.py             # Agent / 业务服务装配与降级（成员 1）
│       ├── db/
│       │   ├── __init__.py         # 业务模型导出（成员 2）
│       │   ├── models.py           # 账单与预算表结构（成员 2）
│       │   └── init_db.py          # 示例账单幂等导入命令（成员 2）
│       └── services/
│           ├── contracts.py        # TransactionService / OcrService 协议（成员 1 定义）
│           ├── transaction_service.py # SQLite 账单、统计与预算实现（成员 2）
│           ├── ocr_service.py      # 视觉模型识别 + 桩降级（成员 4）
│           └── stubs.py            # 内存业务桩、OCR 桩（成员 1，供联调）
├── backend/samples/
│   ├── demo_transactions.csv       # 示例账单数据（成员 2）
│   ├── receipts/                   # 合成小票样例 + ground_truth.csv（成员 4）
│   └── receipts_degraded/          # 拍照退化样例（模糊/倾斜/低分辨率/压缩/阴影，成员 4）
├── frontend/                       # 前端工程（成员 3）
│   ├── package.json                # 依赖与脚本（dev / build / test / test:e2e / screenshots）
│   ├── vite.config.ts              # 端口 5173、/api 代理到后端、手动分包
│   ├── vitest.config.ts            # 组件/接口单测（jsdom）
│   ├── playwright.config.ts        # E2E（自动起离线后端 + preview）
│   ├── e2e/                        # desktop.spec.ts / mobile.spec.ts
│   ├── scripts/capture-screenshots.mjs  # 生成 docs/assets 验收截图
│   ├── README.md                   # 前端启动、页面与接口对照、测试与截图
│   └── src/                        # pages / components / api / types / lib / hooks + *.test.tsx
├── tests/
│   ├── conftest.py                 # --mock-llm / --live 开关
│   ├── test_agent.py               # 30 条评测集 + 链路测试
│   ├── test_contract.py            # 跨成员 API 与业务 Protocol 契约
│   ├── test_idempotency.py         # 确认入账幂等：重复提交/并发/旧库迁移（成员 1）
│   ├── test_transaction_service.py # 业务持久化、统计与预算单测（成员 2）
│   ├── test_business_api.py        # 业务 REST 接口与端到端持久化测试（成员 2）
│   ├── test_seed_import.py         # 示例数据幂等导入测试（成员 2）
│   ├── test_ocr_upload.py          # 上传接口校验测试（成员 4）
│   ├── test_ocr_service.py         # 识别解析/重试/降级测试（成员 4）
│   └── agent_cases.json            # 30 条评测用例
├── scripts/
│   ├── demo_seed.py                # 示例账单导入脚本（成员 2）
│   ├── make_receipt_samples.py     # 生成合成小票与标注（成员 4）
│   ├── make_degraded_samples.py    # 生成拍照退化样本，做鲁棒性评测（成员 4）
│   ├── mask_receipt_regions.py     # 真实小票脱敏（区域马赛克，成员 4）
│   ├── check_vision.py             # 视觉模型连通性自检（成员 4）
│   └── eval_ocr.py                 # OCR 准确率评测（成员 4）
└── docs/
    ├── tech-stack.md               # 项目全技术栈与版本矩阵
    ├── api-contract.md             # 接口契约（面向成员 2/3/4）
    ├── agent-design.md             # Agent 设计文档（答辩用）
    ├── agent-slides.md             # PPT 大纲与演示脚本
    ├── integration-checklist.md    # 端到端联调清单
    ├── ocr-eval.md                 # OCR 评测口径与结果（成员 4）
    ├── ocr-slides.md               # OCR 答辩提纲与演示脚本（成员 4）
    ├── lessons-and-issues.md       # 问题与解决记录、未完成项
    ├── handoff-member3.md          # 成员 3 前端交接文档
    ├── frontend-acceptance.md      # 前端浏览器验收记录（截图 + console 结果）
    ├── frontend-slides.md          # 前端产品/交互 PPT 内容（给成员 1）
    ├── mock-defense.md             # 模拟答辩手册（四人讲稿 + 问答库）
    ├── stage2-evidence.md          # 阶段二验证证据汇总（测试/构建/CI/OCR/幂等）
    └── assets/                     # 答辩 PPT 与验收截图
        ├── ocr-slides.pptx
        ├── ocr-integration.png
        └── frontend-{desktop-overview,confirm-card,transactions,stats,budgets,mobile-overview}.png
```

前端页面已由成员 3 交付（`frontend/`，见 [`frontend/README.md`](frontend/README.md)）；OCR 已提供上传接口与视觉识别实现（未配置视觉模型时退回桩实现）；容器化由 `Dockerfile` 与 `docker-compose.yml` 提供。

## 环境搭建

1. 安装 Python 3.11 或更高版本，确认版本：

   ```bash
   python --version
   ```

2. 安装依赖（在仓库根目录执行）：

   ```bash
   pip install -r backend/requirements.txt
   ```

3. 复制环境变量模板并填写模型信息：

   ```bash
   cp .env.example .env
   ```

   `.env` 放在仓库根目录（也支持 `backend/.env`）。至少填写：

   | 变量 | 说明 |
   | --- | --- |
   | `LLM_API_KEY` | 模型服务的 API Key |
   | `LLM_BASE_URL` | OpenAI 兼容接口地址 |
   | `LLM_MODEL` | 模型名称 |
   | `VISION_API_KEY` | 视觉模型 Key（OCR 用；DeepSeek 文本模型不支持图片） |
   | `VISION_BASE_URL` | 视觉模型 OpenAI 兼容地址 |
   | `VISION_MODEL` | 视觉模型名，如 `glm-5.3-flash`、`qwen-vl-plus` |
   | `OCR_MAX_BYTES` | 上传图片大小上限，默认 10MB |

   三家供应商可直接照抄模板中的组合：

   | 供应商 | `LLM_BASE_URL` | `LLM_MODEL` |
   | --- | --- | --- |
   | DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` |
   | 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4` | `glm-5.3-flash` |
   | 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus` |

   其余参数（超时、重试、工具调用上限、记忆窗口）保持默认即可，含义见 `.env.example`。

## 启动

```bash
cd backend
uvicorn app.main:app --reload --port 8000
```

- 接口文档：<http://127.0.0.1:8000/docs>
- 健康检查：`GET http://127.0.0.1:8000/api/health`

未配置 `LLM_API_KEY` 时应用仍可正常启动，Agent 自动降级为离线规则模式，此时健康检查返回：

```json
{"status":"ok","llm_configured":false,"llm_model":"deepseek-chat","ocr_configured":false,"ocr_model":null,"db_writable":true}
```

运行时会自动创建 `data/` 目录与 SQLite 文件（Agent 会话记忆表与业务账单表）。

### 启动前端

需要 Node.js 20+（首次执行先安装依赖）：

```bash
cd frontend
npm install
npm run dev
```

- 页面地址：<http://localhost:5173>
- 开发服务器把 `/api` 代理到 `http://127.0.0.1:8000`，后端需先启动
- 构建产物：`npm run build` → `frontend/dist`；`backend/app/main.py` 会在该目录存在时自动挂载到 `/`，因此构建后只需起 FastAPI 即可打开完整页面
- 前端说明与自测清单：[`frontend/README.md`](frontend/README.md)

## Docker 部署（推荐交付方式）

```bash
# 1. 准备环境变量（可留空，留空时 Agent 用规则模式、OCR 用桩实现）
cp .env.example .env

# 2. 构建并启动
docker compose up --build

# 3. 验证
curl http://127.0.0.1:8000/api/health
# → {"status":"ok","llm_configured":false,...}
# 浏览器打开 http://127.0.0.1:8000/docs
```

- 端口：容器内 8000，映射 `8000:8000`；
- 数据卷：`./data:/app/data`，SQLite 与上传的小票都在里面，重建容器不丢；
- 环境变量：`docker-compose.yml` 通过 `env_file: .env` 注入，仓库只提交 `.env.example`；
- 健康检查：镜像内置 `GET /api/health` 探针（30s 间隔）；
- **Compose 冒烟**：`.github/workflows/compose-smoke.yml` 会在 PR/push 时自动构建、导入 16 条种子、跑 OCR 上传→对话→确认，并验证 **重启 / 删除容器重建后数据仍在**；步骤与证据见 [`docs/docker-repro.md`](docs/docker-repro.md)。

只用 Docker、不用 compose：

```bash
docker build -t gduf-ai-assistant .
docker run -p 8000:8000 --env-file .env -v ./data:/app/data gduf-ai-assistant
```

## 初始化示例数据

示例账单位于 `backend/samples/demo_transactions.csv`，日期使用相对今天的天数偏移，
保证演示数据始终覆盖当前时间附近。进入后端目录后执行：

```bash
cd backend
python -m app.db.init_db
```

当前 Windows 虚拟环境可直接执行：

```powershell
cd backend
..\.venv\Scripts\python.exe -m app.db.init_db
```

使用 Docker Compose 时，在仓库根目录执行：

```bash
docker compose up --build -d
docker compose exec -T app python -m app.db.init_db
```

再次执行同一条 `docker compose exec` 命令，预期输出“新增 0 条、跳过 16 条”。
这样无需进入容器，也不会因为重复启动或重复演示而产生重复账单。

导入器使用 CSV 中的稳定 `seed_key` 作为幂等键。重复执行相同命令时，已经导入的
示例账单会自动跳过，不会产生重复数据。首次执行预期新增 16 条：

```text
示例数据导入完成：新增 16 条，跳过 0 条，共 16 条。
```

再次执行预期：

```text
示例数据导入完成：新增 0 条，跳过 16 条，共 16 条。
```

可选参数：

| 参数 | 说明 |
| --- | --- |
| `--csv PATH` | 指定其他示例 CSV 文件 |
| `--db-path PATH` | 覆盖本次初始化使用的 SQLite 路径 |
| `--anchor-date YYYY-MM-DD` | 固定相对日期基准，便于可复现演示 |

## 小票 OCR

链路：`POST /api/ocr/upload` 上传图片 → 拿到 `image_id` → `POST /api/chat` 带上 `image_id` → Agent 生成 OCR 草稿 → 用户确认入账。

```bash
# 1. 上传（返回 image_id）
curl -X POST http://127.0.0.1:8000/api/ocr/upload -F "file=@backend/samples/receipts/receipt-01.png"

# 2. 让 Agent 识别（把上一步的 image_id 填进去）
curl -X POST http://127.0.0.1:8000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "识别这张小票", "image_id": "<上一步的 image_id>"}'

# 3. 确认入账（把上一步返回的 session_id 与 pending_actions 原样回传）
```

- 配置了 `VISION_API_KEY` + `VISION_MODEL` 时走视觉大模型识别；
- 未配置时自动退回 `StubOcrService`（固定样例），保证评审无 Key 也能演示完整链路；
- 识别失败（图片模糊、模型超时）会返回可读提示，不会 500。

合成样例与评测：

```bash
# 0. 配好 .env 后先验证 Key 是否可用（识别一张样例小票）
python scripts/check_vision.py

# 生成 10 张合成小票 + ground_truth.csv（仅生成时需要 pillow）
pip install pillow
python scripts/make_receipt_samples.py

# 配置 .env 后跑准确率评测（金额 ±0.01、商户包含、日期相等）
python scripts/eval_ocr.py

# 鲁棒性评测：合成拍照退化（模糊/倾斜/低分辨率/压缩/阴影），当前 5/5
python scripts/make_degraded_samples.py
python scripts/eval_ocr.py --dir backend/samples/receipts_degraded

# 真实小票先脱敏（区域马赛克）再纳入评测
python scripts/mask_receipt_regions.py --image raw.png --out backend/samples/receipts_real/real-01.png --box 20,30,300,40
```

评测口径与当前结果见 [`docs/ocr-eval.md`](docs/ocr-eval.md)：合成 10/10、拍照退化 5/5、真实账单（本地脱敏）5/5。

前后端联调截图（真实浏览器上传 → 确认卡片 → 账单列表）：[`docs/assets/ocr-integration.png`](docs/assets/ocr-integration.png)。

## 测试

```bash
# 离线：不联网、不写生产库，使用规则模型与内存业务桩
pytest tests/test_agent.py --mock-llm

# 跨成员契约：API 字段、错误码与业务 Protocol
pytest tests/test_contract.py --mock-llm

# OCR：上传接口与识别服务（替身客户端，不联网）
pytest tests/test_ocr_upload.py tests/test_ocr_service.py --mock-llm

# 确认入账幂等：重复提交、同额不同卡片、并发写入、旧库迁移
pytest tests/test_idempotency.py --mock-llm

# 真实模型评测：需在 .env 中配置 Key，结果写入 tests/live_report.md
pytest tests/test_agent.py --live

# 前端：组件/页面/接口单测 + 浏览器 E2E（自动起离线后端，无需手工开服务）
cd frontend && npm ci && npm run test && npx playwright test
```

前端测试为 **27 passed**（Vitest）+ **4 passed**（Playwright：桌面 3 条 + 移动端 1 条），E2E 会检查浏览器 console 无 error。

离线结果为 **97 passed, 1 skipped**（30 条评测集 + Agent/契约/兜底测试 + 8 项 SQLite 业务单测 + 6 项业务 API 测试 + 3 项示例数据导入测试 + 6 项 OCR 上传测试 + 12 项 OCR 识别测试 + 3 项健康检查测试 + 5 项确认入账幂等测试通过；真实模型评测项按设计跳过）。`--live` 只跑 30 条评测集，按意图一致率统计并生成报告，通过率阈值 50%。

### 确认入账幂等

重复点击「确认入账」、网络超时重试或并发提交同一张卡片，都不会产生重复账单：

- `POST /api/chat` 返回的 `pending_actions[].action_id` 是确认卡片的唯一 ID，前端原样回传；
- 后端把它作为幂等键写入 `transactions.idempotency_key`（唯一索引），已存在则跳过；
- 确认响应新增 `skipped`，前端以 `created + skipped > 0` 判定成功；
- 并发重复提交由数据库唯一索引兜底，捕获冲突后重新查重补写；旧库启动时自动补列建索引。

实测同一张卡片连续确认 3 次：`created/skipped` 为 `1/0 → 0/1 → 0/1`，账单总数只 +1。设计细节见 [`docs/agent-design.md`](docs/agent-design.md#9-确认入账幂等设计阶段二)，证据见 [`docs/stage2-evidence.md`](docs/stage2-evidence.md)。

### CI 与手动 Live 评测

- 每次 push `main` 或向 `main` 提 PR，GitHub Actions 自动运行离线回归，不消耗模型额度。
- Live 评测为手动任务：仓库 **Settings → Secrets and variables → Actions** 添加 `LLM_API_KEY`（可选 `LLM_BASE_URL`、`LLM_MODEL`），然后在 **Actions → CI → Run workflow** 勾选 `live` 运行，报告作为 `live-report` 产物上传。

## 已验证功能

| 功能 | 对应测试项 | 说明 |
| --- | --- | --- |
| 文本记账草稿确认 | `record-01` ~ `record-10`、`test_confirm_flow_writes_and_query` | 一句话解析金额/类别/日期，生成确认卡片；确认后入账并可查询 |
| 多笔与 AA | `record-03`、`record-04` | 一条消息多笔生成多张卡片；AA 只记用户实际支付金额，备注写入「和同事 AA」 |
| 查账统计 | `query-01` ~ `query-07`、`test_confirm_flow_writes_and_query` | `get_stats` 汇总、`query_transactions` 明细，支持时间范围与类别 |
| 预算设置与查询 | `budget-01` ~ `budget-04` | 类别/总额预算设置，预算余额与超支检查 |
| 澄清追问 | `clarify-01` ~ `clarify-04`、`test_clarification_merges_previous_draft`、`test_clarification_limit` | 缺字段逐项追问，补充信息合并进草稿，同一字段超过两轮给出固定引导 |
| 越界拒绝 | `refuse-01` ~ `refuse-03`、`test_safety_refusal_has_no_tool_call` | 套现、伪造流水、贷款口子等请求不进入模型，直接拒绝且不产生待确认动作 |
| OCR 上传 | `test_ocr_upload.py` | 上传返回 `image_id`、扩展名/文件头/大小校验、空文件拒绝 |
| OCR 识别 | `test_ocr_service.py`、`test_ocr_draft_requires_review` | JSON/代码块解析、脏输出与空响应重试、字段规范化、模型报错降级、无 Key 退回桩、缺日期追问后出卡；合成 10 张评测 10/10 三项全对 |
| 多轮记忆 | `test_memory_compaction` | 超过窗口两倍自动压缩摘要，上下文保留摘要 + 最近窗口消息 |
| 确认入账幂等 | `test_idempotency.py` | 同一 `action_id` 重复提交只入账一次；同额不同卡片不误伤；并发由唯一索引兜底；旧库自动补列迁移 |
| API 契约 | `test_api_contract` | chat → confirm → 查询 → 参数错误 422 → 清空会话全链路 |
| SQLite 业务层 | `test_transaction_service.py` | 账单原子写入、闭区间查询、三类统计、金额精度、预算 UPSERT 与状态 |
| 业务 REST API | `test_business_api.py` | 账单筛选/修改/删除、统计、预算、404/422 及 Agent 确认后端到端持久化 |
| 示例数据导入 | `test_seed_import.py` | CSV 校验、重复执行幂等、跨日期基准幂等、非法 seed_key 拒绝 |
| 真实模型联调 | 手动验证（`glm-5.3-flash`） | 「昨天打车 32 块」→ 交通 32.00 元确认卡片；「这个月交通花了多少」→ 32.00 元，数字来自 SQL |
| 异常兜底 | `test_llm_unavailable_fallback`、`test_output_format_fallback`、`test_context_overflow_fallback`、`test_tool_execution_error_fallback`、`test_tool_argument_validation`、`test_tool_call_limit` | 模型不可用/输出格式异常/上下文超长/写库失败均有可读话术；非法参数被拦截；工具调用总次数不超过 4 次 |

## 已知问题与未完成部分

- **前端已补自动化测试**：四页交互由 27 项 Vitest（确认卡片状态机、错误处理、上传预校验）与 4 条 Playwright（记账→确认→账单可见、统计/预算、OCR 确认、移动端）覆盖；本机默认用 Edge 跑 E2E，CI 用 Chromium。真机 iOS Safari 的文件选择与日期控件仍建议人工确认。
- **小票上传已联调**：前端已对接 `POST /api/ocr/upload`（预校验 JPG/PNG/WEBP 与 10MB 上限），上传 → 识别 → 确认链路已走通；配置 `VISION_API_KEY` 后为真实识别，未配置时退回固定样例桩。
- **OCR 依赖外部视觉模型**：配置 `VISION_API_KEY` / `VISION_MODEL` 后走真实识别；未配置时自动退回 `StubOcrService`（固定样例，便于无 Key 演示），此时识别结果不来自上传图片。
- **Docker 镜像与持久化验证在 CI**：`Docker` workflow 构建镜像并冒烟 `/api/health`、`/api/ocr/upload`；`Compose smoke` workflow 额外验证“导入 16 条种子 → OCR 确认 → 重启/重建容器后数据仍在”。本机无 Docker 环境时以 CI 结果与 `docs/docker-repro.md` 为准。
- **live 评测需自备 Key**：`--live` 依赖 `.env` 中的真实模型配置，未配置时测试自动跳过。

## 团队分工

| 成员 | 姓名 / GitHub | 负责模块 | 关键交付 | 主要 PR |
| --- | --- | --- | --- | --- |
| 成员 1 | 陈志恒 · [@czh1009](https://github.com/czh1009) | Agent 核心、整体集成与交付 | 编排器、工具层、LLM 客户端、多轮记忆、Prompt、越界识别、异常兜底、HTTP 接口与契约、30 条评测集、CI、README 与交付文档 | [#1](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/1) [#2](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/2) [#3](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/3) |
| 成员 2 | 古晁诚 · [@KuGua-Gu](https://github.com/KuGua-Gu) | 业务与数据 | 账单/预算表结构、`SqliteTransactionService`、统计/账单/预算 REST 接口、示例数据幂等导入 | [#4](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/4) |
| 成员 3 | 李少杰 · [@LiSJie11223](https://github.com/LiSJie11223) | 前端交互 | 对话/账单/统计/预算四页、确认卡片、ECharts 图表、前端构建与静态托管对接 | [#5](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/5) [#10](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/10) |
| 成员 4 | 罗勇彬 · [@20miaomiao20](https://github.com/20miaomiao20) | OCR 与工程 | 视觉 OCR 服务与上传接口、合成小票评测 10/10、Docker/Compose 与镜像 CI、前端 `lib` 修复、文档材料 | [#6](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/6) [#7](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/7) [#8](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/8) [#9](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/9) |

逐 PR 的改动范围、Git 作者身份核对与贡献说明见 [`docs/team-contributions.md`](docs/team-contributions.md)。

## API 与文档

- 全技术栈与版本来：[`docs/tech-stack.md`](docs/tech-stack.md)
- 接口契约（字段表、错误码、Tool 入参、业务 Protocol）：[`docs/api-contract.md`](docs/api-contract.md)
- Agent 设计文档（架构、时序、Prompt、兜底、评测）：[`docs/agent-design.md`](docs/agent-design.md)
- 答辩 PPT 大纲与演示脚本：[`docs/agent-slides.md`](docs/agent-slides.md)
- 前端交接文档（成员 3 → 其他成员）：[`docs/handoff-member3.md`](docs/handoff-member3.md)
- 前端浏览器验收记录（截图、步骤、console 结果）：[`docs/frontend-acceptance.md`](docs/frontend-acceptance.md)
- 前端产品/交互 PPT 内容（给成员 1）：[`docs/frontend-slides.md`](docs/frontend-slides.md)
- OCR 评测口径与结果：[`docs/ocr-eval.md`](docs/ocr-eval.md)
- OCR 答辩提纲（4 页 PPT + 演示脚本）：[`docs/ocr-slides.md`](docs/ocr-slides.md)
- OCR 答辩 PPT（4 页，可并入团队 PPT）：[`docs/assets/ocr-slides.pptx`](docs/assets/ocr-slides.pptx)
- 前后端联调截图（上传小票 → 确认卡片 → 入账）：[`docs/assets/ocr-integration.png`](docs/assets/ocr-integration.png)
- 前端验收截图（总览/确认卡片/账单/统计/预算/移动端）：`docs/assets/frontend-*.png`
- 问题与解决记录、未完成项：[`docs/lessons-and-issues.md`](docs/lessons-and-issues.md)
- 复现记录（空目录 + Docker 持久化证据）：[`docs/docker-repro.md`](docs/docker-repro.md)
- 阶段二验证证据（测试/构建/CI/OCR/幂等）：[`docs/stage2-evidence.md`](docs/stage2-evidence.md)
- 模拟答辩手册（四人讲稿与问答）：[`docs/mock-defense.md`](docs/mock-defense.md)
- 团队贡献矩阵与 Git 作者核对：[`docs/team-contributions.md`](docs/team-contributions.md)
- 最终交付检查清单与仓库审计结果：[`docs/final-delivery-checklist.md`](docs/final-delivery-checklist.md)
- 成员 2 数据层最终复核：[`docs/member2-data-verification.md`](docs/member2-data-verification.md)
- 团队答辩 PPT（16 页，含整体目录/架构/Agent/可靠性/总结）：[`docs/assets/team-slides.pptx`](docs/assets/team-slides.pptx)
- 在线接口文档：启动后访问 `http://127.0.0.1:8000/docs`

## 密钥安全说明

- `.env` 已写入 `.gitignore`（同时忽略 `data/`、`*.db`、`tests/live_report.md`），**不要提交**。
- 仓库只保留 `.env.example` 占位模板，其中的 `sk-your-key-here` 会被识别为未配置。
- 模型调用日志只输出脱敏后的 Key（保留前 4 位，其余以 `***` 代替），异常信息中的 Key 也会被替换。
- 若 Key 曾误提交，请立即在供应商控制台吊销并更换。
