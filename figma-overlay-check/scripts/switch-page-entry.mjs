#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const options = new Map(
  process.argv.slice(2).map((arg) => {
    const index = arg.indexOf('=');
    return index === -1 ? [arg, ''] : [arg.slice(0, index), arg.slice(index + 1)];
  }),
);

const projectRootArg = options.get('--project-root');
const manifestArg = options.get('--manifest');
const nextEntryArg = options.get('--entry');
const importedPath = options.get('--imported-path');
if (!projectRootArg || !manifestArg || !nextEntryArg || !importedPath) {
  fail('Usage: node switch-page-entry.mjs --project-root=/absolute/project --manifest=/absolute/project/.figma-overlay-check/.figma-overlay-state.json --entry=/absolute/new-entry.tsx --imported-path=../../../.figma-overlay-check/__figma_overlay__');
}
if (!/^\.\.?\//.test(importedPath) || /[\r\n'"`]/.test(importedPath)) {
  fail('--imported-path must be a safe relative module path');
}

const projectRoot = fs.realpathSync(projectRootArg);
const overlayDirectory = path.join(projectRoot, '.figma-overlay-check');
const manifestPath = path.resolve(manifestArg);
if (manifestPath !== path.join(overlayDirectory, '.figma-overlay-state.json')) {
  fail('--manifest must be the project .figma-overlay-check/.figma-overlay-state.json');
}
if (!fs.existsSync(manifestPath) || !fs.statSync(manifestPath).isFile() || fs.lstatSync(manifestPath).isSymbolicLink()) {
  fail('--manifest must be an existing regular file, not a symlink');
}

const manifestSource = fs.readFileSync(manifestPath, 'utf8');
const manifest = JSON.parse(manifestSource);
if (manifest.version !== 4) fail('unsupported overlay manifest version');
if (fs.realpathSync(manifest.projectRoot) !== projectRoot) fail('manifest projectRoot does not match');
if (path.resolve(manifest.overlayDirectory) !== overlayDirectory) fail('manifest overlayDirectory does not match');

const previousImport = manifest.entryImport;
if (!previousImport || previousImport.startMarker !== 'FIGMA_OVERLAY_START' || previousImport.endMarker !== 'FIGMA_OVERLAY_END') {
  fail('manifest entryImport is missing or invalid');
}
const previousEntry = resolveProjectFile(previousImport.path, 'manifest entryImport.path');
const nextEntry = resolveProjectFile(nextEntryArg, '--entry');
const previousSource = fs.readFileSync(previousEntry, 'utf8');
const cleanedPreviousSource = removeRecordedChanges(previousSource, previousImport, manifest.useClientDirective ?? null);

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const injectScript = path.join(scriptDirectory, 'inject-page-entry.mjs');

if (previousEntry === nextEntry) {
  const injection = runInjector(nextEntry);
  const result = JSON.parse(injection.stdout);
  updateManifest(result);
  process.stdout.write(`${JSON.stringify({ ...result, previousEntryRemoved: false })}\n`);
  process.exit(0);
}

const nextSource = fs.readFileSync(nextEntry, 'utf8');
if (/FIGMA_OVERLAY_(?:START|END|USE_CLIENT_START|USE_CLIENT_END)/.test(nextSource)) {
  fail('new entry already contains overlay markers not recorded by the current manifest');
}

let result;
try {
  const injection = runInjector(nextEntry);
  result = JSON.parse(injection.stdout);
  atomicWrite(previousEntry, cleanedPreviousSource);
  updateManifest(result);
} catch (error) {
  try {
    atomicWrite(previousEntry, previousSource);
    atomicWrite(nextEntry, nextSource);
    atomicWrite(manifestPath, manifestSource);
  } catch {
    // Preserve the original error; the caller must inspect both entries before retrying.
  }
  fail(error instanceof Error ? error.message : String(error));
}

process.stdout.write(`${JSON.stringify({ ...result, previousEntryRemoved: true })}\n`);

function runInjector(entryPath) {
  const injection = spawnSync(
    process.execPath,
    [
      injectScript,
      `--project-root=${projectRoot}`,
      `--entry=${entryPath}`,
      `--imported-path=${importedPath}`,
    ],
    { encoding: 'utf8' },
  );
  if (injection.status !== 0) throw new Error(injection.stderr.trim() || 'entry injection failed');
  return injection;
}

function updateManifest(injectionResult) {
  if (fs.readFileSync(manifestPath, 'utf8') !== manifestSource) {
    throw new Error('manifest changed during entry switch');
  }
  const nextManifest = {
    ...manifest,
    entryImport: injectionResult.entryImport,
    useClientDirective: injectionResult.useClientDirective,
  };
  atomicWrite(manifestPath, `${JSON.stringify(nextManifest, null, 2)}\n`);
}

function removeRecordedChanges(source, entryImport, useClientDirective) {
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);
  const importRange = findMarkedRange(lines, entryImport.startMarker, entryImport.endMarker, 'import');
  const imports = importRange.body.filter((line) => /^\s*import\s+/.test(line));
  const allowed = importRange.body.every((line) => {
    const trimmed = line.trim();
    return trimmed === '' || trimmed.startsWith('//') || /^import\s+['"][^'"]+['"]\s*;?$/.test(trimmed);
  });
  if (!allowed || imports.length !== 1) throw new Error('marked import block contains unexpected code');
  const importMatch = imports[0].trim().match(/^import\s+(['"])([^'"]+)\1\s*;?$/);
  if (!importMatch || importMatch[2] !== entryImport.importedPath) {
    throw new Error('marked import does not match the manifest');
  }

  const ranges = [importRange];
  if (useClientDirective) {
    if (path.resolve(useClientDirective.path) !== previousEntry) {
      throw new Error('useClientDirective.path must match the previous entry');
    }
    const clientRange = findMarkedRange(
      lines,
      useClientDirective.startMarker,
      useClientDirective.endMarker,
      'use-client',
    );
    const clientBody = clientRange.body.map((line) => line.trim()).filter(Boolean);
    if (clientBody.length !== 1 || !/^(['"])use client\1\s*;?$/.test(clientBody[0])) {
      throw new Error('marked use-client block contains unexpected code');
    }
    ranges.push(clientRange);
  }

  ranges.sort((a, b) => b.start - a.start);
  for (const range of ranges) {
    const removalEnd = lines[range.end + 1]?.trim() === '' ? range.end + 1 : range.end;
    lines.splice(range.start, removalEnd - range.start + 1);
  }
  return lines.join(newline);
}

function findMarkedRange(lines, startMarker, endMarker, label) {
  const startText = `// ${startMarker}`;
  const endText = `// ${endMarker}`;
  const starts = lines.flatMap((line, index) => (line.trim() === startText ? [index] : []));
  const ends = lines.flatMap((line, index) => (line.trim() === endText ? [index] : []));
  if (starts.length !== 1 || ends.length !== 1 || starts[0] >= ends[0]) {
    throw new Error(`${label} marker pair is missing or ambiguous`);
  }
  return { start: starts[0], end: ends[0], body: lines.slice(starts[0] + 1, ends[0]) };
}

function resolveProjectFile(value, label) {
  const requested = path.resolve(value);
  if (!fs.existsSync(requested) || !fs.statSync(requested).isFile() || fs.lstatSync(requested).isSymbolicLink()) {
    fail(`${label} must be an existing regular file, not a symlink`);
  }
  const resolved = fs.realpathSync(requested);
  const relative = path.relative(projectRoot, resolved);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    fail(`${label} must be a file inside --project-root`);
  }
  if (resolved === overlayDirectory || resolved.startsWith(`${overlayDirectory}${path.sep}`)) {
    fail(`${label} must stay outside .figma-overlay-check`);
  }
  return resolved;
}

function atomicWrite(filePath, content) {
  const temporaryPath = `${filePath}.figma-overlay-switch-${process.pid}`;
  fs.writeFileSync(temporaryPath, content, { mode: fs.statSync(filePath).mode });
  fs.renameSync(temporaryPath, filePath);
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
