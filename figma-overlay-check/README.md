# figma-overlay-check

English | [中文](./README.zh-CN.md)

## What this skill does

`figma-overlay-check` is an AI workflow for checking how closely a locally running webpage matches its Figma design. It exports the correct Figma node, places that image directly over the corresponding rendered DOM area, exposes visual comparison controls, and performs one focused UI correction pass.

It supports both full-page and module-level comparison. A user can point to a module by selecting a DOM node in Cursor, Codex, browser tooling, or another AI environment, or by attaching a screenshot of the module. If the user provides neither, the skill compares the whole page by default.

The workflow is designed for questions such as:

- “Does this implementation match Figma?”
- “Overlay the component I selected in Codex with its Figma component.”
- “Find the module shown in this screenshot and check its visual accuracy.”
- “The screenshot contains a little of the next section—compare only the intended module.”
- “Switch the overlay to another component.”

## Why use an overlay

A normal side-by-side review makes small differences in spacing, position, typography, and dimensions difficult to see. This skill aligns the exported Figma image to the live target's top-left edge at the Figma node's exact logical size. The panel can then hide the image, show it with adjustable opacity, or use difference blending so visual drift becomes much easier to spot.

The skill does not replace the implementation with a screenshot. Text, controls, layout, and application behavior remain real HTML, CSS, and components. Figma exports and diagnostic images are temporary comparison artifacts only.

## How it works

```text
Selected DOM node ─┐
Module screenshot ─┼─> Resolve live target ─> Match exact Figma node
No target supplied ┘                         │
                                             v
                            Mock Figma content if the copy differs
                                             │
                                             v
                                  Install aligned overlay
                                             │
                                             v
                               Compare and correct the UI once
                                             │
                         ┌───────────────────┴───────────────────┐
                         v                                       v
                Switch to another target              Delete by AI instruction
```

The complete workflow is:

1. Determine whether the target comes from a selected DOM node, a screenshot, or the whole-page fallback.
2. Run the local app at the correct route, state, viewport, fonts, and deterministic data.
3. Resolve one stable DOM target and record a selector plus structural landmarks that still work after refresh.
4. Match the target to the exact Figma Frame, Component, Instance, or Section.
5. Compare the live target's copy with the Figma node's text layers; when they differ, temporarily mock the Figma content so the page renders what the design shows.
6. Export that Figma node as `design.png` and align it over the live target without scaling it to hide implementation differences.
7. Verify the overlay size and top-left alignment numerically.
8. Compare the implementation in the browser and perform one grouped automatic UI correction pass unless review-only behavior was requested.
9. Leave the overlay active so the user can review it, switch to another target, or explicitly tell the AI to delete it; the mock data is deleted with it.

## Target input modes

The skill selects one mode using the following precedence:

| Priority | Mode | What the user provides | Result |
|---|---|---|---|
| 1 | Selected DOM node | A current DOM selection, inspected element, browser locator, or stable CSS selector | The selected rendered element becomes the authoritative comparison boundary. No screenshot is required. |
| 2 | Screenshot locator | A screenshot containing the target module | The AI locates the module in the running page and resolves its complete DOM boundary. |
| 3 | Whole page | No screenshot or DOM information | The skill automatically compares the complete page canvas with a page-level Figma Frame. |

If the user explicitly says that a DOM node is selected but the current tool does not expose that selection, the AI asks for a selector or screenshot. It does not silently fall back to the whole page.

### Selected DOM node

This is the most direct module workflow. The user selects a rendered element through Cursor, Codex, browser developer tools, or another compatible AI host and asks for an overlay. The AI resolves that selection in the running page, verifies its route and structure, and derives a selector that can be found again after a full reload.

The selected rendered element defines the scope. The AI does not automatically move to a broader ancestor merely because it looks like a conventional section. If the selected node has no rendered box, such as `display: contents`, it uses the nearest rendered owner or combined rendered children and reports that normalization.

### Screenshot locator and boundary correction

The screenshot is used to find the module; it is not treated as the design source or as the final crop boundary. The final boundary comes from the complete live DOM component and the complete matching Figma node.

- If the screenshot includes a small part of a neighboring section, the AI excludes that outside content.
- If the screenshot misses a small border, row, or module edge, the AI restores the complete module boundary from the real DOM and Figma structure.
- The original screenshot is preserved unchanged for evidence when a local attachment path is available.
- The screenshot is never stretched, generatively extended, or copied into application assets.

Small corrections are automatic when semantic ownership is clear. If the screenshot crosses unrelated containers, contains several complete modules, lacks distinctive content, or matches multiple candidates equally well, the AI presents the best candidates instead of silently guessing.

### Whole-page fallback

When no module screenshot, DOM selection, locator, or selector is supplied, the initial overlay defaults to the whole page. The target is the page canvas that owns the complete route content and background—not merely an inner content column with a convenient width. The browser viewport is matched to the Figma page Frame's logical width before final verification.

During an active overlay session, the absence of a new target means “continue with the current target,” not “switch back to the whole page.” The user can still switch explicitly by saying “Switch the overlay to the whole page.”

## Matching the Figma node

The AI uses Figma MCP metadata and previews to identify the corresponding design node. Candidate nodes are ranked using visible text, layer names, component hierarchy, child order, icons and images, layout direction, background and border details, dimensions, aspect ratio, and parent Frame context.

Module modes export only the matching module node. Whole-page mode exports the complete page-level Frame. A full page is not used as a substitute for a missing module match, and an inner component is not used as a substitute for a page Frame.

The exported PNG's raw pixel dimensions may be capped by Figma, but the overlay always uses the Figma node's logical dimensions for CSS geometry.

## Mocking Figma content when the copy differs

When the page renders different copy than the design, its wrapping, truncation, and dimensions change too, so an overlay would show content differences rather than implementation accuracy. Before overlaying, the AI therefore pairs the text rendered in the live target with the text layers of the Figma node and compares them. Font, size, color, and wrap position are style differences, not copy mismatches.

Nothing is mocked when the copy matches. When it differs, the AI first makes the page render the Figma content, then installs the overlay and compares:

| Where the copy comes from | How it is mocked |
|---|---|
| Data returned by a client-side request | The specific request is intercepted, the real response passes through, and only the fields that feed the copy are replaced with the Figma values. |
| Static copy, server-rendered content, i18n strings, store state | The matching text nodes inside the target are replaced with the Figma text by selector. |

Constraints on the mock:

- All mock data lives in the single file `.figma-overlay-check/__figma_mock__.ts`, loaded by the overlay source. Application source, i18n resources, fixtures, env files, and existing mock servers are never modified.
- Mock values are taken verbatim from the Figma text layers and change content only, never styles, classes, dimensions, or DOM structure, so real implementation differences stay visible.
- While a mock is active, the panel's `Target` metric carries a `(mock)` marker.
- The correction pass never writes mock values into application code. At handoff the AI lists every mocked item with its live and Figma value, so the user can decide whether any of them is a genuine copy defect.
- A content difference that neither technique can reproduce, such as a server-rendered list with a different item count, is left as is and reported.
- When the target is switched, the mock data is replaced with the new target's, or removed when the new target's copy already matches.

## Overlay controls

The browser panel remains fixed near the bottom-right and can be dragged or collapsed. It provides:

| Control | Purpose |
|---|---|
| `Hide Image` | Show only the live implementation. |
| `Opacity Overlay` | Place the Figma image over the implementation with adjustable opacity. |
| `Show Image` | Display the image with difference blending for fine visual inspection. |
| `Opacity` | Adjust the overlay strength. |
| Geometry metrics | Show the target plus width, left, and top deltas. |

## Conversational controls

Users speak to the AI naturally; they do not run the bundled scripts themselves.

| User action | Example instruction | What the AI does |
|---|---|---|
| Start from a selected node | “Overlay the DOM node I selected.” | Resolves the selected element, finds its Figma node, and installs a module overlay. |
| Start from a screenshot | “Find this screenshot on the page and overlay the matching Figma component.” | Locates and boundary-corrects the module before matching Figma. |
| Start with no target | “Check this page against Figma.” | Uses whole-page mode automatically. |
| Switch modules | Select another node or attach another screenshot, then say “Switch the overlay to this module.” | Keeps the current overlay until the new target is ready, then replaces it and performs one full reload. |
| Switch to the page | “Switch the overlay to the whole page.” | Replaces the current module target with the page canvas and matching page-level Frame. |
| Delete | “Delete the overlay.” | Safely removes the temporary overlay import and directory, including the mock data, while preserving UI fixes. |

Switching and deletion are separate instructions. Switching never deletes the current session. Deletion occurs only after an explicit instruction such as “delete the overlay,” “remove the overlay,” “删除叠图,” or “移除叠图.”

## Switching targets without restarting

One overlay session can review multiple components. The skill reuses one control panel, one comparison directory, one current Figma image, and one marked application import.

For a target on the same browser entry, the AI replaces the target selector, Figma image, geometry, evidence, and manifest revision while reusing the existing import. If the new target belongs to a different browser entry or route entry, the AI internally runs `scripts/switch-page-entry.mjs`. The helper moves the marked import safely and preserves any pre-existing `use client` directive.

The switch is transactional:

1. The existing overlay remains visible while the new live target and Figma node are matched.
2. The next design and configuration are staged under `.figma-overlay-check/`.
3. The active image, source configuration, entry metadata, and manifest are replaced together.
4. The page receives one full reload so stale HMR state cannot keep the previous overlay alive.
5. The AI verifies that exactly one overlay and one panel exist and that the new target is aligned.

If the switch fails, the previous overlay is restored. Completed UI fixes remain in application source throughout the process.

## Deleting the overlay

After the user explicitly asks to delete the overlay, the AI internally runs:

```bash
node <skill>/scripts/delete-overlay.mjs \
  --project-root=<absolute-project-root>
```

The command validates the project root, v4 manifest, generated paths, mock data path, marked import, and any skill-added `use client` block. It removes only:

- the marked overlay import;
- a `use client` block only when the skill added and marked it;
- the exact `.figma-overlay-check/` directory, which contains the mock data file `__figma_mock__.ts`.

It preserves application UI fixes, `.gitignore`, unrelated source, and pre-existing directives. Deletion is rejected while a target switch is incomplete so the project cannot be left in a partially migrated state.

Deleting the overlay always deletes the mock data with it. The command reports the removed mock file in its result. If the manifest records a mock file outside `.figma-overlay-check/`, the command refuses to delete, and the AI must clean the mock out of application source before retrying. After deletion the AI performs one full page reload, confirms that the previously mocked locations show the real copy again, and confirms that project source no longer references `__figma_mock__` or `__figma_overlay__`.

## What changes in the project

All comparison-only files are isolated from application source:

```text
<project-root>/
├── .gitignore                              # contains .figma-overlay-check/
├── .figma-overlay-check/
│   ├── .figma-overlay-state.json           # session, target, Figma, entry, and deletion metadata
│   ├── __figma_overlay__.ts                # the single temporary overlay source
│   ├── __figma_mock__.ts                   # mocked Figma content, only when the copy differed
│   ├── design.png                          # current exact Figma node export
│   ├── user-module.png                     # original screenshot, when supplied
│   ├── normalized-target.png               # complete resolved live target
│   └── ...                                 # screenshots, difference images, and diagnostic crops
└── <browser entry>                         # one marked side-effect import
```

The skill adds `.figma-overlay-check/` to the project-root `.gitignore` idempotently. Comparison artifacts are not committed unless the user explicitly requests it. Product UI corrections are ordinary application-source edits and remain after the overlay is deleted.

## Requirements

- A locally runnable web project and the route/state to inspect.
- Access to the relevant Figma file or selection through [Figma MCP](https://developers.figma.com/docs/figma-mcp-server/).
- Browser automation capable of inspecting DOM nodes, controlling viewport and state, and taking screenshots.
- Node.js for the bundled injection, image-analysis, switching, and deletion helpers.
- The same fonts and reasonably deterministic content used by the design, when visual accuracy depends on them.

## Installation

```bash
npx skills add dengshangli/dsl-skills --global --agent universal --skill figma-overlay-check
```

Then ask the AI to use `figma-overlay-check` in a local project. The user-facing interaction remains conversational; the scripts documented above are implementation details used by the AI.

## Example sessions

### Compare a selected component

1. Select the rendered card, header, navigation, form, or section in the available DOM-aware tool.
2. Tell the AI: “Use the DOM node I selected and compare it with Figma.”
3. Review the aligned overlay after the AI completes its correction pass.
4. Select another node and say: “Switch the overlay to this module.”
5. When finished, say: “Delete the overlay.”

### Compare from a screenshot

1. Attach a screenshot, even if it includes or misses a small edge.
2. Tell the AI which local route and Figma file should be used if they are not already clear.
3. Ask: “Find this module and run a Figma overlay check.”
4. The AI identifies the complete module, reports any boundary correction, and installs the overlay.

### Compare the whole page

Ask: “Check this implementation against Figma.” If no screenshot or DOM target is supplied, the skill automatically compares the complete page and page-level Figma Frame.

## Safety and guarantees

- Exactly one module or one complete page is active at a time.
- The selected DOM element is authoritative in DOM-selection mode.
- Screenshot edges are never treated as authoritative module boundaries.
- Small over-crops and under-crops are corrected from real DOM/Figma structure, not generated pixels.
- The Figma node's logical size is preserved; implementation drift is not hidden by fit-to-target scaling.
- Overlay geometry is verified numerically before visual comparison.
- Ambiguous DOM or Figma matches are reported instead of silently guessed.
- Ordinary UI is never flattened into screenshots, canvas, video, or image-only replacements.
- When the copy differs from Figma, it is mocked before overlaying; the mock changes content only, lives only inside `.figma-overlay-check/`, and never enters application code.
- Target switches preserve the previous overlay until the replacement is ready.
- Deletion requires an explicit conversational instruction and preserves application fixes; the mock data is deleted together with the overlay.

## Troubleshooting

| Symptom | Likely cause | Expected response |
|---|---|---|
| The AI cannot access the node selected in the editor | The host does not expose selection state | Provide a stable selector or module screenshot. |
| The screenshot includes the next section | The screenshot is slightly over-cropped | The AI excludes pixels outside the resolved DOM module. |
| The screenshot misses a border or final row | The screenshot is slightly under-cropped | The AI captures the full DOM/Figma module boundary. |
| Two repeated cards look identical | The target is ambiguous | Use route, visible text, parent structure, or ask the user which instance is intended. |
| The overlay aligns only after scaling | The viewport/state is wrong or the implementation has real size drift | Reproduce the intended context; do not scale the overlay to hide the difference. |
| The previous target remains after switching | HMR retained old overlay state | Perform the required full page reload and verify only one overlay root exists. |
| Deletion says a switch is in progress | The switch transaction was interrupted | Finish or roll back the switch, restore `switchState: ready`, then retry deletion. |
| Overlay text differs in wording, not only in position | The live copy differs from the Figma copy | The AI mocks the Figma content first, then compares. |
| Mocked copy reverts after an interaction | A framework re-render restored the text node | The mock module observes the target and reapplies the replacement. |
| Mocked copy is still visible after deleting the overlay | HMR kept interception or replacement state in memory | Perform a full page reload and confirm the real copy is back. |

See [SKILL.md](./SKILL.md) for the complete agent execution contract and safety invariants.

## License

This Skill is licensed under the repository's [MIT License](../LICENSE).
