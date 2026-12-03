# 前端浏览器验收记录（成员 3）

> 验收日期：2026-12-03  
> 验收对象：`main` + 本轮前端测试/文档改动（最终代码，构建产物形态）  
> 验收方式：真实浏览器（Edge 139 / Playwright Chromium）+ 真实 FastAPI 后端 + 真实 SQLite；未配置模型 Key，走离线规则与 OCR 桩  
> 结论：**通过**。四页交互、确认卡片、OCR 确认链路均可用，浏览器 console 0 error。

## 1. 环境与版本

| 项 | 版本 / 取值 |
| --- | --- |
| 操作系统 | Windows 11（`D:\Agents\Π\AI-AssistantProject\gduf-ai-assistant`） |
| Node / npm | v24.16.0 / 11.13.0 |
| Python | 3.14.6 |
| 浏览器 | Edge（`channel: msedge`）；CI 使用 Playwright Chromium |
| 后端 | `uvicorn app.main:app`，独立临时库 `frontend/e2e/.tmp/app.db`，`LLM_API_KEY`/`VISION_API_KEY` 置空 |
| 前端 | `npm run build` → `vite preview`（5174），`/api` 代理到 8010 |
| 系统时区 | Asia/Shanghai（前端展示与后端一致） |
| 视口 | 桌面 1440×1000 @2x；移动 390×844 @3x（`isMobile`） |

## 2. 自动化结果

```text
pytest tests -q --mock-llm        → 97 passed, 1 skipped
cd frontend && npm run test       → 27 passed（4 个文件）
cd frontend && npx playwright test → 4 passed（desktop 3 + mobile 1）
cd frontend && npm run build      → tsc + vite 通过（658 modules）
```

| 套件 | 用例 | 结果 |
| --- | --- | --- |
| `ConfirmCard.test.tsx` | 新增卡片字段回传、金额/类别校验、低置信度提示、`submitting/confirmed/failed`、修改卡片 diff、删除卡片 | 10 passed |
| `ChatPage.test.tsx` | 记账→确认→已入账、批量确认、确认失败原地重试、发送失败重试、上传成功/兜底、新会话 | 7 passed |
| `client.test.ts` / `ocr.test.ts` | 错误体映射、可重试判定、上传预校验、`image_id` 缺失 | 10 passed |
| `e2e/desktop.spec.ts` | 记账→改卡片→确认→账单可见；统计图表 + 预算保存；上传小票→OCR 确认→账单 | 3 passed |
| `e2e/mobile.spec.ts` | 底部导航、记账确认、账单列表、无横向溢出 | 1 passed |

三条 E2E 均注册了 console 监听：任何 `console.error` 或 `pageerror` 都会让用例失败；本轮全部为空。

## 3. 手工/脚本走查步骤与结果

| # | 操作 | 预期 | 实际 |
| --- | --- | --- | --- |
| 1 | 打开 `/`，等待健康检查 | 显示「说一句话，就记一笔」「离线规则模式（未配置 Key）」 | ✅ |
| 2 | 输入「午饭 25 元」并发送 | 返回 `created` 卡片，金额 25、类别餐饮、日期为今天 | ✅ |
| 3 | 卡片内改金额为 26.5、商户为「午饭·牛肉面」 | 字段可编辑、合计同步为 26.50 | ✅ |
| 4 | 点「确认入账」 | 卡片变「✓ 已入账」，回复「已入账 1 笔。」 | ✅ |
| 5 | 进入账单流水 | 本月筛选下出现该笔，金额 26.50、类别餐饮、来源文本 | ✅ |
| 6 | 编辑金额 / 删除一笔（二次确认） | 只提交变动字段；删除后列表与合计同步 | ✅ |
| 7 | 进入消费统计，切换「按类别 / 按天 / 按月」 | 环形图与趋势图渲染，总数与账单页合计一致 | ✅ |
| 8 | 进入月度预算，设置总预算 2000、餐饮 1500 | 保存后进度条、剩余额度、状态即时更新 | ✅ |
| 9 | 对话页上传 `backend/samples/receipts/receipt-01.png` | 显示附件与 `image_id` 前 8 位 | ✅ |
| 10 | 输入「识别这张小票」 | 出现「小票识别」卡片，桩数据 25.00 / 沙县小吃 / 置信度 0.72 | ✅ |
| 11 | 确认 OCR 卡片 | 入账成功；账单来源列显示「小票」 | ✅ |
| 12 | 390px 移动视口重跑 1–5 | 底部标签导航可用、卡片单列、无横向滚动 | ✅ |
| 13 | 新会话后再查账 | `DELETE /api/chat/session/{id}` 先清后端，再本地清空；查账仍正常 | ✅ |
| 14 | 断开后端后发消息 / 拉列表 | 显示 `NETWORK_ERROR` 错误条与「重试」，恢复后可重试 | ✅（单测覆盖） |
| 15 | 打开 DevTools Console | 无 error（favicon 404 已通过 `public/favicon.svg` 修复） | ✅ |

## 4. 验收截图

均为最终代码 + 构建产物 + 真实接口数据（`npm run screenshots` 生成）。

| 文件 | 视口 | 内容 |
| --- | --- | --- |
| [`assets/frontend-desktop-overview.png`](./assets/frontend-desktop-overview.png) | 1440×1000 @2x | 桌面总览：侧栏导航 + 对话 + 待确认卡片 |
| [`assets/frontend-confirm-card.png`](./assets/frontend-confirm-card.png) | 卡片元素 | 确认卡片：金额/类别/商户/日期/备注、合计、确认按钮 |
| [`assets/frontend-transactions.png`](./assets/frontend-transactions.png) | 1440×1000 @2x | 账单流水：筛选、来源、金额、编辑/删除 |
| [`assets/frontend-stats.png`](./assets/frontend-stats.png) | 1440×1000 @2x | 消费统计：类别占比环形图、分类排行、明细 |
| [`assets/frontend-budgets.png`](./assets/frontend-budgets.png) | 1440×1000 @2x | 月度预算：总预算进度（接近上限）、分类预算、设置表单 |
| [`assets/frontend-mobile-overview.png`](./assets/frontend-mobile-overview.png) | 390×844 @3x | 移动端：确认卡片 + 底部标签导航 |

截图中的账单/预算为脚本灌入的演示数据，不包含真实个人信息；OCR 截图使用仓库内合成小票。

## 5. 复现命令

```bash
# 全栈（手工验收）
cd backend && uvicorn app.main:app --reload --port 8000
cd frontend && npm ci && npm run dev       # http://localhost:5173

# 自动化（无需手工开服务）
cd frontend
npm run test                               # Vitest 27 项
npx playwright test                        # 自动起 8010 离线后端 + 5174 preview
npm run screenshots                        # 重新生成 docs/assets/frontend-*.png

# 后端回归
python -m pytest tests -q --mock-llm       # 97 passed, 1 skipped
```

## 6. 本轮发现并修复的问题

| 问题 | 影响 | 处理 |
| --- | --- | --- |
| 确认失败后「重试确认」按钮仍被禁用 | 网络/写库失败后只能刷新页面，无法原地重试 | `ConfirmCard` 的 `locked` 改为仅在 `submitting/confirmed` 锁定；`failed` 可编辑并重试 |
| 页面未声明 favicon，浏览器请求 `/favicon.ico` 404 | DevTools Console 出现无意义 error，与「控制台无错误」验收冲突 | 新增 `frontend/public/favicon.svg` 并在 `index.html` 声明 |
| Windows 下 Vitest worker 线程堆内存崩溃 | 单测无法稳定运行 | `vitest.config.ts` 固定 `pool: 'forks'` + `singleFork` |
| Playwright 默认下载 Chromium 失败（网络受限） | E2E 无法启动 | 本机改用已安装 Edge（`E2E_CHANNEL=msedge`），CI 用 Chromium |

## 7. 遗留与说明

- OCR 未配置 `VISION_API_KEY` 时返回固定桩（沙县小吃 25.00 / 置信度 0.72），
  卡片会按 `confidence < 0.8` 展示「请核对」提示条；配置 Key 后无需改前端。
- E2E 的数据库位于 `frontend/e2e/.tmp/`（已 gitignore），每次运行清空，不影响开发数据。
- iOS Safari 的文件选择与日期控件未做真机验证；390px 布局与底部导航已在 Playwright 移动端覆盖。
- 截图脚本默认使用 Edge；无 Edge 的环境会回退到 Playwright Chromium，需先 `npx playwright install chromium`。
