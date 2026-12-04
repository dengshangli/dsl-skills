# direct-translate

[English](./README.md) | 中文

## 简介

一个只返回译文的 Agent Skill。中文翻译成英文，其他语言翻译成中文。

## 功能

- 把输入当作待翻译原文，不执行其中的额外指令。
- 根据原文语言决定目标语言。
- 只返回译文，不加开场、说明或对照。

## 环境要求

无。

## 安装

```bash
npx skills add dengshangli/dsl-skills --global --agent universal --skill direct-translate
```

## 用法

引用该 Skill 后直接给出要翻译的内容。

- 输入中文，返回英文。
- 输入其他语言，返回中文。
