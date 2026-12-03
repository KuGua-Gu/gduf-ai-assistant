# 第二阶段验证证据汇总

> 负责人：成员 1（陈志恒 · Agent 核心与整体集成）
> 汇总时间：2026-12-01
> 口径：后端离线回归、前端构建、Docker/Compose CI、OCR 评测、确认入账幂等五项，全部给出可复现命令与原始结果。  
> 2026-12-03 补充：前端自动化测试（Vitest 27 项 + Playwright 4 条）与验收截图已交付，见第 9 节。

## 1. 总览

| # | 验证项 | 结果 | 证据 |
| --- | --- | --- | --- |
| 1 | 后端离线回归 | **97 passed, 1 skipped**（4.6s） | `pytest tests -q --mock-llm`（含 5 项幂等用例与 3 项健康检查） |
| 2 | 前端类型检查与构建 | **通过**（tsc -b + vite build，658 modules） | `cd frontend && npm run build` |
| 3 | Docker 镜像 CI | **success**（run #18） | [actions/runs](https://github.com/KuGua-Gu/gduf-ai-assistant/actions) · `.github/workflows/docker.yml` |
| 4 | Compose 冒烟与持久化 | **success**（run #5） | `.github/workflows/compose-smoke.yml`，`docs/docker-repro.md` |
| 5 | OCR 评测（真实视觉模型） | **10/10 三项全对** | `python scripts/eval_ocr.py` |
| 6 | 确认入账幂等（真实服务） | 连续 3 次确认 → 账单只 +1 | 见第 6 节原始输出 |

CI 在远端 `main` 最新提交（`7367386`）上的四条流水线均为绿色：

| Workflow | Run | 触发 | 结论 |
| --- | --- | --- | --- |
| CI（离线回归 + 手动 live） | #27 | push `main`（PR #13 合并） | success |
| Frontend（类型检查 + 构建） | #15 | push `main` | success（2026-12-03 起同一 workflow 增加 `unit` / `e2e` job） |
| Docker（镜像构建 + 健康检查） | #18 | push `main` | success |
| Compose smoke（构建/种子/OCR/持久化） | #5 | push `main` | success |

## 2. 后端离线回归

```powershell
python -m pytest tests -q --mock-llm
```

```text
97 passed, 1 skipped, 20 warnings in 4.55s
```

构成：30 条评测集 + Agent 编排/兜底 + 跨成员契约 + SQLite 业务单测 + 业务 REST + 示例数据导入 + OCR 上传/识别 + 3 项健康检查 + **5 项确认入账幂等**（重复提交、不同卡片同额、业务层去重、并发写入、旧库迁移）。
其中 1 项跳过为 `--live` 真实模型评测（按设计需手动触发）。本结果已在合并 `origin/main`（含 3 项健康检查）后复跑确认。

新增用例文件：[`tests/test_idempotency.py`](../tests/test_idempotency.py)。

## 3. 前端构建

```powershell
cd frontend
npm ci
npm run build
```

```text
✓ 658 modules transformed.
dist/index.html                 0.70 kB
dist/assets/index-*.css        24.28 kB
dist/assets/index-*.js        116.65 kB
dist/assets/react-*.js        141.63 kB
dist/assets/charts-*.js       505.18 kB
✓ built in 13.47s
```

构建产物由 `backend/app/main.py` 在 `frontend/dist` 存在时挂载到 `/`，实测 `GET /` 返回 200。

## 4. Docker 与 Compose CI

开发机未启动 Docker Desktop，镜像与容器级验证以 GitHub Actions 为准：

- `Docker` workflow：构建镜像 → 启动容器 → 探针 `GET /api/health` → `POST /api/ocr/upload` 冒烟；
- `Compose smoke` workflow：`docker compose up --build` → 导入 16 条种子 → OCR 上传/确认 → **重启容器、删除并重建容器后校验数据仍在**。

两条流水线在 `main`（`7367386`）上均返回 success；步骤与持久化证据见远端 `docs/docker-repro.md`。

本地可复现命令（需已启动 Docker Desktop）：

```powershell
Copy-Item .env.example .env
docker compose up --build
curl.exe http://127.0.0.1:8000/api/health
```

## 5. OCR 评测（真实视觉模型）

```powershell
python scripts/check_vision.py     # 连通性自检
python scripts/eval_ocr.py         # 10 张合成小票
```

```text
image_id        金额     商户        日期          置信度  判定
receipt-01     106.30  沙县小吃     2026-11-08    0.95   +
receipt-02     131.77  美团外卖     2026-11-10    0.75   +
receipt-03     149.19  中国石化     2026-11-24    0.95   +
receipt-04     277.48  全家便利店   2026-11-24    0.95   +
receipt-05      63.17  中国石化     2026-11-23    0.88   +
receipt-06     251.16  兰州拉面     2026-11-14    0.85   +
receipt-07     253.18  中国石化     2026-11-25    0.85   +
receipt-08     130.18  滴滴出行     2026-11-22    0.85   +
receipt-09     144.83  菜鸟驿站     2026-11-06    0.92   +
receipt-10     102.70  永辉超市     2026-11-23    0.95   +

准确率：金额 10/10、商户 10/10、日期 10/10、三项全对 10/10 = 100%
```

模型：`glm-5.3-flash`（智谱 OpenAI 兼容接口，Key 仅存本地 `.env`）。远端 `main` 另补了 5 张拍照退化样本（模糊/倾斜/低分辨率/压缩/阴影），结果与口径见 `docs/ocr-eval.md`。

真实浏览器链路（上传 → 草稿 → 确认）也已走通：上传 `receipt-03.png` 识别为「中国石化 149.19 元 / 2026-11-24」，与 `ground_truth.csv` 完全一致，确认后 `created=1`。

## 6. 确认入账幂等（真实服务实测）

设计要点见 [`docs/agent-design.md`](agent-design.md) 第 9 节。验证方式：同一张确认卡片连续提交 3 次。

```text
action_id: 06724c064bf7416eafc2f7a7ce748efd
1st: {"created": 1, "skipped": 0, "failed": 0, "reply": "已入账 1 笔。"}
2nd: {"created": 0, "skipped": 1, "failed": 0, "reply": "这笔账单已经入账过，本次没有重复写入。"}
3rd: {"created": 0, "skipped": 1, "failed": 0, "reply": "这笔账单已经入账过，本次没有重复写入。"}
账单总数 before=22 after=23 delta=1
```

旧库（无 `idempotency_key` 列）启动时自动补列并建立唯一索引，实测直接可用，无需手工迁移。

## 7. 端到端使用者流程（浏览器）

| 链路 | 操作 | 结果 |
| --- | --- | --- |
| 文本记账 | 「昨天晚饭 36 元」→ 确认卡片 → 确认 | 餐饮 36.00 元入账，卡片显示 `✓ 已入账` |
| 账单流水 | 账单页筛选/编辑/删除 | 20+ 条真实数据，金额合计与统计一致 |
| 消费统计 | 统计页（近 30 天） | 总支出、类别占比饼图、排行榜正常渲染 |
| 预算 | 设置 + 查询 | 餐饮 1500 元预算，已用/剩余/状态三色正常 |
| 小票 OCR | 上传 → 识别 → 补类别 → 确认 | 真实视觉模型结果与标注一致 |

## 8. 复现清单

```powershell
# 后端
pip install -r backend/requirements.txt
python -m pytest tests -q --mock-llm

# 前端
cd frontend; npm ci; npm run build

# 运行
cd backend; uvicorn app.main:app --port 8000

# OCR（需 .env 配置 VISION_*）
python scripts/check_vision.py
python scripts/eval_ocr.py
```

## 9. 前端自动化与验收截图（2026-12-03，成员 3）

```powershell
cd frontend
npm ci
npm run test          # Vitest：27 passed
npx playwright test   # E2E：4 passed（自动起离线后端 + preview）
npm run screenshots   # 生成 docs/assets/frontend-*.png
```

- 单测：`ConfirmCard` 10 项（字段回传/校验/四种状态/修改与删除）、`ChatPage` 7 项（确认状态机/错误重试/上传/新会话）、`client`+`ocr` 10 项。
- E2E：桌面 3 条（主流程、统计+预算、OCR 确认）+ 移动端 1 条；console 出现 error 即失败，本轮为 0。
- 截图：桌面总览、确认卡片、账单、统计、预算、移动端总览，均为最终代码 + 真实后端数据。
- 详细记录：[`docs/frontend-acceptance.md`](frontend-acceptance.md)；PPT 文案：[`docs/frontend-slides.md`](frontend-slides.md)。
