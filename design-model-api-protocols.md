# StaffDeck Model API Protocol接入落地方案

## 1. 背景与问题

StaffDeck Current的Model Configuration包含 `provider` Field，但该Field仅被Save和展示，ModelRun时并不读取它。所有Model请求都会无Condition使用 OpenAI SDK 的 Chat Completions 接口：

```python
client.chat.completions.create(...)
```

这导致以下问题：

- 配置 `provider=anthropic` 不会切换为 Anthropic Messages 协议；
- `openai_compatible` 同时混淆了Model品牌、服务供应商和 API Protocol；
- OpenAI Chat Completions 与 OpenAI Responses 是两套不同协议，不能共用一items模糊Type；
- 通用Skills等路径通过 `SimpleNamespace` 手工CopyModel Configuration，可能遗漏协议或请求参数；
- 前端允许自由填写 Provider，后端也不校验，Error配置只能到Run阶Section才暴露。

StaffDeck 真正需要识别的是服务端暴露的 API Protocol，而不是Model品牌或供应商。

### 1.1 评审Status与实施决策

本方案初稿经独立架构评审和 QA 评审后结论均为 **NO-GO**。评审认可“按线协议选择 Driver、业务层保持统一Call接口”的核心方向，但指出旧VersionRoll Back、验证Status、Default Model并发一致性、流式资源清理和Publish门禁尚不足以支撑生产Publish。

本文已将阻断项纳入设计，但Document修订不代表代码已经满足要求。Current决策为：**允许按阶Section进入开发，不允许直接Publish生产**。只有第 18 节门禁All实现、由 CI 强制Execute并Complete真实Roll Back演练后，评审Status才可转为 **Conditional GO（分阶Section灰度）**；任何阻断项未Close仍为 **NO-GO**。

## 2. Target

建立明确、可扩展、全Platform一致的Model API Protocol层，并安全接入 Anthropic Messages 与 Gemini Generate Content 协议。

本方案Target：

1. 明确区分Model API Protocol；
2. 保持现有 OpenAI Chat Completions 配置零Row为回归；
3. 支持 Anthropic Messages 与 Gemini Generate Content 的Text、流式Text、Image输入和 JSON 生成；
4. 确保聊天、Router、Step Agent、K识、Skills、通用Skills、Memory和后台任务统一使用协议配置；
5. 为 OpenAI Responses 预留架构位置，但本期不开放未实现协议；
6. 覆盖桌面端打包、观测、Error处理、迁移和Roll Back。

## 3. 非Target

本期不实现：

- Model供应商注册中心；
- Model价格、上下文窗口或ModelDirectory管理；
- OpenAI Responses 协议；
- OpenAI 内置 Web Search、File Search、Code Interpreter；
- Anthropic Tool Use；
- Anthropic Extended Thinking；
- OpenAI Responses 的 `previous_response_id` 或服务端 Conversation；
- 协议自动Probe或Failed after自动切换；
- 不同协议之间自动转换 `extra_body`；
- 新的ModelCapabilities注册系统。

StaffDeck 继续使用自身 Agent Loop、SkillsStatus机和 ToolExecutor，不引入第二套供应商原生Tools编排。

## 4. API ProtocolModel

### 4.1 协议定义

本期生产环境只允许三种已实现协议：

```python
class ModelApiProtocol(StrEnum):
    OPENAI_CHAT_COMPLETIONS = "openai_chat_completions"
    ANTHROPIC_MESSAGES = "anthropic_messages"
    GEMINI_GENERATE_CONTENT = "gemini_generate_content"
```

后续Complete OpenAI Responses Driver 后，再增加：

```python
OPENAI_RESPONSES = "openai_responses"
```

未实现的协议不得出现在后端可Save枚举或前端选项中。

### 4.2 协议含义

协议只Description线协议，不Description实际供应商：

| 配置场景 | `api_protocol` |
| --- | --- |
| OpenAI 官方 Chat Completions | `openai_chat_completions` |
| 自部署 Qwen 的 `/chat/completions` | `openai_chat_completions` |
| 第三方 Claude OpenAI 兼容网关 | `openai_chat_completions` |
| Anthropic 官方 Messages API | `anthropic_messages` |
| 企业 Anthropic Messages 代理 | `anthropic_messages` |
| Google Gemini Generate Content API | `gemini_generate_content` |
| 企业 Gemini Generate Content 代理 | `gemini_generate_content` |

StaffDeck 不根据Model名或 Base URL 猜测协议。

## 5. 数据Model与迁移

### 5.1 新权威Field

在 `model_configs` 中增加：

```text
api_protocol VARCHAR NOT NULL DEFAULT 'openai_chat_completions'
trust_status VARCHAR NOT NULL DEFAULT 'unverified'
verified_at DATETIME NULL
verified_fingerprint VARCHAR NULL
verification_attempt_id VARCHAR NULL
verification_started_at DATETIME NULL
verification_attempt_status VARCHAR NOT NULL DEFAULT 'idle'
verification_attempt_error_code VARCHAR NULL
config_revision INTEGER NOT NULL DEFAULT 1
security_revision INTEGER NOT NULL DEFAULT 1
key_revision INTEGER NOT NULL DEFAULT 1
protocol_options_json JSON NOT NULL DEFAULT '{}'
```

`api_protocol` 是Run时唯一权威Field。

`trust_status` 允许 `legacy_trusted | unverified | verified`，表示Current配置是否Available于生产Run。`verification_attempt_status` 允许 `idle | verifying | succeeded | failed`，只DescriptionRecent一timesTest，不直接撤销已经建立的信任。`legacy_trusted` 仅用于迁移前已经 enabled 的 Chat 配置，不是一times真实Capabilities认证，也绝不能用于 Anthropic 或 Gemini。

### 5.2 旧 `provider` Field

旧 `provider` Field进入兼容期：

- 数据库迁移时，所有现有记录写入 `api_protocol=openai_chat_completions`；
- 新Run时不得读取 `provider` 决定协议；
- 旧 API 请求若只提交 `provider=openai_compatible`，API 边界转换为 `api_protocol=openai_chat_completions`；
- 旧 API 请求中的其他 `provider` 值Back 422，不做猜测；
- 请求同时包含 `provider` 和 `api_protocol` 时，两者映射不一致Back 422；
- 新 API 响应同时Back `api_protocol`；兼容期可继续Back旧 `provider`，但标记为 deprecated；
- 新前端只Send和展示 `api_protocol`；
- 后续单独VersionDelete `provider` Field，不在本期直接删列。

### 5.3 Edit协议的安全规则

Edit `api_protocol` 时必须：

1. 将配置设为 `enabled=false`；
2. 如果它是Default Model，清除 `is_default`；
3. 使现有验证Status失效，不静默Delete原配置；
4. 重新Complete连接Test；
5. 由Administrator重新Enable并Set as Default。

协议参数按协议分区Save，避免切换协议时不可逆丢失：

```json
{
  "openai_chat_completions": {},
  "anthropic_messages": {}
}
```

Current协议的 Driver 只能读取自己的参数分区。Platform控制Field（`model`、`messages`、`system`、`max_tokens`、`temperature`、`stream`、`tools`）不得通过扩展参数覆盖。本期 Anthropic 参数分区使用空 allowlist，即不允许自定义扩展参数。

`protocol_options_json` 是上述分区的持久化Field。兼容期内现有 `extra_body_json` 只映射到 `openai_chat_completions` 分区；新代码不得再把它作为所有协议共享的请求体。API Key 实际变化时 `key_revision += 1`，Edit请求中空 Key 表示不Edit，因此不能递增。

Chat 的现有 thinking Row为提升为Platform受控兼容Field，而不是任意请求体覆盖。新建/新Edit配置的 Chat allowlist 首版只允许顶层 `thinking`，且精确 schema 为：`type` 必填，只能是 `enabled | disabled`；`clear_thinking` Optional且只能是 boolean；禁止其他键、嵌套对象及额外顶层Field，Unknown键Back `422 MODEL_PROTOCOL_OPTIONS_INVALID`。Driver from该Type化配置生成最终 `extra_body.thinking`，新 API User不能通过任意 JSON 覆盖最终请求。迁移历史 `extra_body_json` 时：符合该 schema 的 thinking 原样进入 Chat 分区；空对象正常迁移；不符合新 schema或 thinking 之外的既有Field完整Save在 `legacy_unmapped_options`。为保证阶Section A 线Row为不变，`legacy_trusted` Chat 仍由隔离的 legacy adapter 按旧逻辑Execute原始历史 `extra_body_json`，同时在 UI/日志标记“未Type化兼容参数”；Administrator一旦Edit关键配置，必须先Delete或转换UnknownField，之后转入新 allowlist 和验证流程。Anthropic 永不读取它们。阶Section A 必须对仓库已有 `type/clear_thinking` 用例以及Unknown键、ErrorType和历史UnknownField建立 golden migration；兼容数据归零前不得Delete legacy adapter。

以下任一Field变化都必须在同一事务内Execute `config_revision += 1`、`security_revision += 1`、`trust_status=unverified`、Clear `verified_at/verified_fingerprint`，并强制 `enabled=false`、`is_default=false`：

- `api_protocol`；
- Base URL；
- Model名；
- API Key；
- Current协议参数分区。

`temperature` 和 `max_output_tokens` 只做协议范围校验，不参与连接身份认证：Edit它们只增加 `config_revision`，不增加 `security_revision`、不清除验证、不强制禁用。这样Administrator调参不会被迫重新ExecuteCapabilitiesTest；它们也不得出现在验证指纹中。

Update请求即使同时携带 `enabled=true` 或 `is_default=true`，后端也必须以强制失效规则为准，不得被客户端绕过。

### 5.4 验证Status与配置指纹

生产信任与连接Test是两组相关但分离的Status机：

```text
unverified --TestSuccess--> verified
verified --配置变化--> unverified
legacy_trusted --关键配置变化--> unverified
legacy_trusted --真实验证Success--> verified

idle/failed/succeeded -> verifying -> succeeded | failed
```

指纹定义：

```text
SHA-256(api_protocol, normalized_base_url, model, key_revision,
        current_protocol_options, security_revision)
```

哈希输入使用Version化 canonical JSON：固定包含 `fingerprint_version=1` 和上述具名Field，UTF-8、Unicode NFC、JSON key 递归排序、紧凑分隔符、禁止 NaN/Infinity，`null` 与空字符串不等价。Base URL 仅规范化 scheme/host 小写、RemoveDefault端口、空 path 变 `/`、Remove末尾 `/`（根路径除外），禁止 fragment/userinfo，保留大小写敏感 path 和规范化后的 query；不得把 API Key 或 URL query 写日志。实现必须提供跨进程 golden vectors。

指纹不包含 API Key 明文，只包含单调递增的 `key_revision`。Start连接Test时生成随机 `verification_attempt_id`，短事务写入 `verification_attempt_status=verifying/verification_started_at` 后立即提交，网络Call期间不得持有数据库事务。Test Result只能通过以下ConditionUpdate写回：

```sql
WHERE security_revision = :started_security_revision
  AND verification_attempt_id = :attempt_id
  AND verification_attempt_status = 'verifying'
```

同一配置Version的新 attempt 会使旧 attempt 失效，旧Result不能覆盖新Result。`verifying` 超过 15 分钟视为过期，下一timesTest可原子接管并记录上一times超时。重测期间及重测Failed after，只要关键配置未变化，旧 `trust_status/verified_fingerprint` 继续有效，不中断正在使用的Model；TestSuccess才原子替换可信指纹。Enable或Set as Default必须同时满足：

- `trust_status=verified`；
- Current计算指纹等于 `verified_fingerprint`；
- Current `security_revision` 与已验证指纹一致。

兼容栅栏迁移时，迁移前已 enabled 的 Chat 配置保持 enabled/default 并写为 `legacy_trusted`；其他历史配置写为 `unverified`。Run时仅允许 `legacy_trusted` 继续Execute Chat，禁止把它切换到 Anthropic 或用于新配置。首times真实Capabilities验证后转为 `verified`；关键Field一经Edit立即转为 `unverified + disabled + non-default`。旧前端只能继续Run或Edit既有配置的Name、温度、token 上限；尝试Create新配置、Edit关键Field、Enable或设Default时Back `409 MODEL_CONFIG_VERIFICATION_REQUIRED` 并Tip升级客户端，不留永久绕过入口。

所有新配置（包括租户第一entries）固定Create为 `unverified + disabled + non-default`，Ignore客户端同时提交的 enabled/default。首times配置流程必须为“Save → Capabilities验证 → 首times激活”，任何步骤Failed都不得进入Model选择器。Admin可在Test请求中显式申请首times激活；后端仅当TestStart时配置仍为 unverified、租户不存在任何 enabled/default Model，并且验证Success提交时该Condition仍成立，才在同一times提交中将本配置设为 enabled/default。若已有AvailableModel则只记录验证Result，禁止覆盖现有Default。普通重测只Update验证Status，不得改变 enabled/default。

### 5.5 Default Model一致性

ModelStatus始终满足 `enabled=false => is_default=false`；任何禁用Actions必须在同一事务清除Default。反向设置Default要求 `enabled=true` 且 trust 合L。设置Default Model必须在单一事务中Complete：

1. 用 revision/CAS 验证Target配置未被并发Edit；
2. 验证Target配置已验证且 enabled；
3. 清除同租户原Default；
4. 设置新Default；
5. 检查受影响Row数并提交。

SQLite 必须Create部分唯一索引，保证每租户至Many一itemsDefault Model；“Default必须 enabled”由上述事务不变量和集中服务保证：

```sql
CREATE UNIQUE INDEX IF NOT EXISTS uq_model_configs_tenant_default
ON model_configs(tenant_id) WHERE is_default = 1;
```

建索引前只在 enabled Default中以 `updated_at DESC, id ASC` OK保留一entries，其余及所有 disabled default 一律Cancel并记录迁移日志；不存在AvailableDefault时不擅自选择。SQLite 路径同时使用 `BEGIN IMMEDIATE`、ConditionUpdate与受影响Row数检查。唯一约束冲突Back 409，不能静默覆盖。后台任务启动时获取完整不可变快照，任务Running不混用新旧 revision。

### 5.6 迁移与跨Version兼容

- Add列，不Delete旧列；
- 迁移必须使用项目现有 `app_data_migrations` 幂等标记，并先检查列、部分唯一索引和关键 schema invariant 是否存在；marker 存在但 schema 不完整时，必须进入只修复 schema/invariant 的路径，不能静默跳过，也不能Reset已验证数据；
- SQLite 先 `ALTER TABLE` 增加可空/带Default列，再回填旧数据，最后Execute完整性检查；
- 重复启动和迁移中断后重启必须安全；
- Current产品若仅正式支持 SQLite，需要在PublishDescription中明确；若支持其他数据库，必须先提供正式迁移脚本，不能依赖 SQLite 启动迁移；
- Publish迁移前备份数据库；
- 记录迁移耗时并评估大库写锁Time。

SQLite 启动迁移按单items `BEGIN IMMEDIATE` 事务Execute，迁移 ID 建议为 `model_api_protocols_v1`：检查 `PRAGMA table_info(model_configs)`，按缺失情况分别Execute `ALTER TABLE model_configs ADD COLUMN ...`；回填 `api_protocol`、revision、验证Status和协议参数分区；清理重复Default并Create部分唯一索引；校验不存在 NULL/Unknown协议；最后写入 `app_data_migrations` 并提交。若 marker Already Exists但列或唯一索引缺失，只Execute schema/invariant 修复并保留现有 trust、fingerprint、revision 和验证Result。任一步Failed必须整体Roll Back，下一times启动可安全重试。Test必须覆盖两items进程并发启动以及每items DDL、回填、索引和迁移标记写入点Failed。SQLite 无L通过后续 `ALTER COLUMN` 收紧约束，因此Run时校验与新建库 schema 必须同时覆盖非空和枚举约束；若决定重建表收紧约束，需要另立迁移并评估锁表Time。

直接Roll Back到Current旧二进制并不安全：旧Run时会Ignore新协议Field，把 enabled Anthropic 配置按 Chat 协议Call。因此采用 expand/contract Publish：

1. **兼容栅栏Version**：先增加 `api_protocol`、验证Status、统一快照和Run时Reject非 Chat 协议；此Version不能Create Anthropic 配置；
2. **Anthropic 功能Version**：兼容栅栏Version覆盖到位后，再Publish Driver 和Create入口；
3. **Roll Back策略**：优先切回已验证的 Chat Default Model并Roll Back到兼容栅栏Version，而不是Roll Back到不识别协议的更老Version；
4. 若必须Roll Back到更老Version，必须先Execute经过演练的数据库降级脚本：Cancel所有 Anthropic Default、禁用所有 Anthropic 配置，并验证至Low一items Chat Default配置Available；
5. 自动Update回退不得跨过兼容栅栏Version。

跨Version矩阵必须覆盖：旧前端/兼容后端、新前端/兼容后端、新前端/Anthropic 后端，以及带 enabled/default Anthropic 数据的二进制回退。

| 前端 / 后端组合 | 允许Row为 | 禁止Row为 | 预期用途 |
| --- | --- | --- | --- |
| 旧前端 + 兼容栅栏后端 | 读写并Run既有 Chat 配置 | Create或Run Anthropic | 兼容期过渡 |
| 新前端 + 兼容栅栏后端 | 展示 Chat 协议并Run Chat | 展示、Save或Run Anthropic | 栅栏Version验证 |
| 新前端 + Anthropic 后端 | 按验证Status机管理两种协议 | 未验证配置Enable或设Default | 正式功能Version |
| 任意前端 + 新协议配置Disable | Chat 正常Run | Anthropic 配置保留但不参与Run | 故障前向Roll Back |
| 兼容栅栏后端 + 含 Anthropic 数据库 | Ignore并Reject Anthropic，Chat Default仍Available | 将 Anthropic 当 Chat Call | 二进制回退演练 |

## 6. 统一Run时配置

引入不可变内部配置，替代手写 `SimpleNamespace`：

```python
@dataclass(frozen=True)
class ResolvedModelConfig:
    id: str | None
    api_protocol: ModelApiProtocol
    base_url: str | None
    api_key_encrypted: str
    model: str
    temperature: float
    max_output_tokens: int
    protocol_options: Mapping[str, Any]
    config_revision: int
    security_revision: int
```

该 DTO 只Save加密密钥。`frozen=True` 不提供深度不可变保证，因此 `protocol_options` 必须先深拷贝并转换为只读 mapping，内部嵌套集合也转换为不可变结构。API Key 明文只在 Driver 构造边界短暂解密，不进入 dataclass repr、异常、span、后台任务载荷或持久化快照。

统一入口：

```python
def resolve_model_config_for_runtime(
    db: Session, tenant_id: str, config_id: str
) -> ResolvedModelConfig:
    ...

def resolve_model_config_for_verification(
    db: Session, tenant_id: str, config_id: str, attempt_id: str
) -> ResolvedModelConfig:
    ...
```

这两items函数属于同一items集中解析模块，是仅有的Model Configuration出口，且必须在内部按 tenant/config ID 读取数据库CurrentRow，不能接受可能陈旧的 ORM row。runtime 入口检查 `enabled`、`trust_status/fingerprint`、协议枚举、Current `config_revision/security_revision` 和Current协议参数分区；只允许 `verified`，以及兼容期只读Run的 Chat `legacy_trusted`。verification 入口允许 unverified/disabled，但仍检查租户权限、协议枚举、attempt ID、security revision、options allowlist 和密钥Status。安全门Success后产生的不可变 DTO 是该times任务的授权快照；已Start任务按该快照Complete，新的任务必须重新解析。按Model ID、Default Model、AgentModelBinding、后台任务等所有路径都必须经过对应入口。`LLMClient` 只接受 `ResolvedModelConfig`，禁止直接接收 ORM row、`SimpleNamespace` 或前端请求对象。

以下路径必须All使用该Type：

- 普通聊天；
- Router、Step Agent、Reflection、Response Generator；
- K识路由、K识发现；
- Skills生成、改写、反思；
- 通用Skills选择、Run、修复、审查和Reply；
- Memory捕获；
- Feedback分析；
- Scheduled Tasks；
- Conversation标题；
- 后台线程和异步任务。

禁止继续手写Model Configuration快照。需要调整 token 上限时使用：

```python
dataclasses.replace(config, max_output_tokens=...)
```

## 7. 协议 Driver 架构

### 7.1 内部标准请求

```python
@dataclass(frozen=True)
class ModelRequest:
    system_prompt: str
    messages: tuple[ModelMessage, ...]
    temperature: float
    max_output_tokens: int
    json_mode: bool = False
    protocol_options: Mapping[str, Any] = field(default_factory=MappingProxyType)
    cancellation: CancellationToken | None = None
```

```python
@dataclass(frozen=True)
class ModelMessage:
    role: Literal["user", "assistant"]
    parts: tuple[TextPart | ImagePart, ...]
```

System Prompt 独立于 messages：

- Chat Driver 转换为 `role=system`；
- Anthropic Driver 转换为顶层 `system`；
- 未来 Responses Driver 转换为 `instructions`。

### 7.2 标准响应

```python
@dataclass(frozen=True)
class ModelResponse:
    text: str
    response_id: str | None
    stop_reason: str | None
    usage: ModelUsage
```

```python
@dataclass(frozen=True)
class ModelUsage:
    input_tokens: int | None = None
    output_tokens: int | None = None
    total_tokens: int | None = None
    cache_read_tokens: int | None = None
    cache_write_tokens: int | None = None
```

流式 Driver 产生统一内部事件；`LLMClient.generate_text_stream()` 继续只向业务层暴露 `Iterator[str]`，其余事件用于观测。

流式生命周期要求：

- Driver 必须用 context manager/finally Close SDK 上游流；
- SSE relay 断开Default不Cancel独立后台 worker，保留Current断线重连后继续读取Result的语义；
- User显式Cancel必须把 cancellation token 传播到 worker 和 Driver，主动Close SDK stream；应用退出做 best-effort Close；业务 generator 收到 `GeneratorExit` 时在 `finally` Close；
- Driver 必须读取 `ModelRequest.cancellation`，流式路径还须持有可主动Close的 stream handle，不能只在收到下一items chunk 后轮询Cancel标记；非流式 SDK Call必须使用可Close transport/任务封装响应Cancel；
- 首itemsUser可见 token 之前允许按现有空流策略重试；
- 一旦输出首itemsUser可见 token，任何中断都不得自动重试，避免重复Text；
- Cancel记录为 `cancelled`，不是 provider failure；
- 即使结束事件缺Low usage，也必须正常Complete并以空指标记录；
- SDK 自带重试与 StaffDeck 重试只能Enable一层，避免请求倍增。

### 7.3 Driver 接口

```python
class ProtocolDriver(Protocol):
    def complete(self, request: ModelRequest) -> ModelResponse: ...
    def stream(self, request: ModelRequest) -> Iterator[ModelStreamEvent]: ...
```

Driver 使用 typed error 表达Capabilities和上游Failed：

```python
class UnsupportedRequestFeature(LLMError):
    feature: Literal["native_json"]

class ModelCallError(LLMError):
    def __init__(self, *, category, safe_user_message, status_code,
                 request_id, retryable, api_protocol):
        super().__init__(safe_user_message)
        ...
```

`ModelCallError` 必须显式初始化 `Exception.args` 并提供稳定 `__str__`；结构化元数据作为只读属性，避免 dataclass 继承 Exception 后日志Text为空或不稳定。

只有 Driver 明确识别出原生 JSON 参数不受支持时，才能抛出 `UnsupportedRequestFeature("native_json")` 让Platform去掉该参数重试。401、403、404、429、超时和普通 400 不得触发Capabilities降级或协议切换。

Driver 仅负责协议转换，不负责：

- JSON 解析与修复；
- Agent 路由；
- ToolExecutor；
- SkillsStatus推进；
- Conversation持久化。

## 8. OpenAI Chat Completions Driver

第一阶Sectionfrom现有 `LLMClient` 原样抽取，保证Row为不变：

- 使用 `OpenAI(...).chat.completions.create()`；
- System Prompt 转为第一entries system message；
- Image保留 `image_url` Format；
- JSON 模式尝试 `response_format={"type": "json_object"}`；
- 不支持 JSON Mode 时通K上层降级为普通Text；
- 流式读取 `choices[].delta.content`；
- 保留现有空输出重试、Error脱敏、thinking 扩展和观测指标。

现有 OpenAI Compatible 配置和Test必须零Row为变化。

## 9. Anthropic Messages Driver

### 9.1 请求

- 使用 Anthropic Messages 协议；
- System Prompt 使用顶层 `system`；
- messages 只包含 `user` 与 `assistant`；
- 必要时合并连续同Role消息；
- 使用 `max_tokens`、`temperature`；
- 只读取 Anthropic 协议参数分区；本期 allowlist 为空；
- 第一版不Send thinking 或 tools 参数。

消息规范化发生在内部标准消息层、token 裁剪之后、协议映射之前。合并连续Role时按 content block 顺序拼接，不能压成字符串；不得丢失Image或同轮阶Section消息。空 assistant block 被Delete；Image只能进入 user block。若裁剪后首entries为 assistant，则继续向前保留与它对应的Recent user 消息；仍无L恢复合L上下文时Delete孤立 assistant 并记录低基数原因指标，绝不伪造UserContent。无L满足 Anthropic Role约束时在Send前Back稳定Error。

### 9.2 Text响应

- 拼接响应中所有 `type=text` 的 content block；
- thinking block 不作为User可见Text；
- 无Text时进入统一空输出重试；
- 映射 response ID、stop reason 和 usage。

### 9.3 流式响应

- 只将Text delta 转为 `text_delta`；
- 记录首TextTime、事件数量、结束原因、usage 和 response ID；
- 只有 thinking、没有Text时视为空流；
- 供应商Error转换为统一 `LLMError`。

### 9.4 Image

现有 StaffDeck Image为 OpenAI 风格 Data URL：

```json
{"type":"image_url","image_url":{"url":"data:image/png;base64,..."}}
```

Anthropic Driver 转为 base64 image source。

本期支持 MIME：

- `image/jpeg`；
- `image/png`；
- `image/gif`；
- `image/webp`。

不自动下载远程 URL，避免 SSRF。远程 URL 或非L Data URL 在Send前Back可读Error。

第一版采用OK的本地安全上限：按 Base64 严格解码后的字节计量，单图 `<= 5 MiB`、单请求最Many 6 张、所有Image合计 `<= 18 MiB`、标准请求序列化后总正文 `<= 25 MiB`，边界值允许。校验顺序固定为Format/MIME → 单图 → 数量 → 解码Image总量 → 序列化正文，因此同时超限时Back最先命中的稳定Error码。超限分别Back `MODEL_IMAGE_TOO_LARGE`、`MODEL_TOO_MANY_IMAGES` 或 `MODEL_REQUEST_TOO_LARGE`。同时校验 Data URL MIME、Base64 完整性、声明 MIME 与 magic bytes 一致及允许Type，不把 Base64 Content写入日志。这些是 StaffDeck 首版保护值，不代表上游Model极限；后续只能通过Version化配置调整并补契约Test。

### 9.5 JSON

Anthropic Driver 不伪造 OpenAI `response_format`。

统一 `generate_json()`：

1. 对 Anthropic 请求增加“仅Back JSON object”的PlatformTip；
2. 获取普通Text；
3. 复用现有 `_loads_llm_json()`；
4. 解析Failed继续使用现有 JSON repair payload 重试；
5. 不在 Driver 内Copy JSON 修复逻辑。

`generate_json()` 增加Optional的 `validator: Callable[[dict], T]`。JSON 请求共享一times wall-clock deadline 和总尝试预算：首版Default deadline 为 120 秒、最Many 3 times上游请求（首times生成 + 最Many 2 times repair）；每times请求超时取 `min(配置的单times超时, 剩余 deadline)`。解析Failed及 validator 抛出的受控业务 schema Error消耗 repair times数，repair payload 包含脱敏后的校验Summary；429、网络Error和 timeout 消耗上游请求times数但不伪装成 repair，只有Error标记 retryable 且 deadline 足够时才可重试。指数退避上限 2 秒且计入 120 秒总 deadline。UserCancel通过 `ModelRequest.cancellation` 主动Close非流式 SDK 请求并立即Terminate，不再 repair。现有 Chat 如需保留不同预算，必须通过协议合同Test证明线Row为兼容，并在兼容栅栏阶Section单独记录例外，不能沿用 600 秒乘Manytimes repair 的无界总耗时。未传 validator 时只保证可解析 JSON；Router、Step Agent、Skill 等结构化业务Call必须迁移为传 validator，“可解析”不等于业务合L。

## 10. Gemini Generate Content Driver

Gemini 首版使用 HTTPX 直接实现，不引入供应商 SDK：

- 普通请求：`POST {base_url}/v1beta/models/{model}:generateContent`；
- 流式请求：`POST {base_url}/v1beta/models/{model}:streamGenerateContent?alt=sse`；
- LLM Center 使用 `Authorization: Bearer`，同时保留标准 Gemini `x-goog-api-key` header；
- `system` 消息映射为顶层 `systemInstruction`；
- user/assistant 映射为 Gemini `user`/`model` contents，并合并连续Role；
- `temperature`、`max_tokens` 映射到 `generationConfig.temperature`、`maxOutputTokens`；
- JSON 生成使用 `generationConfig.responseMimeType=application/json`；
- Gemini SSE 的 `data:` JSON chunk 转换为统一 Chat 风格 chunk；
- `thought=true` parts 不作为User可见Text；
- Image Data URL 转为 `inlineData`，沿用统一Image数量、大小和正文上限；
- 不读取 Chat `extra_body` 或 thinking 参数。

LLM Center 的 Anthropic/Gemini Base URL 可以填写为 `https://llm-center.modelbest.cn/llm` 或内网地址 `https://llm-center.modelbest.co/llm`。OpenAI SDK 的 Base URL 必须按中转站定义原样Save和使用，Platform不猜测也不自动补 `/v1`；LLM Center 的 OpenAI 配置应填写 `https://llm-center.modelbest.cn/llm/v1`，而将 `/llm` 自身定义为Version根的自定义中转站仍可直接填写 `/llm`。

## 11. `LLMClient` 对外兼容

业务层接口保持不变：

```python
generate_text(..., cancellation=None) -> str
generate_text_stream(..., cancellation=None) -> Iterator[str]
generate_json(..., validator=None, cancellation=None) -> T | dict[str, Any]
```

内部变化：

1. 将现有消息投影为标准 `ModelRequest`；
2. 根据 `ResolvedModelConfig.api_protocol` 选择 Driver；
3. 统一处理空输出重试、JSON 修复、观测和Error；
4. 不允许协议Failed after自动切换 Driver。

## 12. 前端落地

### 12.1 Model管理Page

将自由Text Provider 改为“API Protocol”下拉框：

- OpenAI Chat Completions 兼容；
- Anthropic Messages 兼容。
- Gemini Generate Content 兼容。

协议切换动态Update：

| Field | Chat Completions | Anthropic Messages | Gemini Generate Content |
| --- | --- | --- | --- |
| Base URL 示例 | `https://host/v1` | `https://api.anthropic.com` | `https://llm-center.modelbest.cn/llm` |
| API Key 示例 | `sk-...` | `sk-ant-...` | `sk-...` |
| Model 示例 | 服务端Model ID | Claude 或代理Model ID | Gemini 或代理Model ID |
| 协议扩展参数 | 仅允许 Chat allowlist 参数 | 本期不开放 | 本期不开放 |

如果User已填写 Base URL，切换协议时不自动覆盖；Save时按第 5.3 节禁用配置并使验证失效。各协议参数分区保留，但不会跨协议传递或Execute。

### 11.2 首times配置弹窗

与Model管理Page共享同一协议选项、Default值和校验逻辑，禁止两套表单各自维护协议规则。

### 11.3 Model显示

列表、Model下拉和聊天ModelTip显示协议Name，不再显示误导性的 Provider Text。

### 11.4 国际化

同步Update中英文文案，包括：

- API Protocol；
- 协议Name；
- 配置Error；
- Anthropic 连接Tip；
- 不支持远程Image；
- 协议变更后需重新Test。

## 13. 配置 API

Create/Update接口要求：

- `api_protocol` 必须是已实现枚举；
- 所有新配置一律Save为 unverified、disabled、non-default，不能自动把租户第一entries配置Set as Default；
- `model`、API Key 和 token 上限合L；
- Temperature 按协议校验：Chat Completions 保持现有 `0..2` 兼容范围，Anthropic Messages 使用 `0..1`；迁移不改写已有 Chat 值；
- 新建时若 API Key 为空则Reject；Edit时空 API Key 表示不Edit；
- 协议变化Execute禁用、CancelDefault并使验证失效；协议参数按分区保留且不得跨协议读取；
- Unknown旧 `provider` Back 422。

连接Test：

- 使用Save配置的实际协议 Driver；
- 将“连接Success”和“Capabilities认证”分开：基础连接Test验证非流式Text；Enable为全PlatformModel前还需验证流式Text和最小业务 JSON；Image标记为未验证，或由Administrator显式ExecuteImageCapabilitiesTest；
- 不将Failed配置自动设为 enabled/default；
- Back `api_protocol`、可读Error和脱敏 request ID；
- 不Back API Key、请求头或完整上游响应体。

Capabilities验证总 deadline 为 90 秒并Close SDK 自动重试。Text探针 `max_tokens=32`、connect/read/total timeout 为 `5/20/25` 秒；流式探针 `max_tokens=32`、`5/20/25` 秒；JSON 探针 `max_tokens=128`、`5/30/35` 秒。每项最Many一times上游请求，按Text → 流式 → JSON 顺序Execute；某项Failed仍继续其余项，只要剩余 deadline 足够，否则剩余项Back `MODEL_VERIFICATION_DEADLINE_EXCEEDED`。只有All必需Capabilities通过，才原子写入新的 verified 指纹；Failed只Update attempt Status，不撤销关键配置未变化时的旧信任。

CapabilitiesTest HTTP 200 响应固定包含：`attempt_id`、`trust_status`、`attempt_status` 和 `capabilities[]`；Capabilities ID 固定为 `text`、`stream`、`json`、Optional `image`，每项包含 `id/success/error_code/latency_ms/request_id`，不得Back上游原文。

## 14. Error处理与安全

统一ErrorCategory：

| 内部Category | StaffDeck HTTP | 稳定业务码 | UserTip |
| --- | --- | --- | --- |
| authentication | 422 | `MODEL_AUTHENTICATION_FAILED` | API Key 无效 |
| permission | 422 | `MODEL_PERMISSION_DENIED` | Current凭据无Model权限 |
| not_found | 422 | `MODEL_ENDPOINT_NOT_FOUND` | Base URL、Endpoint或Model不存在 |
| rate_limit | 429 | `MODEL_RATE_LIMITED` | 被限流或额度不足 |
| timeout | 504 | `MODEL_TIMEOUT` | Model服务连接超时 |
| invalid_request | 422 | `MODEL_INVALID_REQUEST` | 请求参数与所选协议不兼容 |
| empty_output | 502 | `MODEL_EMPTY_OUTPUT` | Model未BackAvailableText |
| upstream | 502 | `MODEL_UPSTREAM_ERROR` | Model服务暂时不Available |
| unsupported_protocol | 422 | `MODEL_PROTOCOL_UNSUPPORTED` | API Protocol未实现 |

API Back稳定Error结构：

```json
{
  "code": "MODEL_RATE_LIMITED",
  "category": "rate_limit",
  "message": "Model服务被限流或额度不足",
  "retryable": true,
  "api_protocol": "anthropic_messages",
  "request_id": "req_..."
}
```

上游原始Error不直接Back API。原始异常只进入受控 debug 日志，并经过统一 scrubber。

连接/CapabilitiesTest是一items被正常处理的检测Actions：只要Test任务本身SuccessExecute，HTTP Back 200，并在 `capabilities[]` 中逐项Back `success/error`；配置不存在、权限不足、非LStatus或请求 schema Error仍使用标准 4xx。普通Model业务Call按上表Back HTTP Status。前端只能依赖 StaffDeck Status和稳定业务码，不能依赖上游文案。

安全要求：

- 脱敏 `sk-...`、`sk-ant-...`、Authorization、`x-api-key`；
- 日志不记录完整请求头或供应商响应体；
- Base URL 仅允许 `http/https` 且禁止 userinfo；日志仅记录 host/port。桌面本地部署允许 localhost、内网和企业代理；服务端部署必须Enable SSRF 网络策略；
- Anthropic Image只接受受支持 Data URL；
- 协议配置在后台任务快照中不可丢失或被覆盖。

## 15. 观测

每timesCall统一记录：

```text
api_protocol
model
endpoint_host
request_kind
stream
input_tokens
output_tokens
total_tokens
cache_read_tokens
cache_write_tokens
stop_reason
provider_response_id
latency_ms
ttft_ms
```

`request_kind`：

```text
chat.completions
anthropic.messages
```

保留现有 `chat.completions` 和 `cached_input_tokens` 指标Name，避免破坏既有面板；Add Anthropic cache Field时同时写统一 `cached_input_tokens`，原始 cache read/write 仅作为Optional扩展。不得将Model品牌推断为协议或供应商。

灰度使用 5/15/60 分钟滚动窗口，每 5 分钟评估一times，并与同业务链路过去 7 天 Chat 基线比较。首版放量规则：样本不足 100 times只告警不自动Action；15 分钟样本达到 100 后，Success率低于 98% 或比 Chat 下降超过 2 items百分点、429 率超过 5%、空输出率超过 1%、JSON 最终Failed率超过 2%、latency P95 或 TTFT P95 超过各自 Chat 基线 1.5 倍，任一Condition连续两times评估触发PauseAdd灰度并禁止 Anthropic 成为新Default，同时报警；不自动中断已经Start的请求或流。Chat 对应指标样本不足 100 或基线为零时，该相对指标只告警，仍应用Success率/Error率绝对阈值。60 分钟恢复窗口AllMeets Target后仅允许AdministratorPerson工恢复。阈值应配置化并审计变更，但Publish时必须有上述保守Default值。观测标签禁止使用高基数请求正文、完整 URL 或User输入。

## 16. 桌面端与依赖

若采用 Anthropic 官方 Python SDK：

- 增加 `anthropic` 依赖；
- Update `backend/pyproject.toml`；
- Update PyInstaller spec hidden imports；
- Update四Platform runtime 构建；
- 验证最终安装产物中可Import SDK；
- 验证 macOS Intel/Apple Silicon、Windows 和 Linux Target（按现有Publish矩阵）；
- 验证升级安装不影响数据库迁移。

依赖必须锁定经过验证的Version Scope，并检查与现有 `httpx`、`pydantic` 的依赖冲突、CA bundle、系统代理和自定义企业证书。最终产物需要覆盖CurrentPublish矩阵的 macOS ARM、macOS Intel、Windows 和 Linux，而不只验证Source Code环境。SDK Default重试Close，由 StaffDeck 统一控制。

如果使用现有 `httpx` 自Row实现，可减Low打包依赖，但需要自Row维护流式事件、ErrorType和协议Version。为降低协议维护风险，本方案推荐官方 SDK，并将打包验证列为Publish门禁。

提供仅在Test构建或显式Test环境Enable的包内诊断入口：

```text
staffdeck --protocol-smoke anthropic_messages --base-url http://127.0.0.1:<port>
```

四Platform CI 必须from最终 `.app`、Windows 安装产物和 Linux 产物内部Execute该入口，经实际锁定Version的官方 SDK 请求本地契约服务器。入口仅存在于Test构建，只接受 loopback Base URL 和编译时固定Test token，RejectUser传入 Key、非 loopback 地址及正式构建Call，也不得打印Test token。

## 17. 实施阶Section

### 阶Section A：协议Field与配置快照

Target：Model请求线协议不变；API/UI 存在可观察的兼容升级。

- Add `api_protocol` 与迁移；
- Add后端枚举和 API 兼容；
- Add `ResolvedModelConfig`；
- 替换All手写Model快照；
- 前端 Provider 改为 API Protocol；
- Current唯一Available协议仍为 Chat Completions；
- 全量回归现有ModelRow为。

该阶Section作为可独立Publish的兼容栅栏Version：只能Save/Execute Chat Completions，Run时明确Reject任何其他协议。Complete旧前端/新后端与新前端/新后端兼容Test后先Publish，不与 Anthropic Driver 同批Publish。

建议提交：

```text
refactor(models): introduce explicit model API protocols
```

### 阶Section B：抽取 Chat Completions Driver

Target：纯重构，Row为不变。

- 抽取现有请求、流式、usage、Error逻辑；
- `LLMClient` 改为统一Run时；
- 现有 LLM Test原样通过；
- 增加 Driver 合同Test。

建议提交：

```text
refactor(llm): extract Chat Completions protocol driver
```

### 阶Section C：开放Many协议Capabilities

- 加入官方 SDK 和打包依赖；
- 实现Text、流式、Image和 usage；
- 接入统一 JSON 修复并扩展Error脱敏；
- OpenAI Chat、Anthropic Messages、Gemini Generate Content 作为已实现协议直接开放Create、Test、Enable和设Default；
- 所有协议统一受验证指纹、enabled/default Status、租户权限和集中 resolver 约束；
- 协议异常时由AdministratorDisable对应Model并切换到已验证的其他Default Model，不使用环境变量隐藏产品Capabilities。

建议提交：

```text
feat(llm): support Anthropic Messages protocol
```

协议实现仍应按 Driver、Test入口、配置验证和RunEnable拆分提交，并保持数据库前后兼容；产品Publish后不再通过本地环境变量隐藏已支持协议。

### 阶Section D：Document与Publish

- Update README、README.zh、教程和 Onboarding；
- Update配置示例；
- 构建桌面安装包；
- Execute升级、Roll Back和冒烟Test；
- 分阶SectionEnable Anthropic 和 Gemini 配置。

建议提交：

```text
docs(models): document supported API protocols
```

### 后续阶Section：OpenAI Responses

Complete独立 Driver、流式事件、`text.format` 和无Status策略后，再将 `openai_responses` 加入生产枚举和前端选项。本期不Create不可Execute的 Responses 配置。

## 18. Test策略

### 17.1 单元Test

- 旧 `provider=openai_compatible` 迁移正确；
- Unknown协议Create/Update被Reject；
- 协议变化自动禁用、CancelDefault并使验证失效，各协议参数分区互不泄漏；
- `ResolvedModelConfig` Field完整且不可变；
- 所有 token 调整使用 `replace()` 并保留协议；
- Chat 消息、Image、JSON 和流式映射不变；
- Anthropic system、消息、Image和 usage 映射正确；
- 连续同Role消息正确合并；
- Anthropic JSON 不Send OpenAI `response_format`；
- Anthropic JSON repair 保留原始任务上下文；
- API Key 和 request ID Error信息正确脱敏。
- 验证指纹只认证Current security revision，Test期间关键配置并发Edit会使Result作废；
- 同一安All Versions的并发验证只有最新 attempt 可写回，过期 verifying 可安全接管；
- 历史 enabled Chat 迁移为 `legacy_trusted` 后不中断，关键Field首timesEdit即退出兼容Status；
- 调整温度/token 只增加普通 revision，不破坏已验证安全指纹；
- 协议Update即使携带 `enabled=true/is_default=true` 仍强制失效；
- 设置Default使用 CAS，冲突Back 409，单租户至Many一items enabled default；
- typed error 只有 `UnsupportedRequestFeature(native_json)` 可以触发 JSON Mode 降级。

### 17.2 集成Test

对三items协议分别覆盖：

- Model连接Test；
- 普通聊天；
- 流式聊天；
- Router JSON；
- Step Agent JSON；
- Response Generator；
- K识Search和K识发现；
- Skills生成和改写；
- 通用Skills选择、生成、修复和Reply；
- Memory捕获；
- Feedback分析；
- Scheduled Tasks；
- Conversation标题。

### 17.3 兼容与FailedTest

- 现有 Chat 配置升级后可直接使用；
- 带 Anthropic 配置的数据只能回退到兼容栅栏Version，且该Version必须RejectExecute Anthropic；
- 401、403、404、429、超时、空Text、空流；
- 非L Base64、Unknown MIME、远程Image URL；
- 协议与 Base URL 不匹配；
- 并发EditDefault Model；
- 后台任务在配置Edit或Delete后的Row为；
- 切换协议后另一协议参数不泄漏；
- 旧前端/兼容后端、新前端/兼容后端、新前端/Anthropic 后端组合；
- 带 enabled/default Anthropic 数据直接Roll Back到兼容栅栏Version；
- SQLite 全新库、上一正式版库、重复启动幂等、迁移中断恢复、Unknown旧 provider 和大库锁Time；
- 首 token 前空流可重试、首 token 后Failed不重试、显式CancelClose上游、SSE relay 断开不Cancel worker 和 usage-only 结束；
- JSON 可解析但不符合 Router/Step/Skill 业务 schema；
- 并发Test与Edit、并发设置Default、后台任务使用不可变 revision 快照。
- Image在单图/数量/总字节/总正文边界及超限 1 byte 时Back稳定Error码；
- JSON 在 120 秒 deadline、三times请求预算、429/timeout 和UserCancel下不超预算；
- DisableModel后，集中 resolver 必须阻止绑定、后台任务和所有新Call，且不强杀已有流；
- 所有ModelSource均无L绕过集中解析模块的 runtime/verification 安全门。

### 17.4 桌面Test

- 全新安装；
- from上一Version升级；
- SQLite 迁移；
- Chat、Anthropic 与 Gemini 真实或契约环境连通；
- 最终安装产物内 SDK Import；
- 签名、公证、安装和启动；
- 无网络和代理网络环境ErrorTip；
- macOS ARM、macOS Intel、Windows、Linux 最终产物Import SDK 并走本地协议契约请求。

### 17.5 协议契约与真实服务

建立本地 HTTP 契约服务器，不只 mock SDK 方L。契约Test断言：

- 最终 URL、headers 和协议Version头；
- system、Role合并、Text/Image content block；
- token、temperature、stream 参数；
- 非流式响应、完整流事件、缺失 usage 和乱序/Error事件；
- 401、403、404、429、超时和非L请求映射；
- 请求与日志不泄漏 Key、Base64 或User正文。

本地契约Test必须由生产 Driver 通过实际锁定Version的官方 SDK 发起，禁止用平Row手写 HTTP fixture 代替 SDK 路径。Publish候选最终安装包还必须使用受限 Anthropic Test Key Execute真实服务 smoke：非流式Text、流式Text和一items Router/Step Agent JSON 链路。记录Model ID、Test日期和Result；真实服务Test Failed阻断Publish。

### 17.6 前端自动化

前端采用 Vitest + Testing Library 做共享表单逻辑单测，采用 Playwright Chromium 做浏览器 E2E；release CI 启动隔离的临时 SQLite 后端和本地协议契约服务，不连接真实User数据。覆盖两items配置入口选项一致、未实现 Responses 不出现、协议切换失效验证、旧 URL 不被静默覆盖、未验证配置无LEnable/设Default，以及稳定Error码展示。

## 19. Publish门禁

Publish前必须满足：

1. 现有 Chat Completions 全量Test Passed；
2. Anthropic Driver 单元和契约Test Passed；
3. 关键业务链路双协议集成Test Passed；
4. 数据库升级和Roll Back演练通过；
5. macOS ARM、macOS Intel、Windows、Linux 最终产物打包冒烟通过；
6. API Key 与日志脱敏审查通过；
7. 未实现 Responses 不出现在 UI/API 枚举；
8. 协议切换不会让未Test配置成为Default；
9. Document和中英文文案Complete；
10. 配置验证Status机和Default Model并发约束演练通过；
11. 本地协议契约服务器与真实 Anthropic Publish候选 smoke 通过；
12. 四Platform最终产物冒烟通过；
13. from干净 worktree/明确基线构建，`git status --porcelain` 为空。

这些门禁必须进入 `.github/workflows/release.yml`：release/build job 显式依赖后端全量Test、前端 build/i18n/组件Test、协议契约、迁移、四Platform package smoke 和安全扫描。只在Document中声明而未由 CI 强制Execute，不视为门禁Complete。

## 20. Roll Back方案

- Publish前备份数据库；
- 首选将Default Model切回已验证的 Chat 配置，并Disable异常协议Model；
- 如需回退二进制，只允许回退到已验证能Reject非 Chat 配置的兼容栅栏Version；
- 新列和协议分区保留，兼容栅栏Version必须Ignore并RejectExecute Anthropic；
- 禁止直接回退到不识别 `api_protocol` 的旧二进制；确需跨越栅栏时，必须先Run并验证数据库降级脚本；
- 不Delete Anthropic 配置和密钥，避免不可逆数据损失；
- 若 Driver 存在问题，由Administrator切换Default Model并Disable异常协议配置；桌面端主要依赖兼容栅栏Version、应用Update和经过演练的本地数据库降级。

## 21. 验收标准

只有同时满足以下Condition，才视为 StaffDeck 已支持 Anthropic Messages 与 Gemini Generate Content：

- Administrator可明确选择 Anthropic Messages 协议；
- 配置可Save、Test、Enable并Set as Default；
- 普通与流式聊天正常；
- Router、Step Agent、Reflection 和 Response Generator 正常；
- K识发现和Skills生成正常；
- 通用Skills、Memory和后台任务不丢失协议；
- Image输入正确转换或明确Reject；
- JSON 任务能够解析和修复；
- Error、usage 和观测Field正确；
- 桌面打包Version可Run；
- 现有 Chat Completions 配置没有Row为回归；
- 未实现的 OpenAI Responses 不可被配置。
