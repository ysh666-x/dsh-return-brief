# 回来简报（dsh-return-brief）v0.1 实现规格

> 定稿：所有已讨论优化并入。标「待验证」的是实现第一步要核对宿主接口的点。

## 0. 一句话与范围

用户离开又回来时，在输入框上方给出一张从会话日志确定性计算出的简报：待你决定、正在执行、你不在时完成了什么、是否在打转。两个出口：卡片和 `/brief` 命令。v0.1 不调模型。

**v0.1 做**

- Host 投影 `returnBrief`：`sessionProjections` 纯 fold + 有界物化视图。
- 顶部任务锚点：当前 goal 的 objective（若可用），否则最近一条人类输入的预览。
- 待决：当前回合的审批 + 现有 `userQuestions` 投影的 active 项 + 阻塞中的 `ask_user_question` 调用；带配对命令标题、问题选项（最多 3 个 label）和 intent 标签。
- 状态行：上一轮非正常结束原因（`turn/end.reason`）；自上次简报以来的审批结果汇总（批准/拒绝/取消/不可用）。
- 进展：编辑过的文件、命令组、停滞检测、运行中命令、聚合与折叠。
- 客户端：`conversation.input.dock` 卡片；返回触发；多标签去重；睡眠检测；已读水位；证据悬停预览/复制 seq 引用；折叠项临时展开；复制简报；问题的“定位”；关闭后的“待决 N”小标记；无障碍。
- 设置：`plugins.row.config` 三个字段（任意非负整数），保存即生效。
- `/brief` human command（不产生模型消息）。
- 测试与验收用例。

**v0.1 不做**

- 模型推荐/总结、测试通过数解析（只依据结果的 `isError` 判断成败）、PTC 子调用与子智能体内部明细、多会话总表、headless 打印、跨浏览器已读同步。

**二期**

- `returnBriefBadge` 小投影 + 会话列表待决角标（需先确认侧栏会话行扩展点）；多会话总表；provider 扩展；版本化测试数字解析器；后台任务（`ctx.jobs`）合并；长等待系统通知（默认关）；其他会话待决行；目标/待办进度联动。

## 1. 事实来源与口径

| 事实 | 事件/来源 | 口径 |
|---|---|---|
| 回合是否开着 | `turn/start` / `turn/end` | 观测 |
| 审批待决 | `approval/asked`（id、toolName、callId?、reason?）无配对 `approval/decided`，且回合仍开着 | 观测；`turn/end` 时丢弃残留，崩溃恢复会关闭回合，因此重启后不会把已失效的审批当"还在等" |
| 命令调用与结果 | `tool/call`（name、arguments JSON 字符串、callId）、`tool/result`（message.isError、error.code） | 观测；`isError` 为唯一失败判据，退出码不解析 |
| 文件编辑 | 编辑工具适配器（实现时核对工具名，默认 `write`/`edit`）的 `file_path`，仅在 `tool/result` 非错误时计数 | 派生；口径标签"编辑工具" |
| 提问与超时 | 现有 `userQuestions` 投影的 `active`（`open` / `continued`），加本投影记录的 `ask_user_question` 调用元数据 | 复用现有投影，不复制其折叠规则 |
| 运行中 | `tool/call` 无对应 `tool/result` 且回合开着 | 观测 |
| 失败连击/停滞 | 同命令分组内连续失败，且两次失败之间没有成功的文件编辑 | 派生 |
| 任务锚点 | 最近一条人类 `user/message` 的文本预览；`goal` 投影的 objective 优先 | **引用**；带 seq（goal 用其投影视图） |
| 上一轮结束 | `turn/end.reason`（completed / aborted / blocked / error / max-tokens / interrupted / forked） | 观测；error 取结构化 `code` |
| 审批结果 | `approval/decided.outcome`（allowed-once / rejected / cancelled / unavailable），与 `approval/asked` 配对 | 观测；保留最近 50 条 |
| 工具说明、审批 reason、问题文本与选项、任务锚点、输出摘录 | 工具参数、审批事件、`user/message`、`goal` 投影、`tool/result` 内容 | **引用**，不是事实；展示时带证据 seq，不据此下结论 |

规则：

- 没有判读层（v0.1 不写"原因是……"，不给推荐）。
- 每个展示的条目必须带至少一个证据 seq；折叠数是派生但可追溯。
- 输出摘录最多 3 行、200 字符，来自最近一次命令结果；不存完整输出。

## 2. Host 投影 `returnBrief`

注册：`ctx.sessionProjections.register(definition)`；`stateVersion: 2`（2 起命令 key 改为哈希、引用文本在 fold 时脱敏；旧 checkpoint 会重放）；纯 fold，`apply` 对无关事件返回原引用；`wire.view` 不读 `Date.now()`、不生成相对时间字符串；视图在未变化时复用引用。

该 key 标记为 summary-excluded（`wire.summary: false` 并在类型映射上带排除标记），避免会话列表每次携带大数组；二期再加一个只有计数的 `returnBriefBadge`。

### 状态

```ts
type ReturnBriefState = {
  headSeq: number                      // 已处理的最新相关事件 seq（作为已读水位上限）
  turnOpen: boolean
  approvals: Array<{
    id: string; toolName: string; callId?: string; reason?: string
    at: number; seq: number
  }>
  approvalOutcomes: Array<{
    outcome: 'allowed-once' | 'rejected' | 'cancelled' | 'unavailable'
    toolName?: string
    at: number; seq: number
  }>                                   // 最近 50 条已决审批，用于自上次简报以来的汇总
  openCalls: Array<{
    callId: string; name: string; kind: 'shell' | 'ask' | 'edit' | 'other'
    title: string; at: number; seq: number
    key?: string; path?: string        // shell 的规范化命令键 / edit 的文件路径
  }>                                   // 当前回合未完成的调用
  askCalls: Array<{
    callId: string; at: number; seq: number; preview: string; count: number
    options?: string[]                 // 最多 3 个选项 label 的预览
    intent?: string
  }>                                   // 最近 50 次 ask_user_question，用于合并 continued 项
  lastHuman?: { preview: string; at: number; seq: number }   // 最近人类输入的预览（任务锚点回退）
  lastTurnEnd?: { kind: string; code?: string; at: number; seq: number }
  files: Array<{
    path: string; count: number; lastSeq: number; at: number
  }>
  commands: Array<{
    key: string                        // 工具 + 规范化命令的 FNV-1a 哈希（原始命令不进入视图）
    tool: string
    title: string                      // 优先用工具参数 description，否则截断命令
    runs: Array<{ seq: number; at: number; ok: boolean }> // 最近 20 次
    total: number
    failures: number
    failStreak: number
    lastFailSeq: number
    lastSeq: number
    at: number
    preview?: string                   // 最近一次结果的输出摘录
  }>
  editSeq: number                      // 最近一次成功文件编辑的 seq
}
```

### 折叠规则

- `turn/start`：`turnOpen = true`，`headSeq = max(headSeq, seq)`。
- `turn/end`：`turnOpen = false`；写 `lastTurnEnd = { kind, code, at, seq }`（`error` 取 `reason.error.code ?? 'UNKNOWN'`，其他 kind 不填 code）；清空 `approvals`、`openCalls`（正常路径不会有残留；残留只可能来自崩溃/分叉，必须丢弃而不是当待决）；保留 `files`、`commands`。
- `user/message`：仅人类 `user` 来源（注入上下文忽略，判定与 `turnOutline` 一致）；更新 `lastHuman`：拼接文本块、折叠空白，截断 80 字符，记录 `at`、`seq`。
- `tool/call`：解析 `arguments`（try/catch，失败当 `{}`）。记录 openCall：
  - shell 适配器（实现时核对工具名，如 `bash`、`pwsh`）→ `kind: 'shell'`；`title` = 参数 `description` 首行（≤60 字符），没有就用截断命令（≤80 字符，单行）。
  - `ask_user_question` → `kind: 'ask'`；从参数取第一问的纯文本预览（≤80 字符）、问题数、最多 3 个选项 label（每个 ≤40 字符）和 `intent`，同时写入 `askCalls`（保留最近 50 条）。
  - 编辑适配器（`write`/`edit`，实现时核对）→ `kind: 'edit'`；记录 `path`。
  - 其他 → `kind: 'other'`，不展示为运行中。
- `tool/result`：按 callId 移除 openCall；若找不到（例如从压缩/恢复尾部接上），忽略。然后：
  - 编辑适配器且 `!message.isError`：按 `file_path` 增加 `files` 记录，`count++`，更新 `lastSeq`、`at`，`editSeq = seq`；同时把所有命令组的 `failStreak` 归零（成功编辑即已取得进展，不再算打转）。
  - shell 适配器：按命令 key 更新 `commands`：`runs` 追加（保留最近 20 次），`total++`；成功则 `failStreak = 0`，失败则若 `editSeq > lastFailSeq` 置 1，否则 `+1`，并更新 `lastFailSeq = seq`；`lastSeq`、`at`、`preview`（除 `isError` 外不判断内容）。
  - 其他工具：不产生条目。
- `approval/asked`：追加 `approvals`。
- `approval/decided`：按 id 在 `approvals` 中找到对应项（以带上 toolName），向 `approvalOutcomes` 追加 `{ outcome, toolName, at, seq }`（保留最近 50 条），再按 id 删除。
- 其他事件：返回原引用。
- 命令 key：命令先规范化（去掉首尾空白、合并连续空白），再与工具名一起做 FNV-1a 哈希（形如 `bash:1a2b3c4d`）；原始命令不进入状态视图，`description` 变化不影响 key。
- 引用文本脱敏：命令标题、结果摘录、审批 reason、任务锚点、问题预览与选项在 fold 时做明显秘密脱敏（`token=`、`Authorization:`、`password=`、`*_TOKEN=` 等替换为 `…`）；原文仍留在会话日志，作为证据。
- 不设硬性的条目数上限（聚合后条目数由不同文件/命令数量决定，不是原始事件数）；若将来出现超大视图，分页必须保持折叠数准确。

### 视图（wire.view）

```ts
type ReturnBriefView = {
  headSeq: number
  turnOpen: boolean
  approvals: ReturnBriefState['approvals']
  approvalOutcomes: ReturnBriefState['approvalOutcomes']
  openCalls: ReturnBriefState['openCalls']
  askCalls: ReturnBriefState['askCalls']
  lastHuman: ReturnBriefState['lastHuman']
  lastTurnEnd: ReturnBriefState['lastTurnEnd']
  files: ReturnBriefState['files']
  commands: ReturnBriefState['commands']
}
```

- 全部时间戳是绝对 epoch 毫秒；相对时间由客户端计算。
- `headSeq` 是已处理的最新相关事件 seq；卡片展示后客户端把它写入 `seenSeq`。
- 视图不包含相对时间、判断性文案和模型总结。

## 3. 待决项合并

两个来源，按 `callId` 去重：

1. **审批**：来自 `ReturnBriefView.approvals`。`title` = `toolName`；若 `callId` 配对一个 openCall，把它的 `title` 作为 `context`（如命令描述）；`detail` = `reason`（引用，截断 120 字符）；`since` = `at`；`state` = `'open'`；`evidenceSeq` = `seq`。
2. **问题**：
   - 现有 `userQuestions` 投影 `active` 数组（客户端 `useProjection('userQuestions')`；Host 用 `ctx.sessionProjections.snapshot(session, ['userQuestions'])`）。每项有 `callId`、`questions`、`state: 'open' | 'continued'`。
   - `ReturnBriefView.openCalls` 中 `kind === 'ask'` 且不在上面的 active 里的（阻塞中的提问）。
   - `since` / `evidenceSeq` 从 `askCalls` 按 callId 取；没有就从略（只显示"等待中"）。
   - `title` = 第一问的纯文本预览；`options` = 第一问的选项 label（最多 3 个：active 投影取 `questions[0].options`，阻塞调用取 `askCalls.options`）；`detail` = 问题数；`intent` = `intent`（若有，`plan-review` 显示“方案审阅”）；`state` 保留 `open` / `continued`（`continued` 显示“已超时，仍可回答”）。
   - `userQuestions` 不可用时不报错，只用阻塞中的 `ask` 调用。

排序：审批与 `open` 提问按 `since` 升序（等得最久的在前）；`continued` 排后面，同样按 `since`。只展示到 `pendingLimit` 条，其余折叠为"N 项待决"（准确计数）。卡片显示 `options` 为只读文本（最多 3 个），不提供提交；点击待决项按 §8 尝试定位到现有审批/问题卡。批准与回答仍然只在现有审批/问题卡里完成。

## 4. 进展项与已读水位

客户端保存每个会话的 `seenSeq`（localStorage，key 含 sessionId）。`seenSeq` 是上次展示卡片时的 `view.headSeq`；自上次简报以来的条目（结束原因、审批结果、文件、命令）按水位过滤：有 `seenSeq` 时用 `seq/lastSeq > seenSeq`；没有 `seenSeq` 的首次自动卡片用 `lastSeenAt` 按条目的 `at` 过滤。待决项、运行中、停滞按当前状态展示，不受水位影响。任务锚点只在标题区，不计入 `progressLimit`，也不单独构成“有内容”。

进度条目由客户端从视图派生（全部带源 seq）：

1. **上一轮结束**（`turn-end`）：`lastTurnEnd.kind` 不是 `completed` / `forked` 且 `!turnOpen` 时显示，按水位过滤。`interrupted` → “上一轮被进程中断”；`error` → “上一轮失败（错误码 X）”；`aborted` → “上一轮被取消”；`blocked` → “上一轮被阻塞”；`max-tokens` → “上一轮达到输出上限”；未知 kind 原样显示。`evidenceSeq` = `lastTurnEnd.seq`。
2. **停滞**（`stalled`）：`failStreak >= 3` 的命令组；显示"疑似打转：`<title>` 连败 N 次（未改动文件）"；`evidenceSeq` = 末次失败 seq。
3. **正在执行**（`running`）：`openCalls` 中 `kind === 'shell'` 的项；显示"`<title>` 已运行 N 分钟"；`evidenceSeq` = call seq。同一命令的已完成组不重复显示。
4. **审批结果**（`approval-summary`）：对过滤后的 `approvalOutcomes` 按 `outcome` 计数；总数 > 0 时显示一行“自上次简报以来：批准 A、拒绝 B、取消 C、不可用 D”（为 0 的类别省略）；`evidenceSeq` = 最新一条的 seq。
5. **文件**（`files`）：聚合为一行。取过滤后的 `files`，按 `lastSeq` 倒序；显示"编辑 N 个文件（`A` `B` +M）"，`+M` 是未点名的文件数；`evidenceSeq` = 这些文件中最大的 `lastSeq`。
6. **命令组**（`commands`）：过滤后且不处于停滞/运行中的组；显示"运行 N 次 `<title>`，末次通过/失败/..."，有失败时带失败次数；`evidenceSeq` = `lastSeq`。

排序：上一轮结束 > 停滞 > 正在执行 > 审批结果 > 文件 > 命令；同类按 `lastSeq` 倒序。取前 `progressLimit` 条，其余折叠为"N 项进展"（准确计数 = 当前筛选后的条目数 − 展示数）。折叠行可临时展开全部（§8），不影响上限与水位。

- 已读水位更新：卡片首次真正显示（页面可见且窗口聚焦）时，`seenSeq = view.headSeq`，同时更新 `lastSeen`。关掉不重弹；有新进展或新待决项时，下次满足返回触发才显示。
- 用户在卡片显示时仍在打字导致延后展示：水位在真正渲染时更新，不是触发时。

### 命令与文件适配器

- 编辑适配器（实现时核对）：从 `arguments.file_path` 取路径；仅成功结果计数。标签"编辑工具口径"；shell 中改文件不计入。
- shell 适配器（实现时核对）：从 `arguments.command` 取命令，`arguments.description` 作标题；`isError` 判失败。
- 未知工具不猜语义；只记录 openCall 用于"运行中"判断（`other` 不展示）。
- 局限：PTC 子调用（`run_code` 内部）不可见；子智能体的会话事件不在父会话日志中。规格内明确不展示。

## 5. 返回触发与在场判定

状态都在浏览器本地，按会话存：

- `lastSeenAt`：该会话页面最后一次可见且有焦点的时间（节流 ≥30 秒；`visibilitychange`、`blur` 时刷新）。
- `lastActivityAt`：`keydown` / `pointerdown` / `wheel` 的被动监听更新时间（只取时间戳，不读内容）。
- 可视化/隐藏、窗口 focus/blur 切换。

触发规则：

1. 在返回事件上（页面从 hidden→visible、窗口 focus、或长时间无输入后出现键鼠活动），计算 `gap = now - max(lastSeenAt, lastActivityAt)`。
2. `awayMinutes > 0` 时：`gap >= awayMinutes * 60000` 才触发；`awayMinutes === 0` 时任意返回事件都触发。
3. 有内容才显示：存在待决项、运行中项、停滞，或按水位筛选后有上一轮结束/审批结果/文件/命令条目。仅任务锚点不构成内容。否则不显示，只更新 `lastSeenAt`。
4. 首次打开这个会话（没有 `lastSeenAt`）：只在有待决项时显示；不展示进展、结束原因或审批结果。完成后写入 `lastSeenAt`。
5. 睡眠/休眠：页面可见时每 30 秒记一次心跳；若实际墙钟跳变超过阈值，下一次心跳/聚焦按 `gap` 触发。
6. 多标签：`BroadcastChannel('dsh-return-brief')` + `localStorage` 锁。触发时先竞争"展示权"，只有一个标签渲染并广播 `{sessionId, shownAt, seenSeq, headSeq}`；其他标签更新 `lastSeenAt`/`seenSeq`，不重复显示。不支持 `BroadcastChannel` 时用 `storage` 事件回退；锁带 5 秒租期。
7. 不制造布局跳动：若 `document.activeElement` 是正在编辑的输入控件（通用判断，不读别的插件 DOM），延后到失焦或用户发送后再插入；用户已发送新消息则按新水位重新判断。
8. 关掉卡片：记录 `dismissedSeq = headSeq`；同一水位不再弹。若此时仍有待决项，dock 保留极小的“回来简报 · 待决 N”标记（§8），点击重开卡片；待决清零后自动消失。
9. 没有待决项、也没有任何可展示的运行中/停滞/进展条目：卡片不出现。

## 6. 设置

Config（`schemastery`，全部 `.volatile()`）：

```ts
export interface Config {
  awayMinutes: Volatile<number>
  pendingLimit: Volatile<number>
  progressLimit: Volatile<number>
}

export const Config = z.object({
  awayMinutes: z.number().step(1).min(0).default(10).volatile(),
  pendingLimit: z.number().step(1).min(0).default(3).volatile(),
  progressLimit: z.number().step(1).min(0).default(3).volatile(),
})
```

- 任意非负整数，**不设上限**；仅拒绝负数、小数、空值。默认 10 / 3 / 3 是建议值不是上限。
- `awayMinutes = 0`：每次回到会话都触发（有内容时）。
- `pendingLimit = 0`：不显示待决区；`progressLimit = 0`：不显示进展区；两者都为 0：卡片不出现。
- 保存即生效（volatile），不重启插件、不重开会话；卡片正显示时按新上限重排并更新折叠数，已读水位不丢。修改阈只影响下一次触发。
- 客户端读 `ctx.configForms.get('return-brief')` 的已接受值；读不到或 settings 插件缺席时用默认 10/3/3。
- `/brief` 在 Host 侧读 `config.*.get()`，与卡片使用同一上限。

**设置界面**：注册 `plugins.row.config`（key `<包名>#return-brief`），由 Plugins 页的配置页承载；使用页面 owner 提供的 `form.state` / `form.mutate(ops, expectedRevision)` 保存，`unset` 即恢复默认。不自建写队列、不另开 Settings 页；Host 侧若需要，注册 `configure({ auto: false })` 以免同一表单重复出现。

表单字段：

```
离开多久算离开
  [ 10 ] 分钟        默认 10，可为任意非负整数
  离开超过这段时间后回到会话，才会出现简报；0 表示每次回来都算

最多显示
  待决 [ 3 ] 项    进展 [ 3 ] 条     默认各 3，可为任意非负整数；0 表示不显示该区
  超过的折叠为“另有 N 项”

离开 10 分钟后回来，最多显示 3 项待决、3 条进展。   ← 按当前草稿实时计算

[保存]  [恢复默认]
```

- 字段错误时在字段旁显示，已生效值不变；`恢复默认` 逐个 `unset`，回到 10 / 3 / 3。
- 数值很大时不阻止保存；超过约 8 项给一句非阻塞提示"卡片会超过一屏"。卡片自身设最大高度并内部滚动，不撑爆页面。
- 卡片菜单里的"设置"调用 `pluginNavigation.openBundle(<包名>)` 打开 Plugins 的 bundle 页，不另做弹窗表单。

## 7. `/brief` 命令

- `ctx.commands.register({ name: 'brief', description: <本地化>, recordInput: false, handler })`。
- 不产生模型消息、不调用模型、不写新的会话事件类型。
- Handler：读本会话的 `ReturnBriefView`、合并 `userQuestions` 快照与 `askCalls`/`openCalls`、读当前 Config，并读 `goal` 快照取任务锚点（取不到时回退 `lastHuman`）；按卡片同序、同上限输出纯文本：任务锚点、待决（含命令上下文与选项）、上一轮结束（未正常结束时）、停滞、正在执行、审批结果、进展与折叠行。无内容时输出"没有需要你处理的事。"
- `/brief` 的过滤锚点用 `lastHuman.seq`（最近人类输入）：文件/命令/审批结果取其后条目；没有 `lastHuman` 时不过滤；待决、运行中、停滞按当前状态；结束原因不按锚点过滤（未正常结束就显示）。它不依赖客户端 `seenSeq`，也不更新 `seenSeq` / `dismissedSeq`。
- 不提供批准/回答；不包含相对时间以外的判断；`userQuestions` / `goal` 快照失败时省略对应区，不报错。
- 命令失败只返回简短错误文本，不向会话抛异常。

## 8. 卡片 UI 与无障碍

- 挂载：`conversation.input.dock`（输入框上方的整行插槽，Todo 与 Queue 已在此）。同一个条目有两种形态：完整卡片，或关闭后仍有待决项时的极小标记；无内容时返回 null。卡片在 jsdom 渲染烟测中通过；真机的高度、间距和深色主题仍待目视确认。
- 结构：任务锚点行（“目标：…” 或 “你上次说：…”，≤80 字符，引用）→ 标题行（"距离你上次查看 N 分钟 · 待决 N 项 / 无待决项"）→ 待决区（≤ `pendingLimit`，带命令上下文与只读选项）→ 进展区（≤ `progressLimit`：上一轮结束、停滞、正在执行、审批结果、文件、命令）→ 折叠行；关闭按钮与菜单（复制、设置）。无内容不渲染。
- 待决项可点击（不是批准按钮）：尝试用现有 `reveal` 能力定位到当前审批/问题卡；不可用时只做证据跳转。不显示任何提交控件。
- `options` 最多显示 3 个 label，纯文本只读；`intent` 作小标签（如“方案审阅”）。
- “另有 N 项”（待决与进展各自）可点击临时展开全部；展开只存在于当前渲染状态，不持久化、不改设置、不动水位；关闭卡片或切换会话后恢复折叠。
- 菜单“复制”：复制当前渲染的简报纯文本（含展开状态）；使用已脱敏的展示文本。
- 卡片至少展示过一次且被关闭后，若待决项 > 0，同一 dock 条目显示极小的“回来简报 · 待决 N”标记；点击重开卡片；待决清零后消失。未展示过卡片时不显示。
- 每条：`title` + 状态 + 相对时间（客户端算）+ 证据入口。证据入口悬停显示 3 行以内摘录，点击**复制 seq 引用**；通用的事件跳转能力不在 v0.1。问题的“定位”复用现有的 `userQuestionPanels.reveal`。
- 任何相对时间每分钟刷新一次，仅页面可见时；停止时清除定时器。
- `aria-live="polite"` 只挂在摘要行（“回来简报：待决 N 项 / 无待决项”），避免整张卡片被读屏整段播报；卡片其余内容可键盘聚焦阅读。不抢焦点、不改变滚动位置、`autoFocus` 禁用；不绑定 Enter/Escape（审批卡占用这些键）。尊重 reduced-motion。
- 文案、标题、错误全部走 `ctx.locale`（zh/en）；颜色仅用 `--dsw-alias-*`；不写别的插件 DOM。

## 9. 隐私、失败与性能

- 无网络、无模型、无遥测；不读写别的插件 DOM；不保存完整输出，只保留 ≤200 字符摘录。任务锚点、选项、审批 reason、工具说明等引用文本同样截断、纯文本渲染、走脱敏。
- 展示的文本做明显秘密脱敏（`token=`、`Authorization:`、`password=` 及 `*_TOKEN=`/`*_KEY=` 形态，替换为 `…`；保留原证据链接）。不保证覆盖所有格式。
- 失败静默：投影缺失 → 卡片不出现；settings 缺失 → 默认值；userQuestions 缺失 → 只显示阻塞提问；跳转失败 → 复制 seq。诊断写 Host logger，不进 UI。
- 投影 fold 为 O(1) 每事件，忽略事件返回原引用；客户端不轮询；视图仅在有相关事件时重建；无界量只有会话本身的不同文件/命令数；审批结果 50 条、任务锚点/结束原因各 1 条、`askCalls` 50 条是定长。
- 投影注销、设置订阅、DOM 监听、定时器、BroadcastChannel 全部随 Cordis effect 释放。

## 10. 测试与验收

**合成会话 fixtures（事件顺序 + 断言）**

- 审批：asked→decided（allow/reject/cancel）；asked 后无 decided 且回合关闭（崩溃恢复）→ 不显示待决。
- 提问：open → continued（超时）→ 迟到回答；阻塞提问（open tool call）；`userQuestions` 不存在。
- 任务锚点/状态：人类 `user/message` 预览（注入消息不计）；goal 存在时优先，缺失或不可用时回退 `lastHuman`；截断与空白折叠；`turn/end` 各 kind（completed/forked 不显示，其余各一行，error 带 code，turnOpen 时不显示旧结束行）；审批结果四类计数、按水位过滤、配对不到 asked 也可计数、最近 50 条上限。
- 提问选项/上下文：阻塞 `ask` 参数的选项与 intent；`userQuestions` 的 options；与配对 openCall 的命令标题；超过 3 个选项只留 3 个。
- 编辑：`write`/`edit` 各一次、失败结果不计；同一文件多次编辑聚合；shell 写文件不计数（口径标签存在）。
- 命令：同命令多次成功；失败后编辑再成功 → 无停滞；连续 3 次失败且无编辑 → 停滞；`description` 作标题；无 description 回退命令。
- 投影：空会话、跨回合、分叉（继承事件）、压缩后、`turn/end` 清理、未知事件、畸形 arguments/结果不抛错。
- 客户端：返回触发（gap 上下边界、`awayMinutes=0`、首次打开、无内容不显示）、水位不重复（首次自动卡片用 `lastSeenAt`，之后用 `seenSeq`）、多标签只出现一次、睡眠跳变、打字中延后、关闭不再弹、设置 0/超大/非法、settings 缺失回退、`userQuestions` 缺失回退。
- 卡片交互：折叠展开/收起不改设置、不动水位；复制文本与当前渲染一致；关闭后待决标记出现并在待决清零时消失；点击待决不提交批准。
- 不变量：每个展示数字对应一个证据 seq；把随机事件序列喂给 fold 不抛错且结果确定；视图引用在无变化时相同。

**验收**

1. 安装后不改设置、不需输入任何命令；离开 ≥10 分钟回来，30 秒内看到"该做什么"；无内容时不出现。
2. 待批/待答分别显示正确等待时长；同一待决项只出现一次；进程重启后失效审批不显示。
3. 待决/进展上限改为任意值后不重启即生效，卡片与 `/brief` 使用同一上限与排序（过滤锚点按 §4/§7），折叠数准确。
4. 每行证据可追溯；跳转不可用时能复制 seq。
5. 两个标签页只出一张卡；睡眠唤醒能触发；打字过程中不顶动输入框。
6. 关闭 settings / userQuestions / 投影任一组件时，其余功能正常，无错误 UI。
7. 卡片顶部显示任务锚点；上一轮异常结束有原因；自上次简报以来的审批结果有计数；待决项显示选项；折叠项可展开；关闭后有“待决 N”小标记且待决清零后消失；复制内容与卡片一致。

## 11. 待验证（实现第一步核对）

1. `conversation.input.dock` 卡片在真机上的高度、间距、深色主题与窄屏表现（已核对源码声明，并在 jsdom 烟测中渲染通过）。
2. `plugins.row.config` 的 props 形态与 `form.state` / `form.mutate` 的具体字段；表单控件复用方式。
3. 问题的“定位”`userQuestionPanels.reveal(sessionId, callId)` 在真实卡片上的可用性；通用事件跳转留给后续版本。
4. 当前安装的 shell/编辑工具名称（`bash`/`pwsh`/`write`/`edit` 之外的变体）。
5. `sessionProjections.snapshot(session, ['userQuestions'])` 在本 profile 的可用性；`returnBrief` 的 summary-excluded 标记是否可按文档生效。
6. `goal` 投影的视图字段（objective/状态）与 `sessionProjections.snapshot(session, ['goal'])` 在本 profile 的可用性；不可用时回退 `lastHuman`。
7. 人类 `user/message` 的来源判定与文本预览规范化（与 `turnOutline` 一致）；`approval/decided.outcome` 与 `TurnEndReason` 的完整枚举以实际类型为准。
