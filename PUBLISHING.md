# 发布到 GitHub / Publishing checklist

目标仓库 / Target repository:

```text
https://github.com/ysh666-x/dsh-return-brief
```

## 仓库设置（决定搜索能否找到它）

**About / Description**（English 在前，中文在后，便于两个语言都命中）：

```text
DeepSeek Harness (DSH) plugin: a deterministic return brief when you come back to a long-running agent session — pending approvals and questions, progress, and suspected loops; no LLM calls. · 回来简报：DeepSeek Harness 离开后回来时的确定性摘要插件，待决审批/问题、进展与打转检测，不调用模型。
```

**Topics**（GitHub 仓库页 → About 齿轮）：

```text
deepseek-harness
dsh
dsh-plugin
deepseek
agent
ai-agent
coding-agent
return-brief
session-brief
approval
notifications
long-running-tasks
plugin
productivity
nodejs
```

**Website**：留空即可。

README 已经包含中英文简介、安装命令、功能列表、设置说明、数据口径和一组搜索关键词；`package.json` 的 `keywords` 也同步了
`dsh-plugin`、`return-brief`、`approval`、`回来简报`、`决策队列` 等词。

## 首次发布

本目录已初始化为 Git 仓库，远程 `origin` 指向：

```text
git@github.com:ysh666-x/dsh-return-brief.git
```

当前环境只有 GitHub **SSH 推送**权限（`ysh666-x` 已验证），没有创建仓库的 API 凭据。因此首次发布只需要：

1. 在 GitHub 上新建一个**空**的公开仓库 `dsh-return-brief`（不要勾选 README / .gitignore / license，否则会产生一次无关的初始提交）；
2. 把上面的 About 和 Topics 填好；
3. 在本目录执行：

   ```sh
   git push -u origin main
   ```

如果机器上有 `gh` 且已登录：

```sh
gh repo create ysh666-x/dsh-return-brief --public --source . --remote origin --push
```

然后在仓库页补填 About 与 Topics。

## 发布后的自检

- 仓库主页的 About 是否包含 “DeepSeek Harness (DSH) plugin / 回来简报 / return brief”；
- Topics 是否包含 `dsh-plugin`、`return-brief`、`approval`、`deepseek-harness`；
- README 首屏是否出现插件名、安装命令和 `/brief`；
- GitHub 搜索 `dsh-plugin return brief`、`DeepSeek Harness 插件 回来简报`、`dsh 审批提醒` 时能找到本仓库；
- Release 页可把本目录的 `package.json` 版本（`0.1.0`）作为首个 tag：`v0.1.0`。
