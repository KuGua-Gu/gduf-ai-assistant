# 团队贡献矩阵与 Git 作者说明

> 统计口径：`main` 分支（`e842a0b`，2026-12-06）。数据可由 `git shortlog -sn --all --no-merges`、`git log --all --merges` 与 `git log --numstat` 复现。
> 用途：答辩分工说明、评审核对每位成员的提交归属，避免同一人多个 Git 身份造成「贡献记录混乱」。

## 1. 成员与负责模块

| 成员 | 姓名 | GitHub | 提交邮箱 | 负责模块 | 主要目录 / 文件 |
| --- | --- | --- | --- | --- | --- |
| 成员 1 | 陈志恒（CZH1009） | [@czh1009](https://github.com/czh1009) | 834894961@qq.com | Agent 核心、整体集成与最终交付 | `backend/app/agent/*`、`backend/app/api/chat.py`、`backend/app/services/contracts.py`、`tests/test_agent.py`、`tests/test_contract.py`、`.github/workflows/ci.yml`、`README.md`、`docs/*` |
| 成员 2 | 古晁诚（KuGua-Gu / Austin_Ku） | [@KuGua-Gu](https://github.com/KuGua-Gu) | 984419662@qq.com | 业务与数据 | `backend/app/services/transaction_service.py`、`backend/app/db/*`、`backend/app/api/{transactions,stats,budgets}.py`、`backend/samples/demo_transactions.csv` |
| 成员 3 | 李少杰 | [@LiSJie11223](https://github.com/LiSJie11223) | a19806752013@outlook.com / 2503736192@qq.com | 前端交互 | `frontend/*`（四页、确认卡片、图表、构建配置）、`docs/handoff-member3.md` |
| 成员 4 | 罗勇彬（20miaomiao20） | [@20miaomiao20](https://github.com/20miaomiao20) | 2570467151@qq.com | OCR 与工程 | `backend/app/services/ocr_service.py`、`backend/app/api/ocr.py`、`backend/samples/receipts/*`、`scripts/{eval_ocr,make_receipt_samples,check_vision}.py`、`Dockerfile`、`docker-compose.yml`、`.github/workflows/{docker,frontend}.yml`、`docs/{ocr-eval,ocr-slides,lessons-and-issues}.md` |

## 2. PR 归属与关键贡献

| PR | 分支 | 标题 | 作者 | 合入日期 | 关键改动 |
| --- | --- | --- | --- | --- | --- |
| [#1](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/1) | `feature/agent-core` | feat: implement expense agent core with FastAPI, tools, memory and tests | czh1009 | 11-17 | Agent 编排器、工具层、LLM 客户端、记忆、Prompt、兜底、`/api/chat` 与 30 条评测集 |
| [#2](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/2) | `feat/agent-hardening` | Feat/agent hardening | czh1009 | 11-19 | 跨成员契约测试、澄清意图修复、Key 去空格、离线 CI |
| [#3](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/3) | `chore/stage1-ci-live` | ci: add manual live evaluation workflow | czh1009 | 11-19 | 手动触发的 `--live` 评测流水线与报告产物 |
| [#4](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/4) | `feat/transaction-service` | feat: deliver member 2 transaction backend and business APIs | KuGua-Gu | 11-20 | SQLite 账单/预算表、`SqliteTransactionService`、账单/统计/预算 REST、示例数据导入 |
| [#5](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/5) | `feat/member3-frontend` | feat(frontend): 完成成员3前端（对话/账单/统计/预算）与交接文档 | LiSJie11223 | 11-25 | React + Vite 前端四页、确认卡片、ECharts 图表、会话管理、交接文档 |
| [#6](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/6) | `feat/ocr` | feat(ocr): 视觉识别 + 上传接口 + Docker 容器化 | 20miaomiao20 | 11-27 | 视觉 OCR 服务与上传接口、合成小票与评测脚本 10/10、Docker/Compose、镜像冒烟 CI |
| [#7](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/7) | `fix/frontend-missing-lib` | fix(frontend): 修复 src/lib 被 .gitignore 忽略 | 20miaomiao20 | 11-27 | 补回 `frontend/src/lib/` 并加 `!` 例外，新增前端构建 CI |
| [#8](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/8) | `docs/model-notes` | docs: 刷新模型名与真实模型验证记录 | 20miaomiao20 | 11-27 | 统一 `glm-5.3-flash` 等模型名，补充真实模型联调记录 |
| [#9](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/9) | `docs/materials` | docs: 问题与解决记录、联调截图 | 20miaomiao20 | 11-27 | `docs/lessons-and-issues.md`、`docs/assets/ocr-integration.png` |
| [#10](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/10) | `fix/frontend-lib-and-ocr` | fix(frontend): 恢复 lib 原版并对接 OCR 上传，补静态托管与容器内前端构建 | LiSJie11223 | 11-27 | 前端对接 `/api/ocr/upload`、`dist` 静态托管、容器内前端构建 |
| [#11](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/11) | `docs/final-delivery-pack` | docs: 完善最终交付材料（README 全栈化 / 贡献矩阵 / 交付清单 / 团队 PPT） | czh1009 | 12-01 | README 全栈化与四项 MVP、贡献矩阵、最终交付清单、团队 PPT 16 页 |
| [#12](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/12) | `feat/docker-evidence` | feat(health,ci): 健康检查扩展 + Compose 冒烟与持久化证据 | 20miaomiao20 | 12-01 | `/api/health` 增加 `ocr_configured`/`db_writable`；Compose smoke 7 步 + artifact；`docs/docker-repro.md` |
| [#13](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/13) | `feat/evidence-pack` | test(ocr): 拍照退化鲁棒性评测 + 脱敏工具 + 复现证据页 | 20miaomiao20 | 12-01 | 5 种拍照退化 5/5、`mask_receipt_regions.py`、PPT 第 4 页、团队 PPT 数字修正 |
| [#14](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/14) | `docs/member2-final-verification` | docs(member2): add final data verification | KuGua-Gu | 12-02 | 数据层最终复核：种子幂等、持久化、一致性、确认入账幂等 |
| [#15](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/15) | `docs/stale-fixes` | docs: 同步测试基线 97 与交付引用 | 20miaomiao20 | 12-03 | 89→97、交付清单引用、30 秒录屏脚本 |
| [#16](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/16) | `docs/final-sync` | docs: 最终同步贡献矩阵与交付清单 | 20miaomiao20 | 12-05 | PR #11–#15 补入矩阵、审计对象更新、修正历史 PR 标题乱码 |
| [#17](https://github.com/KuGua-Gu/gduf-ai-assistant/pull/17) | `feat/real-receipts` | feat(ocr): 5 张真实账单脱敏评测（5/5）与限流退避 | 20miaomiao20 | 12-06 | 真实账单金额/商户/日期 5/5、Prompt 改进、空响应退避与评测节流、文档/PPT 更新 |

## 3. Git 作者身份核对

仓库中存在同一人多种 Git 显示名/邮箱的情况，归属如下（**不是额外成员**）：

| Git 显示名 | 邮箱 | 归属 | 说明 |
| --- | --- | --- | --- |
| `CZH1009` | 834894961@qq.com | 成员 1 | 本地提交使用大写显示名 |
| `czh1009` | 834894961@qq.com | 成员 1 | GitHub 网页端合并 PR 时显示为小写 |
| `Austin_Ku` | 984419662@qq.com | 成员 2 | 本地提交使用英文显示名 |
| `KuGua-Gu` | 984419662@qq.com | 成员 2 | 仓库所有者（Owner），Initial commit 与网页端合并 |
| `李少杰` | a19806752013@outlook.com | 成员 3 | 本地提交 |
| `Jack` | 2503736192@qq.com | 成员 3 | GitHub 网页端合并 PR #5、#10 时的显示名 |

> 建议：成员 3 的两套邮箱/显示名已在 GitHub 账号 `LiSJie11223` 下完成关联；后续提交可统一为 `git config user.name "李少杰"` 与同一邮箱，降低统计歧义。

## 4. 提交与代码量

`git log --all --no-merges` 统计（不含合并提交）：

| 成员 | 非合并提交 | 增删行数（约） | 说明 |
| --- | --- | --- | --- |
| 成员 1 | 7 | 5,000+ | Agent 核心、契约测试、CI 与文档 |
| 成员 2 | 3 | 2,000+ | 含 Initial commit；业务层与 REST 接口 |
| 成员 3 | 2 | 6,900+ | 含 `frontend/package-lock.json`（3,000+ 行），不代表实际编码量 |
| 成员 4 | 9 | 1,800+ | OCR、Docker、文档与前端修复 |

> 行数受锁文件、快照与文档影响，**不建议按行数折算贡献百分比**；答辩时按「模块 + PR + 可运行结果」说明更准确。

## 5. 第二阶段（加分项）分工与交付

| 交付项 | 主责 | 协作 | 产物 |
| --- | --- | --- | --- |
| 确认入账幂等设计 | 成员 1 | 成员 2（表结构与唯一索引）、成员 3（回传 `action_id`） | `backend/app/agent/{schemas,orchestrator}.py`、`backend/app/services/transaction_service.py`、`backend/app/db/models.py`、`tests/test_idempotency.py`、[`agent-design.md`](agent-design.md#9-确认入账幂等设计阶段二) |
| 验证证据汇总 | 成员 1 | 成员 2（业务测试）、成员 3（前端构建）、成员 4（Docker/OCR） | [`stage2-evidence.md`](stage2-evidence.md) |
| 前端自动化与验收证据 | 成员 3 | 成员 1（PPT 汇总） | `frontend/src/**/*.test.ts(x)`、`frontend/e2e/desktop.spec.ts`、`frontend/e2e/mobile.spec.ts`、`docs/frontend-acceptance.md`、`docs/assets/frontend-*.png` |
| 模拟答辩组织 | 成员 1 | 全员参与演练 | [`mock-defense.md`](mock-defense.md)（四人讲稿 + 问答库 + 演示脚本） |
| 最终交付材料 | 成员 1 | 成员 4（仓库审计配合） | README、`agent-design.md`、贡献矩阵、团队 PPT、[`final-delivery-checklist.md`](final-delivery-checklist.md) |

阶段二可按以下口径说明个人贡献：

- **成员 1**：提出并实现幂等方案（卡片 `action_id` → 业务层幂等键 → 唯一索引 → 并发重试），补 5 项回归用例，完成证据汇总与交付材料。
- **成员 2**：在业务层提供 `idempotency_keys` 参数、唯一索引与旧库迁移，保证 Agent 与 REST 共用同一份去重逻辑。
- **成员 3**：确认卡片原样回传 `action_id`，前端以 `created + skipped > 0` 判定成功，避免重复提交被误判为失败。
- **成员 4**：提供 Docker/Compose CI 与 OCR 评测数据，作为阶段二证据来源；参与仓库审计与答辩演练。

## 6. 答辩口径（每人一句话）

- **成员 1**：负责把不稳定的模型输出收敛成可验证的记账流程——工具优先、确认后落库、四类兜底，并用 30 条评测集与 CI 守住回归；阶段二补上确认入账幂等。
- **成员 2**：负责账本的事实来源——SQLite 表结构与统计/预算 SQL，保证确认入账后查询数字可追溯，并为幂等提供唯一索引。
- **成员 3**：负责把契约变成可用的界面——会话、确认卡片、账单筛选与图表，处理 `pending_actions` 与错误提示。
- **成员 4**：负责图片入口与交付工程——OCR 识别与降级、合成小票评测、Docker 与 CI 流水线。

## 7. 说明

- 姓名已由本人确认：成员 1 陈志恒、成员 2 古晁诚、成员 3 李少杰、成员 4 罗勇彬。
- 若答辩要求提交「贡献占比」，建议由组内协商后填写，避免仅凭提交行数推断。
