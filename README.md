# Agent Workflow Skills

English | [中文](./README.zh-CN.md)

A collection of reusable Agent Skills for visual QA, email workflows, direct translation, and camelCase variable naming. The repository follows the `SKILL.md`-based Agent Skills structure and can be used by compatible coding agents and automation tools.

Each skill has its own documentation, requirements, examples, and safety notes.

## Skills

| Skill | Purpose | Main requirements |
|---|---|---|
| [`figma-overlay-check`](./figma-overlay-check/README.md) | Overlay a Figma design on a local webpage, find visual differences, fix the page, and remove the overlay when finished | Figma MCP, browser automation, Node.js |
| [`wukong-email-template-generator`](./wukong-email-template-generator/README.md) | Generate and minify HTML emails inside the fixed WuKong email shell | Python 3, Node.js, bundled generator |
| [`email-template-compatibility-test`](./email-template-compatibility-test/README.md) | Batch-send local HTML templates to test inboxes and record accepted sends | Codex in-app browser |
| [`jingdouyun-email-template-replacement`](./jingdouyun-email-template-replacement/README.md) | Replace only the content field of matching Jingdouyun email templates | Logged-in Chrome, `chrome:control-chrome` |
| [`crm-email-manual-send`](./crm-email-manual-send/README.md) | Match local filenames to CRM templates, send each once, and verify follow-up records | Logged-in CRM Chrome, `chrome:control-chrome` |
| [`direct-translate`](./direct-translate/README.md) | Translate the given text and return only the translation. Chinese becomes English; any other language becomes Chinese | None |
| [`camel-variable`](./camel-variable/README.md) | Turn a developer prompt into a camelCase variable name and return only the name | None |

## Install

The current `skills` CLI requires Node.js `>=22.20.0`. All commands below install only to the user-level shared root `~/.agents/skills/`; compatible AI tools can use the same canonical copy.

```bash
# Select skills interactively
npx skills add dengshangli/dsl-skills --global --agent universal

# Install one skill
npx skills add dengshangli/dsl-skills --global --agent universal --skill <skill-name>

# Install every skill to the shared root
npx skills add dengshangli/dsl-skills --global --agent universal --skill '*' --yes
```

For project-specific requirements and examples, open the skill name in the table above.

## Compatibility

The repository format is portable, but runtime compatibility depends on whether the host agent provides the browser controls, MCP servers, local commands, and authenticated sessions required by a particular skill. Review each skill's requirements before installing or running it.

## License

This repository is licensed under the [MIT License](./LICENSE).
