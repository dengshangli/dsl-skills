# figma-overlay-check

English | [中文](./README.zh-CN.md)

## Overview

Target a webpage module in either of two ways: provide a screenshot, or select a rendered DOM node through Cursor, Codex, browser tooling, or another AI environment. The skill matches the live target to the corresponding Figma Frame, Component, Instance, or Section and overlays only that module.

A DOM selection is used directly and does not require a screenshot. A screenshot is only a locator; it may include a little neighboring content or omit a small edge, and the skill restores the intended boundary from the complete DOM component and complete Figma node.

## Workflow

1. Resolve the current selected DOM node, selector, browser locator, or screenshot input.
2. For DOM selection, preserve that rendered element as the target. For screenshot input, locate the smallest coherent semantic DOM module containing its landmarks.
3. For screenshots only, remove neighboring content from an over-cropped locator or recover missing edges from the complete DOM module.
4. Search Figma metadata and previews for the corresponding complete module node and export that exact node.
5. Align the Figma module's top-left edge to the live module at its exact Figma logical size.
6. Inspect the overlay and perform one automatic correction pass.
7. Leave the overlay active for user review. `Delete Overlay` safely removes the marked import and comparison directory while preserving UI fixes.

Ambiguous matches are not silently guessed. If a host does not expose its current DOM selection, the AI asks for a stable selector or screenshot. If a source-selected component has multiple rendered instances, route/browser-instance evidence is used before asking the user to choose.

## Generated layout

```text
<project-root>/
├── .gitignore                              # contains .figma-overlay-check/
├── .figma-overlay-check/
│   ├── .figma-overlay-state.json           # cleanup and module-match evidence
│   ├── __figma_overlay__.ts                # single overlay source file
│   ├── user-module.png                     # original locator screenshot, when available
│   ├── normalized-target.png               # complete boundary-corrected live module
│   ├── design.png                          # exact exported Figma module node
│   └── ...                                 # page screenshots, diffs, and diagnostic crops
└── <browser page entry>                    # one marked side-effect import
```

## Requirements

- A locally runnable web project.
- [Figma MCP](https://developers.figma.com/docs/figma-mcp-server/) for metadata, node context, and export.
- Browser automation for route/state control, screenshots, and DOM measurements.
- Node.js for the bundled injection, image, and cleanup helpers.

## Usage examples

- "I attached a screenshot of a pricing module. Find it on the page and compare it with the matching Figma component."
- "Use the DOM node I selected in Cursor/Codex and overlay its matching Figma component."
- "Run a Figma overlay on the currently inspected browser element; no screenshot is needed."
- "This crop includes a little of the next section; remove that part automatically and overlay only the intended module."
- "The screenshot misses the bottom of the card group. Recover the complete module and run a Figma overlay check."

## Key guarantees

- One rendered target is compared at a time.
- Screenshot locators and DOM selections from Cursor, Codex, browser tools, and other AI hosts are supported.
- A selected DOM element is authoritative and is converted to a refresh-safe selector plus structural fingerprint.
- The complete DOM element and complete Figma node define the final boundary.
- Small over- and under-crops are corrected from real structure, never generatively invented.
- Overlay size comes from Figma logical dimensions; implementation size drift remains visible.
- Ordinary UI stays as real components, HTML, and CSS—never flattened screenshots.
- All comparison files remain isolated under `.figma-overlay-check/`.
- The removable overlay panel provides `Hide Image`, `Opacity Overlay`, `Show Image`, geometry metrics, dragging, collapse/restore, and confirmed cleanup.
- One automatic correction pass is followed by user-directed review; no pixel-difference percentage is reported.

## Install

```bash
npx skills add dengshangli/dsl-skills --global --agent universal --skill figma-overlay-check
```

See [SKILL.md](./SKILL.md) for the complete matching, boundary recovery, overlay, verification, and cleanup contract.

## License

This Skill is licensed under the repository's [MIT License](../LICENSE).
