---
type: source
title: "Observation: pi-market 安装 AiHead-Orchestrator 失败根因（插件名大写误杀）"
tags:
  - pi-market
  - aihead
  - skills
  - segmentProblem
  - bug
status: observation
created: 2026-12-24
updated: 2026-12-24
slug: obs-2026-12-24-pi-market-安装-aihead-orchestrator-失败根因-插件名大写误杀
relevance: high
observed_at: 2026-12-24T07:09:04.278Z
source_context: 排查 pi-market 无法安装 AiHead-Orchestrator skills
---

# ⭐ Observation: pi-market 安装 AiHead-Orchestrator 失败根因（插件名大写误杀）

pi-market 通过 `/market` 安装 https://github.com/pank85/AiHead-Orchestrator 失败并报 `produced no skills or commands; nothing was installed` 的根因：仓库无 `package.json`，bare-skills adapter（`~/.pi/agent/git/github.com/mystery4f/pi-market/src/market/adapters/bare-skills.ts:23`）用 `basename(root)` 当 plugin.name，而 `source.ts:110` 的 `sanitiseCacheName` 不转小写，使缓存目录 `~/.pi/cache/AiHead-Orchestrator` 的名字带大写 A/O。`converter/convert.ts:116` 和 `:176` 检查 `segmentProblem(skill.name) ?? segmentProblem(plugin.name)`，`naming.ts` 的 `SEGMENT = /^[a-z0-9][a-z0-9-]*$/` 拒绝大写，导致 plugin.name 不合格时 5 个本身全小写合法的 skill（aihead/council/ergo/herdr-master/orchestration）被全部跳过。实际上最终生成名 `namespaced(prefix, skill.name)` 并不含 plugin.name，且 `naming.ts` 注释写明 foreign plugin names 应 fold 而非 reject。实测 `readSource` 确认 detect 为 bare-skills（5 skills），plugin.name='AiHead-Orchestrator'，segmentProblem 报错。失败后 `convert()` 留下空的 `generated/skills`，目录 `~/.pi/market/pank85-aihead-orchestrator/` 存在但 `market.json` 无记录。

*Relevance: high*
*Context: 排查 pi-market 无法安装 AiHead-Orchestrator skills*
*Tags: pi-market aihead skills segmentProblem bug*

---
*Observed: 2026-12-24T07:09:04.278Z*
