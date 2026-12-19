# 部署教程 · 回来简报（dsh-return-brief）

照着做就行：不用改代码，也不用配环境变量。

**需要**：DeepSeek Harness（DSH）**≥ 0.2.2-rc.5**、**Node ≥ 22**。

---

## 最短路径：三步安装（DSH 客户端）

1. 打开 DSH，点左侧 **Plugins**（插件）。
2. 点 **Add plugin**（添加插件），填入仓库地址，点 **Install**（安装）：

   ```text
   https://github.com/ysh666-x/dsh-return-brief
   ```

3. 安装结束后点 **Enable now**（立即启用）。
   如果没有这个按钮：回到 Plugins 列表，把 **dsh-return-brief / 回来简报** 的开关打开。

然后**重启 DSH**（关闭再打开），并刷新页面。完成。

---

## 确认部署成功

任选一种办法：

- **最省事**：在任意会话的输入框里输入 `/brief`，按回车。
  看到「回来简报」或「没有需要你处理的事。」都说明插件已经在工作。
- 打开 **Plugins → dsh-return-brief**，能看到插件的启用状态，以及进入「配置」的入口。
- 离开会话 10 分钟以上再回来（或把设置里的离开阈值改小）。如果期间有待决审批/问题、运行中的命令、疑似打转或新的进展，输入框上方会出现简报卡片。

> 刚装好、会话里没有待决项也没有新进展时，卡片不会出现，这是正常的。先用 `/brief` 验证最直接。

---

## 设置（可选）

打开 **Plugins → dsh-return-brief → 配置**：

| 设置 | 默认 | 说明 |
|---|---|---|
| 离开多久算离开（分钟） | 10 | 超过这么久再回来才显示卡片；0 = 每次回来都算 |
| 待决显示上限 | 3 | 最多显示几条待决；0 = 不显示待决区 |
| 进展显示上限 | 3 | 最多显示几条进展；0 = 不显示进展区 |

- 三项都可以填**任意非负整数**，没有上限。
- 两个上限都填 0 时，整张卡片关闭。
- 点保存立即生效，不用重启；点「恢复默认」回到 10 / 3 / 3。

---

## GitHub 打不开？用本地文件夹安装

1. 下载仓库 ZIP 并解压，或让别人把整个项目文件夹发给你。
2. 确认解压后的**根目录**里有 `package.json` 和 `cordis.patch.yml`（不要选到 `lib` 子目录）。
3. 打开 **Plugins → Add plugin**，填入这个文件夹的**绝对路径**，例如：

   ```text
   C:\Users\你的用户名\Downloads\dsh-return-brief-main
   ```

4. 点 **Install** → **Enable now** → 重启 DSH → 刷新页面。

命令行等价写法（非桌面 profile）：

```sh
dsh plugin --profile <profile> add /absolute/path/to/dsh-return-brief
```

> 插件只有一个运行时依赖 `@deepseek-ai/schemastery`，DSH 安装时会自动下载它，所以安装时需要能访问 npm（或用本机已有的 pnpm 缓存）。

---

## 命令行安装（可选）

如果使用 `dsh` 命令启动的非桌面 profile：

```sh
dsh plugin --profile <profile> add github:ysh666-x/dsh-return-brief
```

把 `<profile>` 换成你实际使用的 profile 名（例如 `web`），然后重启 DSH。
桌面版请直接用上面的界面安装。

---

## 升级 / 卸载

- **升级**：在 Plugins 里卸载旧版，再按上面的步骤安装一次，重启 DSH。若 Plugins 页面显示了「更新」按钮，也可以直接点。
- **暂时不用**：关闭 **dsh-return-brief** 的开关即可。
- **卸载**：Plugins → dsh-return-brief → 卸载。

---

## 常见问题

**装完没有卡片？**
先刷新页面或重启 DSH。再检查：是不是两个显示上限都设成了 0；离开时间有没有达到阈值；会话里是不是确实没有待决项、运行中命令、停滞或新进展。用 `/brief` 可以直接判断命令是否正常。

**输入 `/brief` 没反应 / 找不到命令？**
确认插件已启用，并重启 DSH 后再试。默认的 Web / 桌面 profile 都带命令服务；如果你用的是精简 profile，可能还需要启用 DSH 自带的命令组件。

**Add plugin 安装失败？**
先看对话框里的错误文字：GitHub 连不上、网络问题、DSH 版本不够等都会写在那里。GitHub 不通时改用上面的「本地文件夹安装」；提示 DSH 太旧时先升级 DSH；提示「允许安装脚本」时按对话框提示确认。

**设置页找不到？**
刷新 Plugins 页面并确认插件已启用；入口在 **Plugins → dsh-return-brief → 配置**（行的 Configure / 配置 控件）。

**它会不会调用模型或上传数据？**
不会。v0.1 不调用模型、不发网络请求、不上传会话内容；只在本机读取会话日志来算这张卡片。显示内容对常见密钥格式做了基本脱敏，原文仍保留在会话日志里。

---

## 给要分享的人（一句话）

> 装一个 DSH 插件：**回来简报**。离开后回来，输入框上方自动告诉你「要你决定什么、它做了什么、是不是卡住了」。不调用模型、不花钱。  
> 安装：DSH → Plugins → Add plugin → `https://github.com/ysh666-x/dsh-return-brief` → Enable now → 重启刷新。
