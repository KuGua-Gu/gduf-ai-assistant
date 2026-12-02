# 成员 2 数据层最终复核

> 复核人：古晁诚（成员 2）
> 复核日期：2026-12-02
> 代码基线：`main` / `d32e4f6`
> 复核分支：`docs/member2-final-verification`

## 1. 复核范围

本文记录成员 2 负责的数据层在最终交付前的复核结果，覆盖：

- SQLite 账单表与预算表；
- `SqliteTransactionService` 的写入、查询、统计和预算逻辑；
- 账单、统计和预算 REST API；
- 示例账单 CSV 与幂等导入；
- 确认入账幂等键、唯一索引与旧库迁移；
- 与前端、Agent 共用的业务契约。

本次复核不重新设计功能，只确认现有实现、测试和交付说明能够相互对应。

## 2. 自动化测试结果

成员 2 相关测试：

```powershell
.\.venv\Scripts\python.exe -m pytest `
  tests/test_transaction_service.py `
  tests/test_business_api.py `
  tests/test_seed_import.py `
  tests/test_idempotency.py `
  -q --mock-llm -p no:cacheprovider
```

结果：

```text
22 passed
```

全量离线回归：

```powershell
.\.venv\Scripts\python.exe -m pytest tests -q --mock-llm -p no:cacheprovider
```

结果：

```text
97 passed, 1 skipped
```

唯一跳过项是需要真实 API Key 的 Live LLM 评测，不影响离线数据层验证。

## 3. 示例数据幂等导入

验证数据库放在被 `.gitignore` 忽略的 `backend/data/` 目录中，不进入提交。

第一次导入：

```powershell
cd backend
..\.venv\Scripts\python.exe -m app.db.init_db `
  --db-path data/member2-verify.db `
  --anchor-date 2026-12-02
```

结果：

```text
示例数据导入完成：新增 16 条，跳过 0 条，共 16 条。
```

第二次执行同一命令：

```text
示例数据导入完成：新增 0 条，跳过 16 条，共 16 条。
```

结论：示例账单使用稳定 `seed_key` 映射为 `demo-seed:<seed_key>`，重复导入不会重复写入。

Docker Compose 下使用同一份初始化逻辑：

```bash
docker compose up --build -d
docker compose exec -T app python -m app.db.init_db
```

相关命令已补充到根 README。Compose 持久化和重建容器后的数据保留由
[`docker-repro.md`](docker-repro.md) 与 Compose smoke CI 验证。

## 4. 数据模型复核

### 4.1 账单表

`transactions` 的关键设计：

- `amount_cents` 使用整数分存储，避免浮点累加误差；
- `occurred_at` 使用日期字段，日期查询采用闭区间；
- `source` 只允许 `text / ocr / manual`；
- 日期、类别以及类别与日期组合建立索引；
- `demo-seed:` 会话使用部分唯一索引，保证示例数据幂等；
- 非空 `idempotency_key` 使用唯一索引，保证确认动作只入账一次。

### 4.2 预算表

`budgets` 的关键设计：

- `UNIQUE(month, scope)` 保证同一月份、同一范围只有一条预算；
- 重复设置使用 UPSERT，只更新金额，不新增重复记录；
- 使用比例判断 `normal / warning / exceeded`；
- 已用比例达到 80% 返回 `warning`，严格超过 100% 返回 `exceeded`。

### 4.3 SQLite 运行配置

每个连接设置：

```text
journal_mode=WAL
busy_timeout=5000
foreign_keys=ON
```

WAL 允许读写并发，`busy_timeout` 缓解短时写锁冲突。SQLite 仍属于单机单写模型，
本项目以评审和个人记账场景为目标，不声称适用于高并发多用户服务。

## 5. 确认入账幂等复核

### 5.1 幂等键来源

幂等键来自 `/api/chat` 返回的 `pending_actions[].action_id`，语义是“一次确认动作”，
不是账单内容的哈希。

这样处理的原因：

- 两笔金额、类别、日期完全相同的消费仍然可能是合法独立账单；
- 内容哈希会把合法同额消费误判为重复；
- 同一张确认卡片重复点击或网络重试时，`action_id` 保持不变。

### 5.2 数据层行为

`SqliteTransactionService.create_transactions()` 支持与草稿一一对应的
`idempotency_keys`：

- 没有键的普通创建不启用幂等约束；
- 已存在的非空键会被跳过；
- 批量写入时只插入缺失记录；
- 唯一索引冲突时回滚当前事务并重新查重，最多重试一次；
- 旧库缺少 `idempotency_key` 列时，启动阶段自动补列并创建唯一索引。

对应测试：

- 同一确认请求执行两次只入账一次；
- 同内容、不同 `action_id` 的账单都能入账；
- 业务层收到重复键时返回空列表；
- 两个线程并发提交同一键时最终只有一条；
- 旧库可自动补列、建索引并正常去重。

### 5.3 错误边界

- `idempotency_keys` 数量必须与草稿数量一致，否则抛出参数错误；
- 幂等键为空的普通 API 创建不参与去重；
- 幂等跳过是预期分支，不计入失败；
- 批量草稿在写入前完成金额、类别和日期校验，非法草稿不会部分落库。

## 6. 业务行为复核

自动测试覆盖以下行为：

- 账单持久化与重新打开数据库后仍可查询；
- 批量创建原子性；
- 日期、类别、关键词和 `limit` 筛选；
- 金额转换与精度；
- 按类别、日、月统计；
- 账单修改和删除；
- 预算 UPSERT 与 `normal / warning / exceeded` 边界；
- 预算月份边界；
- REST 接口的 404 / 422 错误；
- Agent 确认后业务 API 能读取同一份数据；
- 示例 CSV 非法输入在写库前拒绝。

这些测试覆盖了“对话入账”和“账单页读取”共用同一业务服务这一关键契约。

## 7. 已知限制

- SQLite 适合单机演示和个人使用，不适合高并发多用户部署；
- 当前没有登录、鉴权和多租户隔离，数据默认属于单机使用者；
- 旧库迁移是项目内的轻量兼容逻辑，不是完整的 Alembic 迁移体系；
- 统计和预算功能以当前个人账本数据量为目标，尚未做超大数据集基准测试；
- 删除账单目前是单条删除，不支持批量恢复或撤销。

## 8. 答辩口径

成员 2 的 2.5 分钟讲解可围绕以下顺序展开：

1. `transactions` 和 `budgets` 两张表如何支撑四项 MVP；
2. 金额为什么用分存储；
3. Agent 为什么不直接写 SQL，而是通过 `TransactionService`；
4. 日期闭区间、类别/日/月统计如何保证数字可追溯；
5. 预算 `month + scope` UPSERT 和 80% / 100% 阈值；
6. 示例数据为什么用 `seed_key` 保证幂等；
7. 确认入账为什么用 `action_id`、唯一索引和并发重试；
8. SQLite WAL、`busy_timeout` 的适用场景与边界。

### 8.1 可直接练习的 2.5 分钟讲稿

> 我负责业务与数据层。Agent 负责理解用户输入，但不直接写数据库；所有账单和预算操作都会经过
> `TransactionService`，这样对话入账、账单页和统计接口使用的是同一份业务规则。
>
> 账单表最关键的取舍是金额使用整数分保存，而不是浮点数。这样统计、求和和预算比较都不会出现
> `0.1 + 0.2` 这类精度误差。日期按闭区间查询，类别、日期和组合查询都建立了索引。
>
> 预算表用 `month + scope` 作为唯一约束，重复设置同一月份、同一范围的预算时执行 UPSERT，
> 只覆盖金额，不新增重复记录。预算使用率达到 80% 返回 warning，严格超过 100% 返回 exceeded。
>
> 示例数据使用稳定 `seed_key` 做幂等导入。第一次导入 16 条，第二次执行新增 0 条、跳过 16 条，
> 所以评审重复运行也不会污染演示账本。
>
> 阶段二我们补了确认入账幂等。幂等键不是金额或内容哈希，而是确认卡片唯一的 `action_id`，
> 因为两笔金额相同的消费仍然可能是两笔合法账单。非空幂等键在数据库上建立唯一索引，
> 并发重复提交时由索引兜底，冲突后重新查重，最终只写入一条。旧数据库启动时会自动补列和建索引，
> 不需要手工迁移。
>
> 数据层目前使用 SQLite，开启 WAL 和 `busy_timeout`，适合个人记账和评审演示，优势是零运维、
> 易复现；它不适合高并发多用户服务，这也是我们明确写出的边界。

高频问题准备：

| 问题 | 回答要点 |
| --- | --- |
| 为什么不用浮点数存金额？ | 浮点累加可能产生精度漂移；整数分可直接比较和聚合。 |
| 两笔同额消费会不会被当成重复？ | 不会，幂等键是确认卡片 `action_id`，不是内容哈希。 |
| 批量写入失败会不会只写一半？ | 校验在写库前完成，写库处于同一事务；异常时整批回滚。 |
| 旧数据库没有幂等列怎么办？ | 启动时检测 `PRAGMA table_info`，自动补列并创建唯一索引。 |
| 并发确认怎么只写一次？ | 数据库唯一索引兜底，冲突后重新查重并只补写缺失记录。 |
| 预算重复设置是新增还是覆盖？ | `month + scope` 唯一，使用 UPSERT 覆盖金额。 |
| 统计日期怎么定义？ | 账单查询使用闭区间；预算按自然月边界计算。 |
| 为什么选 SQLite？ | 单机零运维、便于复现和演示；项目定位不是高并发服务。 |

## 9. 复核结论

成员 2 负责的数据层、业务 REST API、示例数据和确认入账幂等均可在当前 `main` 基线上运行。

本次复核未发现需要阻断交付的数据层缺陷。后续只需在最终合并前保持 README、业务契约、
团队贡献文档和答辩材料与实际实现一致。
