# camel-variable

English | [中文](./README.zh-CN.md)

## Overview

An Agent Skill for developers. It turns a prompt into a camelCase variable name and returns only the name.

## What it does

- Reads the prompt as the meaning of a variable.
- Returns an English lower-camelCase identifier.
- Adds no explanation, quotes, or alternatives.

## Requirements

None.

## Install

```bash
npx skills add dengshangli/dsl-skills --global --agent universal --skill camel-variable
```

## Usage

Invoke the skill, then give the prompt.

- `用户名` returns `userName`.
- `是否已登录` returns `isLoggedIn`.
