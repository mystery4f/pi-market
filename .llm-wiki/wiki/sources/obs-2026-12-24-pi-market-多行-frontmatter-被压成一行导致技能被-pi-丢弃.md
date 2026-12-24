---
type: source
title: "Observation: pi-market 多行 frontmatter 被压成一行导致技能被 pi 丢弃"
tags:
  - pi-market
  - frontmatter
  - yaml
  - skills
status: observation
created: 2026-12-24
updated: 2026-12-24
slug: obs-2026-12-24-pi-market-多行-frontmatter-被压成一行导致技能被-pi-丢弃
relevance: high
observed_at: 2026-12-24T07:37:09.057Z
source_context: pi-market 安装 AiHead-Orchestrator skills 排查
---

# ⭐ Observation: pi-market 多行 frontmatter 被压成一行导致技能被 pi 丢弃

pi-market 安装 AiHead-Orchestrator 的第二个 bug：converter/frontmatter.ts 的 splitFrontmatter 用 value.join("\n").trim() 把多行 YAML 块值（如 metadata:\n  opencode/autoinvoke: false）的换行与缩进吃掉，joinFrontmatter 又无条件拼成 `${key}: ${value}`，结果 frontmatter 变成非法 YAML，pi 的 loadSkillsFromDir 报 "Nested mappings are not allowed in compact mappings" 并丢弃全部技能。修复：trimEnd 保留续行/缩进，joinFrontmatter 遇到 value 以 \n 开头输出 `key:` 后直接换行。验证：loadSkillsFromDir 实测 5 个技能全加载、0 诊断。

*Relevance: high*
*Context: pi-market 安装 AiHead-Orchestrator skills 排查*
*Tags: pi-market frontmatter yaml skills*

---
*Observed: 2026-12-24T07:37:09.057Z*
