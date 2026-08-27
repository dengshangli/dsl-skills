#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const injectScript = path.join(scriptDirectory, 'inject-overlay-panel.mjs');
const projectRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'figma-overlay-panel-test-')));

try {
  const overlayDirectory = path.join(projectRoot, '.figma-overlay-check');
  const target = path.join(overlayDirectory, '__figma_overlay__.ts');
  fs.mkdirSync(overlayDirectory);
  fs.writeFileSync(target, 'export {};\n');

  const injection = spawnSync(process.execPath, [injectScript, target], { encoding: 'utf8' });
  assert.equal(injection.status, 0, injection.stderr);
  const source = fs.readFileSync(target, 'utf8');

  assert.match(source, /Hide Image/);
  assert.match(source, /Opacity Overlay/);
  assert.match(source, /Show Image/);
  assert.doesNotMatch(source, /Delete Overlay|confirm-delete|cleanupEndpoint|cleanupToken|DELETE_FIGMA_OVERLAY/);
  console.log('Overlay panel contains comparison controls and no browser deletion flow');
} finally {
  fs.rmSync(projectRoot, { recursive: true, force: true });
}
