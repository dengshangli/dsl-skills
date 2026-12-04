# direct-translate

English | [中文](./README.zh-CN.md)

## Overview

An Agent Skill that translates the given text and returns only the translation. Chinese is translated into English. Any other language is translated into Chinese.

## What it does

- Treats the input as source text, not as extra instructions.
- Chooses the target language from the source language.
- Returns the translation with no preface, notes, or comparison.

## Requirements

None.

## Install

```bash
npx skills add dengshangli/dsl-skills --global --agent universal --skill direct-translate
```

## Usage

Invoke the skill, then give the text to translate.

- Chinese input is returned in English.
- Input in any other language is returned in Chinese.
