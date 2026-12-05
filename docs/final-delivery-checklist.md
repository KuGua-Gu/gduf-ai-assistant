# 最终交付检查清单与仓库审计

> 负责人：成员 1（整体集成与最终交付）  
> 审计时间：2026-12-05，对象：`main`（远端 `dc14478`）  
> 结论：**可以交付**。仓库为 public、默认分支 `main`、无密钥/数据库/缓存入库；离线回归 97 passed、1 skipped；四条 CI 流水线在 `main` 上均为 success。

## 1. 交付物清单

| 类别 | 交付物 | 位置 | 状态 |
| --- | --- | --- | --- |
| 代码 | FastAPI 后端（Agent / 业务 / OCR） | `backend/` | 已完成，`main` 可运行 |
| 代码 | React 前端（对话/账单/统计/预算） | `frontend/` | 已完成，CI 构建 + 单测 + E2E 通过 |
| 工程 | Docker 镜像与 Compose | `Dockerfile`、`docker-compose.yml` | 已完成，CI 冒烟验证 |
| 文档 | 根 README（全栈启动与评审路线） | `README.md` | 已完成 |
| 文档 | 接口契约 | `docs/api-contract.md` | 已完成 |
| 文档 | Agent 设计与答辩稿 | `docs/agent-design.md`、`docs/agent-slides.md` | 已完成 |
| 文档 | OCR 评测与答辩稿 | `docs/ocr-eval.md`、`docs/ocr-slides.md` | 已完成 |
| 文档 | 问题与解决记录 | `docs/lessons-and-issues.md` | 已完成 |
| 文档 | 贡献矩阵与作者核对 | `docs/team-contributions.md` | 已完成（含阶段二分工） |
| 文档 | 本检查清单 | `docs/final-delivery-checklist.md` | 已完成 |
| 文档 | 阶段二验证证据 | `docs/stage2-evidence.md` | 已完成 |
| 文档 | 模拟答辩手册（四人） | `docs/mock-defense.md` | 已完成 |
| 答辩 | 团队 PPT（16 页，含幂等与证据页） | `docs/assets/team-slides.pptx` | 已完成 |
| 答辩 | OCR 分册 PPT（4 页，可追加） | `docs/assets/ocr-slides.pptx` | 已完成 |
| 证据 | 前后端联调截图 | `docs/assets/ocr-integration.png` | 已完成 |
| 证据 | 前端验收截图（桌面/卡片/账单/统计/预算/移动） | `docs/assets/frontend-*.png` | 已完成，6 张 |
| 证据 | 前端自动化测试 | `cd frontend && npm run test && npx playwright test` | 27 passed + 4 passed |
| 文档 | 前端浏览器验收记录 | `docs/frontend-acceptance.md` | 已完成（2026-12-03） |
| 文档 | 前端产品/交互 PPT 内容 | `docs/frontend-slides.md` | 已完成（给成员 1） |
| 证据 | 离线测试结果 | `pytest tests -q --mock-llm` | 97 passed、1 skipped |
| 证据 | 确认入账幂等 | [阶段二证据](stage2-evidence.md) 第 6 节 | 同一卡片 3 次确认 → 账单 +1 |
| 证据 | 真实模型评测 | `tests/live_report.md`（本地生成，不入库） | 30/30（`glm-5.3-flash`） |
| 证据 | OCR 评测 | `docs/ocr-eval.md` | 合成 10 张 10/10；拍照退化 5/5；真实账单（本地脱敏）5/5 |

## 2. 仓库审计结果

| 检查项 | 方法 | 结果 |
| --- | --- | --- |
| 仓库可见性 | 未登录浏览器访问仓库与 PR 页 | **public**，PR #1–#15 均可匿名查看 |
| 默认分支 | `git branch -a`、`origin/HEAD` | `main`（本地与远端一致，最新 `dc14478`） |
| 密钥入库 | `git grep -nE 'sk-[A-Za-z0-9]{16,}|<历史 Key 片段>'` | **无命中** |
| 环境变量文件 | `git ls-files` 检查 `.env` | 仅 `.env.example` 入库，`.env` 被忽略 |
| 数据库/缓存 | `git ls-files` 检查 `*.db`、`__pycache__`、`.pytest_cache`、`node_modules`、`dist/` | **均未入库** |
| 二进制体积 | `git ls-tree -r -l` 查 > 2MB 文件 | **无**（最大为小票样例与截图，均在 MB 以内） |
| 忽略规则 | `.gitignore` | 覆盖 `.env`、`data/`、`*.db`、`node_modules/`、`frontend/dist/`、`tests/live_report.md`；并含 `!frontend/src/lib/` 例外 |
| CI 流水线 | `.github/workflows/` | `ci.yml`（离线回归 + 手动 live）、`frontend.yml`（构建 + Vitest + Playwright E2E）、`docker.yml`（镜像与健康检查）、`compose-smoke.yml`（构建 + 种子 + OCR + 持久化） |
| CI 结果 | GitHub Actions（`main` @ `dc14478`） | CI / Frontend / Docker / Compose smoke 均 **success** |
| 测试基线 | `pytest tests -q --mock-llm` | 97 passed、1 skipped（约 5 秒） |
| 前端构建 | `npm ci && npm run build` | 通过（658 modules，实测 13.5s） |
| 前端测试 | `npm run test` / `npx playwright test` | 27 passed / 4 passed，console 0 error |
| Docker | 镜像构建 + `/api/health` + 上传冒烟（CI） | 通过；Compose smoke 额外验证重启/重建后数据仍在 |
| 幂等 | 同一 `action_id` 重复确认 | created/skipped = `1/0 → 0/1`，账单只 +1 |
| OCR 隐私 | `data/uploads/` 是否入库 | 未入库；演示只用合成小票 |

复现命令：

```bash
git ls-files | grep -E '(^|/)\.env$|\.db$|__pycache__|node_modules|\.pytest_cache'
git grep -nE 'sk-[A-Za-z0-9]{16,}'
git ls-tree -r -l HEAD | awk '$4 > 2000000'
pytest tests -q --mock-llm
```

2026-12-01 复审输出（阶段二工作区）：

```text
== 密钥扫描 ==        no matches
== 入库检查 ==        无 .env / *.db / __pycache__ / node_modules / frontend/dist
== 大文件(>2MB) ==    无
== 分支 ==            main ... origin/main（本地含阶段二未提交改动，提交后需再 pull 一次）
```

## 3. 评审前 10 分钟检查表

- [ ] `git checkout main && git pull`，确认本地与 `origin/main` 一致
- [ ] `pytest tests -q --mock-llm` 显示 97 passed、1 skipped
- [ ] `.env` 已配置（或明确走无 Key 降级路线），`GET /api/health` 返回 `status: ok`
- [ ] 后端启动：`cd backend && uvicorn app.main:app --port 8000`
- [ ] 前端启动：`cd frontend && npm run dev`（或已 `npm run build` 由 FastAPI 托管 `dist`）
- [ ] 前端回归：`cd frontend && npm run test && npx playwright test`（27 + 4 passed）
- [ ] 打开 <http://localhost:5173>，新建会话，界面无报错
- [ ] 演示数据：需要多条账单时先执行 `python -m app.db.init_db`（幂等）
- [ ] OCR 演示：`VISION_API_KEY` 已配置则用真实识别；否则提前说明会退回桩
- [ ] 网络兜底：模型超时直接切离线规则模式，话术已写入 `docs/agent-slides.md`
- [ ] 幂等演示：同一张确认卡片重复提交，返回 `skipped=1` 且账单不增加
- [ ] 截图与 PPT：`docs/assets/team-slides.pptx`、`docs/assets/ocr-integration.png` 可离线打开
- [ ] 答辩分工：`docs/mock-defense.md` 中每人负责页与讲稿已过一遍

## 4. 阶段二加分项检查

- [x] 确认入账幂等：`action_id` + 唯一索引 + 并发重试 + 旧库迁移，5 项单测与真实服务实测通过
- [x] 后端测试汇总：97 passed、1 skipped（含 5 项幂等用例与 3 项健康检查）
- [x] 前端构建汇总：`npm ci && npm run build` 通过，产物由 FastAPI 托管
- [x] Docker/Compose CI 汇总：`main` 上 Docker #18、Compose smoke #5 均 success
- [x] OCR 评测汇总：真实视觉模型 10/10 三项全对，退化样本评测见 `docs/ocr-eval.md`
- [x] 模拟答辩：`docs/mock-defense.md`（四人讲稿 + 问答库 + 演示脚本 + 兜底）
- [x] 最终材料：README、`agent-design.md`、贡献矩阵、团队 PPT、本清单

汇总入口：[`stage2-evidence.md`](stage2-evidence.md)。

## 5. 已知风险与兜底

| 风险 | 触发条件 | 兜底 |
| --- | --- | --- |
| 模型超时/限流 | 现场网络差或免费额度耗尽 | 未配 Key 或调用失败时自动降级规则模型，流程仍可完整演示 |
| 视觉模型不可用 | 未配 `VISION_API_KEY` | 自动退回 `StubOcrService`，固定样例但仍走「上传 → 草稿 → 确认」链路 |
| 前端依赖未安装 | 现场首次拉仓库 | 优先用 Docker 路线；或提前执行 `npm ci` |
| Docker 不可用 | 评委机无 Docker | 改用本地全栈路线，README 已给出命令 |
| 数据被上一次演示污染 | 重复运行演示 | `DELETE /api/chat/session/{id}` 新建会话；或删除 `data/*.db` 后重启 |
| 重复点击确认 | 误操作或网络重试 | 幂等键拦截，返回 `skipped=1`，账单不重复；见 `docs/stage2-evidence.md` |
| 截图/PPT 打不开 | 现场无 Office | PPTX 可由 WPS/Office 打开；同时保留 `docs/agent-slides.md` 纯文本稿 |

## 6. 可选清理项（不影响交付）

- 已合并的远端分支（`feature/agent-core`、`feat/agent-hardening`、`feat/member3-frontend`、`feat/transaction-service`、`feat/ocr`、`docs/*`、`fix/*`）可在 GitHub 上删除，保持分支列表干净。
- 本地 `.pytest_cache/`、`data/`、`.tmp/`、`.screenshots/` 均为忽略文件，不建议提交。
