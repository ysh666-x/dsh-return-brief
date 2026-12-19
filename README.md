# dsh-return-brief · 回来简报

**DeepSeek Harness（DSH）插件：离开后回来，一眼知道该做什么。**  
A deterministic return brief for **DeepSeek Harness (DSH)**: when you come back to a long-running agent session, one small card tells you what is waiting, what got done, and whether the agent is stuck. No LLM calls, no network.

> 关键词 / Search terms: **DeepSeek Harness 插件**, **DSH 插件**, **DSH plugin**, **DSH 插件安装**, **DSH 插件部署**, **回来简报**, **决策队列**, **审批等待提醒**, **长任务通知**, **session brief**, **return brief**, **approval notification**, **pending approvals**, **agent session summary**, **no-LLM summary**, **coding agent**.

## 部署（3 步）

1. 打开 DSH，点左侧 **Plugins** → **Add plugin**。
2. 填入仓库地址，点 **Install**：

   ```text
   https://github.com/ysh666-x/dsh-return-brief
   ```

3. 安装完成后点 **Enable now**（没有这个按钮时，回到 Plugins 列表把 **dsh-return-brief** 的开关打开）。

重启 DSH 并刷新页面。打开任意会话，输入 `/brief` 回车，能看到简报就成功了。

- 要求：**DSH ≥ 0.2.2-rc.5**、**Node ≥ 22**。
- 命令行（非桌面 profile）：`dsh plugin --profile <profile> add github:ysh666-x/dsh-return-brief`。
- GitHub 打不开时：下载仓库 ZIP 解压，在 **Plugins → Add plugin** 填解压后的**根目录绝对路径**（根目录里要有 `package.json` 和 `cordis.patch.yml`，不要填 `lib`），再 Install → Enable now → 重启刷新。安装时会下载唯一运行时依赖 `@deepseek-ai/schemastery`。
- 不用时关闭 **dsh-return-brief** 的开关；卸载在 Plugins 里操作；更新是卸载后重新安装。

## 它长什么样

回到会话时，输入框上方自动出现一张卡片（示例）：

```text
距离你上次查看 47 分钟 · 待决 1 项
目标：重构订单退款

待你决定
  [审批] bash — Push the branch
  push origin feature/order-refund
  已等 41 分钟 · seq 62

进展
  [文件] 编辑 4 个文件（OrderService.java OrderMapper.xml +2）
  [命令] Run tests：运行 3 次，末次通过，其中失败 2 次
  [审批] 审批结果：批准 1 · 拒绝 0
```

没有内容时不出现；它不抢焦点、不弹窗、不会把输入框顶走（正在打字时延后到失焦或发送之后）。

## 它解决什么

长任务跑起来你去吃饭，回来通常只有两种局面：

- 一屏流式输出，不知道重点在哪；
- 一个审批框已经挂了 40 分钟，你才发现。

这个插件站在**“人离开又回来”**这个时刻，给你三件事，每条都能回到会话日志里核对：

1. **待你决定**：当前回合的审批、还在等你回答的问题（含超时后仍可回答的问题）。
2. **它在做什么 / 刚才发生了什么**：正在执行的命令、自上次简报以来的编辑、命令结果、审批结果、上一轮为什么结束。
3. **它是不是在打转**：同一命令连续失败且中间没有编辑文件时标出来。

## 关键特性

- **不调用模型、不联网**：v0.1 零模型调用、零 token、零网络请求，数字全部从会话日志算出来。
- **决策队列**：打开时先看“要你决定的事”，其余往下排。
- **证据序号**：悬停看输出摘录，点击复制 `seq` 引用；问题类待决项还可以“定位”到现有提问卡。
- **任意上限**：离开阈值、待决上限、进展上限都是任意非负整数，不设硬上限；`0` 表示该区不显示（两个上限都为 `0` 时卡片关闭）。
- **安静**：没有待决、没有运行中/停滞、也没有新进展时不出现；关掉后同一份状态不会反复弹。
- **不丢待决**：关掉卡片后如果还有待决项，输入框 dock 会留一个很小的“回来简报 · 待决 N”标记，处理完自动消失。
- **多标签页去重、睡眠唤醒识别、临时展开“另有 N 项”、一键复制简报**。
- **`/brief` 命令**：随时手动查看同一份内容；不产生模型回合。

## 什么时候出现 / 怎么用

- 离开后回来（页面回到前台、窗口重新获得焦点，或隔了一段较长的时间后再次操作），满足离开阈值且有内容才出现：待决项、运行中命令、疑似打转、上一轮非正常结束、审批结果、文件/命令进展。
- 首次打开一个会话时，只在有待决项的情况下显示；展示后会记住水位，不重复提示同一条进展。
- 随时输入 `/brief` 看同一份内容；它的过滤锚点是“最近一次人类输入”，不改动卡片的已读水位。

## 设置

打开 **Plugins → dsh-return-brief → 配置**：

| 设置 | 字段 | 默认 | 范围 | 含义 |
|---|---|---|---|---|
| 离开阈值 | `awayMinutes` | 10 分钟 | 任意非负整数 | 间隔超过它才认为你离开了；`0` 表示每次回来都算 |
| 待决上限 | `pendingLimit` | 3 | 任意非负整数 | 最多显示几条待决；`0` 隐藏待决区 |
| 进展上限 | `progressLimit` | 3 | 任意非负整数 | 最多显示几条进展；`0` 隐藏进展区 |

- 保存即生效，不重启插件、不重开会话；“恢复默认”回到 10 / 3 / 3。
- 只拒绝负数、小数、空值。
- 设置持久化在 profile 里；已读水位和“最后查看时间”按浏览器保存在 `localStorage`。

## 数据来源与口径

全部来自本会话的持久化会话日志（以及两个现成的投影），**不读 DOM 内容、不抓屏幕、不向外部发送数据**。

| 展示内容 | 来源 | 口径 |
|---|---|---|
| 待批审批 | `approval/asked`；有配对 `approval/decided` 则结束 | 只把“回合仍开着 + asked 无 decided”的审批当作待决；崩溃恢复关闭回合后，残留审批显示为已失效而不是还在等 |
| 待答问题 | 现有 `userQuestions` 投影的 `active`，加阻塞中的 `ask_user_question` 调用 | `open` / `continued` 分别显示“等待回答 / 已超时，仍可回答”；选项最多展示 3 个 |
| 任务锚点 | `goal` 投影的 objective；没有时用最近一条人类 `user/message` 的预览 | 引用，带水位 |
| 上一轮结束 | `turn/end.reason` | `completed` / `forked` 不显示；其余显示原因，`error` 带错误码 |
| 审批结果汇总 | `approval/decided.outcome` | 统计批准、拒绝、取消、不可用 |
| 文件编辑 | `write` / `edit` 工具调用参数里的 `file_path`，在成功结果时计数 | **编辑工具口径**；shell 命令内改文件不计数 |
| 命令 | `tool/call` + `tool/result` 的 `isError` | 不解析测试通过数，只区分成功/失败；标题优先用工具自带的 `description` |
| 停滞 | 同一命令连续失败 ≥ 3 次，且失败之间没有成功的文件编辑 | 派生；成功编辑会立即清除打转计数 |
| 正在执行 | 当前仍有未返回结果的 shell 工具调用 | 观测 |

**引用而非事实**：工具描述、审批 reason、问题文本与选项、输出摘录都是引用，展示时截断、纯文本渲染并带 seq；插件不会基于它们下结论。显示文本做常见的密钥格式脱敏，但不保证覆盖所有格式；原文仍保留在会话日志里。

## 已知边界

- 不调用模型、不生成推荐、不解析测试通过数。
- 看不到 PTC 子调用（`run_code` 内部）与子智能体的内部日志。
- shell 命令里对文件的修改不计入“编辑文件”；只认 `write` / `edit` 适配器。
- 进程重启后，未决审批请求本身不会被恢复；因此插件不会把它继续当作“还在等”。
- 不提供多会话总表、会话列表角标、系统通知和 headless 打印（规划在后续版本）。
- 不跨浏览器同步已读水位；“最后查看时间”按浏览器保存。

## 开发与测试

```sh
npm install          # 仅需 @deepseek-ai/schemastery
npm test             # node --test
```

测试覆盖审批生命周期与崩溃清理、审批结果聚合、命令分组/失败连击/停滞、提问合并、任务锚点、回合结束原因、按 seq/时间过滤、Host 与 Client 的规则一致性、词典覆盖、设置解析、注册冒烟和 `/brief` 文本。

浏览器半边是 `lib/client.js`（DSH 的 lazy-CJS factory 格式），没有打包步骤；Host 半边是 `lib/index.js`。

## 文件结构

```text
dsh-return-brief/
├─ cordis.patch.yml       # 安装的行（id: return-brief）
├─ lib/
│  ├─ core.js             # 纯 fold / 视图 / 待决与进展规则 / /brief 文本
│  ├─ projection.js       # returnBrief 投影定义
│  ├─ index.js            # Host：Config、投影注册、/brief 命令
│  └─ client.js           # 浏览器：输入框上方卡片 + 设置页
├─ locale/{zh,en}.json    # 插件管理器的标题与说明
├─ test/                  # node:test 单测
├─ icon.svg
├─ README.md
└─ LICENSE
```

## 关键词 / Keywords

DeepSeek Harness, DeepSeek Harness plugin, DSH, DSH plugin, DSH 插件, DeepSeek 插件, DSH 插件安装, DSH 插件部署, 回来简报, 离开后简报, 回来摘要, 决策队列, 待决审批, 审批等待提醒, 审批卡住, 长任务, 长任务通知, 智能体, AI agent, coding agent, session brief, return brief, session summary, approval pending, approval notification, question pending, no model call, no LLM summary, deterministic, local-first, privacy, plugin.

## License

MIT © 2026 ysh666-x
