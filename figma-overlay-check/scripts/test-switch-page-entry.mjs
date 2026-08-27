#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const injectScript = path.join(scriptDirectory, 'inject-page-entry.mjs');
const switchScript = path.join(scriptDirectory, 'switch-page-entry.mjs');
const deleteScript = path.join(scriptDirectory, 'delete-overlay.mjs');

switchesAcrossEntriesAndSupportsConversationDrivenDeletion();
switchesWithinOneEntryWithoutDuplicatingTheImport();
console.log('Overlay target entry switching test passed');

function switchesAcrossEntriesAndSupportsConversationDrivenDeletion() {
  const projectRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'figma-overlay-switch-test-')));
  try {
    const oldEntry = path.join(projectRoot, 'src/app/old/page.tsx');
    const newEntry = path.join(projectRoot, 'src/app/new/page.tsx');
    const overlayDirectory = path.join(projectRoot, '.figma-overlay-check');
    const overlaySourcePath = path.join(overlayDirectory, '__figma_overlay__.ts');
    const designPath = path.join(overlayDirectory, 'design.png');
    const manifestPath = path.join(overlayDirectory, '.figma-overlay-state.json');
    const oldImportedPath = '../../../.figma-overlay-check/__figma_overlay__';
    const newImportedPath = '../../../.figma-overlay-check/__figma_overlay__';
    const oldOriginal = 'export default function OldPage() { return <main>Old</main>; }\n';
    const newOriginal = '"use client";\n\nexport default function NewPage() { return <main>New</main>; }\n';

    fs.mkdirSync(path.dirname(oldEntry), { recursive: true });
    fs.mkdirSync(path.dirname(newEntry), { recursive: true });
    fs.mkdirSync(overlayDirectory, { recursive: true });
    fs.writeFileSync(path.join(projectRoot, 'package.json'), JSON.stringify({ dependencies: { next: '15.0.0' } }));
    fs.writeFileSync(oldEntry, oldOriginal);
    fs.writeFileSync(newEntry, newOriginal);
    fs.writeFileSync(overlaySourcePath, 'export {};\n');
    fs.writeFileSync(designPath, 'first-design');

    const initialInjection = run(injectScript, [
      `--project-root=${projectRoot}`,
      `--entry=${oldEntry}`,
      `--imported-path=${oldImportedPath}`,
    ]);
    assert.equal(initialInjection.status, 0, initialInjection.stderr);
    const initialResult = JSON.parse(initialInjection.stdout);
    assert.ok(initialResult.useClientDirective, 'old App Router entry should receive a marked use-client directive');

    fs.writeFileSync(manifestPath, JSON.stringify({
      version: 4,
      sessionRevision: 1,
      switchState: 'switching',
      projectRoot,
      overlayDirectory,
      pageUrl: 'http://localhost:3000/old',
      figmaFrameWidth: 640,
      figmaFrameHeight: 420,
      staticImagePath: designPath,
      downloadedImagePath: designPath,
      temporarySourcePath: overlaySourcePath,
      entryImport: initialResult.entryImport,
      useClientDirective: initialResult.useClientDirective,
      cleanupMode: 'ai-command',
      artifactPaths: [],
    }, null, 2));

    const rejectedDeletion = run(deleteScript, [`--project-root=${projectRoot}`]);
    assert.notEqual(rejectedDeletion.status, 0);
    assert.match(rejectedDeletion.stderr, /switch in progress/i);
    assert.equal(fs.existsSync(overlayDirectory), true);

    const switched = run(switchScript, [
      `--project-root=${projectRoot}`,
      `--manifest=${manifestPath}`,
      `--entry=${newEntry}`,
      `--imported-path=${newImportedPath}`,
    ]);
    assert.equal(switched.status, 0, switched.stderr);
    const switchResult = JSON.parse(switched.stdout);
    assert.equal(switchResult.previousEntryRemoved, true);
    assert.equal(switchResult.entryImport.path, newEntry);
    assert.equal(switchResult.useClientDirective, null, 'pre-existing use client must remain unmarked');

    assert.equal(fs.readFileSync(oldEntry, 'utf8'), oldOriginal, 'old entry must be restored exactly');
    const newInjected = fs.readFileSync(newEntry, 'utf8');
    assert.equal(count(newInjected, /FIGMA_OVERLAY_START/g), 1);
    assert.equal(count(newInjected, /FIGMA_OVERLAY_END/g), 1);
    assert.equal(count(newInjected, /FIGMA_OVERLAY_USE_CLIENT_(?:START|END)/g), 0);
    assert.equal(count(newInjected, /["']use client["']/g), 1);

    const switchedManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.deepEqual(switchedManifest.entryImport, switchResult.entryImport);
    assert.equal(switchedManifest.useClientDirective, null);
    assert.equal(switchedManifest.sessionRevision, 1, 'entry migration must not claim the target revision is complete');

    switchedManifest.switchState = 'ready';
    fs.writeFileSync(manifestPath, `${JSON.stringify(switchedManifest, null, 2)}\n`);

    const completedDeletion = run(deleteScript, [`--project-root=${projectRoot}`]);
    assert.equal(completedDeletion.status, 0, completedDeletion.stderr);
    assert.equal(JSON.parse(completedDeletion.stdout).ok, true);

    assert.equal(fs.existsSync(overlayDirectory), false);
    assert.equal(fs.readFileSync(oldEntry, 'utf8'), oldOriginal);
    assert.equal(fs.readFileSync(newEntry, 'utf8'), newOriginal);
  } finally {
    fs.rmSync(projectRoot, { recursive: true, force: true });
  }
}

function switchesWithinOneEntryWithoutDuplicatingTheImport() {
  const projectRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'figma-overlay-same-entry-test-')));
  try {
    const entryPath = path.join(projectRoot, 'src/app/page.tsx');
    const overlayDirectory = path.join(projectRoot, '.figma-overlay-check');
    const overlaySourcePath = path.join(overlayDirectory, '__figma_overlay__.ts');
    const designPath = path.join(overlayDirectory, 'design.png');
    const manifestPath = path.join(overlayDirectory, '.figma-overlay-state.json');
    const importedPath = '../../.figma-overlay-check/__figma_overlay__';

    fs.mkdirSync(path.dirname(entryPath), { recursive: true });
    fs.mkdirSync(overlayDirectory, { recursive: true });
    fs.writeFileSync(path.join(projectRoot, 'package.json'), JSON.stringify({ dependencies: { next: '15.0.0' } }));
    fs.writeFileSync(entryPath, 'export default function Page() { return <main>Page</main>; }\n');
    fs.writeFileSync(overlaySourcePath, 'export {};\n');
    fs.writeFileSync(designPath, 'first-design');

    const initialInjection = run(injectScript, [
      `--project-root=${projectRoot}`,
      `--entry=${entryPath}`,
      `--imported-path=${importedPath}`,
    ]);
    assert.equal(initialInjection.status, 0, initialInjection.stderr);
    const initialResult = JSON.parse(initialInjection.stdout);
    fs.writeFileSync(manifestPath, JSON.stringify({
      version: 4,
      sessionRevision: 4,
      projectRoot,
      overlayDirectory,
      staticImagePath: designPath,
      downloadedImagePath: designPath,
      temporarySourcePath: overlaySourcePath,
      entryImport: initialResult.entryImport,
      useClientDirective: initialResult.useClientDirective,
      artifactPaths: [],
    }, null, 2));

    const switched = run(switchScript, [
      `--project-root=${projectRoot}`,
      `--manifest=${manifestPath}`,
      `--entry=${entryPath}`,
      `--imported-path=${importedPath}`,
    ]);
    assert.equal(switched.status, 0, switched.stderr);
    const switchResult = JSON.parse(switched.stdout);
    assert.equal(switchResult.previousEntryRemoved, false);
    const source = fs.readFileSync(entryPath, 'utf8');
    assert.equal(count(source, /FIGMA_OVERLAY_START/g), 1);
    assert.equal(count(source, /FIGMA_OVERLAY_END/g), 1);
    assert.equal(JSON.parse(fs.readFileSync(manifestPath, 'utf8')).sessionRevision, 4);
  } finally {
    fs.rmSync(projectRoot, { recursive: true, force: true });
  }
}

function run(script, args) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}

function count(value, pattern) {
  return value.match(pattern)?.length || 0;
}
