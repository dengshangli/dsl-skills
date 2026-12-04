# camel-variable

[English](./README.md) | 中文

## 简介

给开发人员用的 Agent Skill。输入提示词后，只返回符合驼峰式规则的变量名。

## 功能

- 把提示词理解为变量含义。
- 返回英文小驼峰变量名。
- 不附加解释、引号或备选名称。

## 环境要求

无。

## 安装

```bash
npx skills add dengshangli/dsl-skills --global --agent universal --skill camel-variable
```

## 用法

引用该 Skill 后直接给出提示词。

- `用户名` 返回 `userName`。
- `是否已登录` 返回 `isLoggedIn`。
