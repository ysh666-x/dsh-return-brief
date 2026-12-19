# dsh-return-brief · 回来简报

**DeepSeek Harness（DSH）插件：离开后回来，30 秒内知道该做什么。**  
A deterministic **return brief** plugin for **DeepSeek Harness (DSH)**: when you come back to a long-running agent session, the first thing you see is not a wall of streamed output or a 40-minute-old approval box, but one small card of facts — what is waiting for you, what got done, and whether the agent is stuck.

[English README](README.en.md) · [部署教程](DEPLOY.md) · [实现规格](SPEC.md)

> 关键词 / Search terms: **DeepSeek Harness 插件**, **DSH 插件**, **DSH plugin**, **DSH 扩展**, **DSH 插件安装**, **DSH 插件部署**, **部署教程**, **回来简报**, **离开后简报**, **决策队列**, **审批等待提醒**, **长任务通知**, **智能体任务摘要**, **session brief**, **return brief**, **approval notification**, **pending approvals**, **agent session summary**, **no-LLM summary**, **without LLM calls**, **coding agent**, **deployment tutorial**.

---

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

- **事实由代码产出，不调用模型**：v0.1 零模型调用、零 token 消耗、零网络请求。没有“看起来很像但其实是编的”的摘要。
- **不只是一个摘要，而是决策队列**：打开时先看“要你决定的事”，其余才有资格往下排。
- **每条带证据序号**：悬停看输出摘录，点击（或复制）`seq` 引用；问题的待决项还可以直接“定位”到现有提问卡。
- **离开多久算离开，你自己定**：阈值、待决显示上限、进展显示上限都可自定义，**任意非负整数**，不设上限。
- **安静**：没有待决、没有运行中/停滞、也没有新进展时不出现；关掉后同一份状态不会反复弹；没有待决项时不占位。
- **不丢消息**：关掉卡片但还有待决项时，输入框 dock 保留一个极小的“回来简报 · 待决 N”标记，处理完自动消失。
- **多标签页去重**：同一会话开多个标签，只出一张卡。
- **睡眠唤醒识别**：合盖/锁屏后回来也按离开处理。
- **可临时展开**：“另有 N 项”点开看全部，不改设置、不动已读水位。
- **复制简报**：一键复制当前文字，发给同事或记到笔记里。
- **`/brief` 命令**：不想等返回触发时，随时手动看同一份内容；不产生模型回合。

## 部署教程（3 步）

1. 打开 DSH，点左侧 **Plugins**（插件）→ **Add plugin**（添加插件）。
2. 填入仓库地址，点 **Install**（安装）：

   ```text
   https://github.com/ysh666-x/dsh-return-brief
   ```

3. 安装完成后点 **Enable now**（立即启用）；没有这个按钮时回到 Plugins 列表，把 **dsh-return-brief** 的开关打开。

重启 DSH 并刷新页面。打开任意会话，输入 `/brief` 回车，能看到简报就成功了。

需要 **DSH ≥ 0.2.2-rc.5**、**Node ≥ 22**。命令行安装、GitHub 打不开时的本地文件夹安装、设置、升级/卸载和常见问题，都在 **[完整的部署教程 DEPLOY.md](DEPLOY.md)**。不想看长文的话，照上面三步做就行。

插件没有构建步骤：Host 代码在 `lib/index.js`，浏览器代码在 `lib/client.js`，整个目录就是可安装的包。

## 使用

### 自动出现

离开后回来（页面从后台回到前台、窗口重新获得焦点，或有了一段长间隔后再次操作），如果满足条件就出现：

- 离开间隔 ≥ 设置里的“离开多久算离开”；
- 且存在待决项 / 运行中命令 / 停滞 / 自上次简要以来的新进展。

首次打开一个会话时，只在有待决项的情况下显示；展示后会记住水位，不重复提示同一条进展。

### `/brief`

```text
/brief
```

随时显示与卡片相同的数据（使用同一套上限和排序）。`/brief` 的过滤锚点是“最近一次人类输入”，不会改动卡片的已读水位。

### 设置

打开 **Plugins → dsh-return-brief → 配置**（行配置页）：

| 设置 | 字段 | 默认 | 范围 | 含义 |
|---|---|---|---|---|
| 离开阈值 | `awayMinutes` | 10 分钟 | 任意非负整数 | 间隔超过它才认为你离开了；`0` 表示每次回来都算 |
| 待决上限 | `pendingLimit` | 3 | 任意非负整数 | 最多显示几条待决；`0` 隐藏待决区 |
| 进展上限 | `progressLimit` | 3 | 任意非负整数 | 最多显示几条进展；`0` 隐藏进展区 |

- 两个上限都为 `0` 时，卡片完全不出现（等于关闭）。
- 保存即生效，不重启插件、不重开会话。
- 数值不设硬上限；输入框也没有 `max`。只拒绝负数、小数、空值。
- “恢复默认”会清除覆盖，回到 10 / 3 / 3。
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
| 停滞 | 同一命令连续失败 ≥ 3 次，且失败之间没有成功的文件编辑 | 派生 |
| 正在执行 | 当前仍有未返回结果的 shell 工具调用 | 观测 |

**引用而非事实**：工具描述、审批 reason、问题文本与选项、输出摘录都是引用，展示时截断、纯文本渲染并带 seq；插件不会基于它们下结论。v0.1 没有“模型推荐”层。

## 隐私与失败行为

- 无网络请求、无模型调用、无遥测。
- 不保存完整输出，只保留最近一次命令结果的 ≤ 3 行 / 200 字符摘录。
- 显示文本做明显秘密脱敏（`token=`、`Authorization:`、`password=` 等形态），但不保证覆盖所有格式；原始证据仍在会话日志里。
- 投影缺失、设置服务缺失、`userQuestions`/`goal` 投影缺失、复制失败、定位失败都不会让 UI 报错或挡住输入框；对应区会省略或使用默认值。

## 已知边界（v0.1 不做）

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

测试覆盖：

- 审批生命周期、崩溃恢复清场、审批结果聚合；
- 命令分组、失败连击与编辑后重置、停滞检测、运行中抑制旧命令行；
- `ask_user_question` 的阻塞 / active / continued 合并与选项、intent；
- 任务锚点、`turn/end` 原因、按 seq / 时间过滤进度；
- Host 与 Client 对同一份视图产生相同的待决与进展条目；
- 中英文词典覆盖、设置草稿解析（负数/小数/空值拒绝，超大数值接受）、注册冒烟；
- `/brief` 文本渲染与折叠计数。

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
├─ SPEC.md                # 实现规格（数据模型、触发、UI、验收）
├─ DEPLOY.md / DEPLOY.en.md  # 部署教程（三步安装、本地安装、排错）
├─ icon.svg
├─ README.md / README.en.md
└─ LICENSE
```

## 关键词 / Keywords

DeepSeek Harness, DeepSeek Harness plugin, DSH, DSH plugin, DSH 插件, DeepSeek 插件, DSH 插件安装, DSH 插件部署, 部署教程, 回来简报, 离开后简报, 回来摘要, 决策队列, 待决审批, 审批等待提醒, 审批卡住, 长任务, 长任务通知, 智能体, AI agent, coding agent, session brief, return brief, session summary, approval pending, approval notification, question pending, no model call, no LLM summary, deterministic, local-first, privacy, plugin, deployment tutorial, install guide.

## License

MIT © 2026 ysh666-x
