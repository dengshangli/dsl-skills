#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

const options = new Map(process.argv.slice(2).map((arg) => {
  const index = arg.indexOf('=');
  return index === -1 ? [arg, ''] : [arg.slice(0, index), arg.slice(index + 1)];
}));
const projectRootArg = options.get('--project-root');

try {
  if (!projectRootArg || !path.isAbsolute(projectRootArg)) {
    throw new Error('Usage: node delete-overlay.mjs --project-root=/absolute/project');
  }
  const projectRoot = fs.realpathSync(projectRootArg);
  const overlayDirectory = path.join(projectRoot, '.figma-overlay-check');
  const state = validateManifest(projectRoot, overlayDirectory);
  removeMarkedEntryChanges(state.entryPath, state.entryImport, state.useClientDirective);
  validateOverlayDirectory(overlayDirectory);
  // Mock data lives inside the overlay directory, so removing the directory removes it too.
  fs.rmSync(overlayDirectory, { recursive: true, force: false });
  console.log(JSON.stringify({
    ok: true,
    entryPath: state.entryPath,
    overlayDirectory,
    mockDataRemoved: state.mockDataPath,
  }));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

function isInside(parent, child) {
  const relative = path.relative(parent, child);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function validateOverlayDirectory(overlayDirectory) {
  const stat = fs.lstatSync(overlayDirectory);
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync(overlayDirectory) !== overlayDirectory) {
    throw new Error('.figma-overlay-check must be the real project directory, not a symlink');
  }
}

function validateGeneratedPath(value, overlayDirectory, field) {
  if (typeof value !== 'string' || !path.isAbsolute(value)) throw new Error(`${field} must be an absolute path`);
  const resolved = path.resolve(value);
  if (resolved !== overlayDirectory && !isInside(overlayDirectory, resolved)) {
    throw new Error(`${field} must stay inside .figma-overlay-check`);
  }
}

function resolvesToTemporarySource(entryPath, importedPath, temporarySourcePath) {
  const base = path.resolve(path.dirname(entryPath), importedPath);
  const extensions = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
  return [base, ...extensions.map((extension) => `${base}${extension}`), ...extensions.map((extension) => path.join(base, `index${extension}`))]
    .some((candidate) => path.resolve(candidate) === temporarySourcePath);
}

function validateManifest(projectRoot, overlayDirectory) {
  validateOverlayDirectory(overlayDirectory);
  const manifestPath = path.join(overlayDirectory, '.figma-overlay-state.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.version !== 4) throw new Error('unsupported overlay manifest version');
  if (manifest.switchState != null && manifest.switchState !== 'ready') {
    throw new Error('overlay switch in progress; deletion is temporarily unavailable');
  }
  if (fs.realpathSync(manifest.projectRoot) !== projectRoot) throw new Error('manifest projectRoot does not match');
  if (path.resolve(manifest.overlayDirectory) !== overlayDirectory) throw new Error('manifest overlayDirectory does not match');
  for (const field of ['staticImagePath', 'downloadedImagePath', 'temporarySourcePath']) {
    validateGeneratedPath(manifest[field], overlayDirectory, field);
  }
  if (!Array.isArray(manifest.artifactPaths)) throw new Error('artifactPaths must be an array');
  manifest.artifactPaths.forEach((value, index) => validateGeneratedPath(value, overlayDirectory, `artifactPaths[${index}]`));

  const mockData = manifest.mockData ?? null;
  let mockDataPath = null;
  if (mockData !== null) {
    if (typeof mockData !== 'object' || Array.isArray(mockData)) throw new Error('mockData must be an object or null');
    validateGeneratedPath(mockData.sourcePath, overlayDirectory, 'mockData.sourcePath');
    mockDataPath = path.resolve(mockData.sourcePath);
    if (mockDataPath === overlayDirectory) throw new Error('mockData.sourcePath must be a file inside .figma-overlay-check');
  }

  const entryImport = manifest.entryImport;
  if (!entryImport || entryImport.startMarker !== 'FIGMA_OVERLAY_START' || entryImport.endMarker !== 'FIGMA_OVERLAY_END') {
    throw new Error('valid entryImport markers are required');
  }
  const entryPath = path.resolve(entryImport.path);
  if (!isInside(projectRoot, entryPath) || isInside(overlayDirectory, entryPath) || !fs.statSync(entryPath).isFile()) {
    throw new Error('entryImport.path must be a project source file outside .figma-overlay-check');
  }
  const temporarySourcePath = path.resolve(manifest.temporarySourcePath);
  if (!resolvesToTemporarySource(entryPath, entryImport.importedPath, temporarySourcePath)) {
    throw new Error('entry import does not resolve to temporarySourcePath');
  }

  const useClientDirective = manifest.useClientDirective ?? null;
  if (useClientDirective && (
    path.resolve(useClientDirective.path) !== entryPath ||
    useClientDirective.startMarker !== 'FIGMA_OVERLAY_USE_CLIENT_START' ||
    useClientDirective.endMarker !== 'FIGMA_OVERLAY_USE_CLIENT_END'
  )) throw new Error('invalid use-client directive metadata');
  return { entryImport, entryPath, useClientDirective, mockDataPath };
}

function findMarkedRange(lines, startMarker, endMarker, label) {
  const starts = lines.flatMap((line, index) => line.trim() === `// ${startMarker}` ? [index] : []);
  const ends = lines.flatMap((line, index) => line.trim() === `// ${endMarker}` ? [index] : []);
  if (starts.length !== 1 || ends.length !== 1 || starts[0] >= ends[0]) {
    throw new Error(`${label} marker pair is missing or ambiguous`);
  }
  return { start: starts[0], end: ends[0], body: lines.slice(starts[0] + 1, ends[0]) };
}

function removeMarkedEntryChanges(entryPath, entryImport, useClientDirective) {
  const source = fs.readFileSync(entryPath, 'utf8');
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);
  const importRange = findMarkedRange(lines, entryImport.startMarker, entryImport.endMarker, 'import');
  const body = importRange.body.map((line) => line.trim()).filter(Boolean);
  const importMatch = body[0]?.match(/^import\s+(['"])([^'"]+)\1\s*;?$/);
  if (body.length !== 1 || !importMatch || importMatch[2] !== entryImport.importedPath) {
    throw new Error('marked import does not match the manifest');
  }
  const ranges = [importRange];
  if (useClientDirective) {
    const clientRange = findMarkedRange(lines, useClientDirective.startMarker, useClientDirective.endMarker, 'use-client');
    const clientBody = clientRange.body.map((line) => line.trim()).filter(Boolean);
    if (clientBody.length !== 1 || !/^(['"])use client\1\s*;?$/.test(clientBody[0])) {
      throw new Error('marked use-client block contains unexpected code');
    }
    ranges.push(clientRange);
  }
  ranges.sort((a, b) => b.start - a.start);
  for (const range of ranges) {
    const end = lines[range.end + 1]?.trim() === '' ? range.end + 1 : range.end;
    lines.splice(range.start, end - range.start + 1);
  }
  const temporaryPath = `${entryPath}.figma-overlay-delete-${process.pid}`;
  fs.writeFileSync(temporaryPath, lines.join(newline), { mode: fs.statSync(entryPath).mode });
  fs.renameSync(temporaryPath, entryPath);
}
