---
name: camel-variable
description: Turns a developer prompt into a camelCase variable name and returns only the name. Use when the user explicitly invokes camel-variable or asks this skill to name a variable from a prompt.
disable-model-invocation: true
license: MIT
---

# 驼峰变量命名

输入提示词直接给出变量命名，变量命名需要满足驼峰式规则。

## 规则

- 小驼峰：第一个单词全小写，后面每个单词首字母大写，例如 `userName`。
- 只用英文字母和数字，并且不能以数字开头。
- 不含空格、下划线、连字符或中文。
- 中文或其他语言的提示词先理解含义，再给出英文变量名。
- 名称短且能表达含义。布尔值用 `is`、`has`、`can` 开头，集合用复数。
- 放在开头的缩写整体小写，如 `apiKey`。放在中间的缩写只大写首字母，如 `userId`。

## 输出

只输出变量名。不加解释、标点、引号或代码块。提示词包含多个变量时，每行一个名字。

## 示例

提示词：用户名
输出：
```
userName
```

提示词：是否已登录
输出：
```
isLoggedIn
```

提示词：订单列表
输出：
```
orderList
```
