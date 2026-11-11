#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const injectScript = path.join(scriptDirectory, 'inject-page-entry.mjs');
const deleteScript = path.join(scriptDirectory, 'delete-overlay.mjs');

deletesMockDataTogetherWithTheOverlay();
reportsNoMockDataWhenNoneWasRecorded();
rejectsMockDataRecordedOutsideTheOverlayDirectory();
rejectsMalformedMockData();
console.log('Overlay deletion removes recorded mock data and rejects mock data outside .figma-overlay-check');

function deletesMockDataTogetherWithTheOverlay() {
  const project = createProject('with-mock');
  try {
    const mockPath = path.join(project.overlayDirectory, '__figma_mock__.ts');
    fs.writeFileSync(mockPath, 'export {};\n');
    fs.writeFileSync(project.overlaySourcePath, "import './__figma_mock__';\nexport {};\n");
    writeManifest(project, {
      mockData: {
        sourcePath: mockPath,
        techniques: ['text-substitution'],
        replacements: [{ location: 'main h1', live: 'Live title', figma: 'Figma title', technique: 'text-substitution' }],
        unmocked: [],
      },
    });

    const deletion = run(deleteScript, [`--project-root=${project.projectRoot}`]);
    assert.equal(deletion.status, 0, deletion.stderr);
    const result = JSON.parse(deletion.stdout);
    assert.equal(result.ok, true);
    assert.equal(result.mockDataRemoved, mockPath);

    assert.equal(fs.existsSync(mockPath), false, 'mock module must be deleted with the overlay');
    assert.equal(fs.existsSync(project.overlayDirectory), false);
    const cleanedSource = fs.readFileSync(project.entryPath, 'utf8');
    assert.equal(cleanedSource, project.originalSource, 'entry must be restored exactly');
    assert.doesNotMatch(cleanedSource, /__figma_mock__|__figma_overlay__|FIGMA_OVERLAY/);
  } finally {
    fs.rmSync(project.projectRoot, { recursive: true, force: true });
  }
}

function reportsNoMockDataWhenNoneWasRecorded() {
  for (const manifestFields of [{}, { mockData: null }]) {
    const project = createProject('without-mock');
    try {
      writeManifest(project, manifestFields);
      const deletion = run(deleteScript, [`--project-root=${project.projectRoot}`]);
      assert.equal(deletion.status, 0, deletion.stderr);
      assert.equal(JSON.parse(deletion.stdout).mockDataRemoved, null);
      assert.equal(fs.existsSync(project.overlayDirectory), false);
      assert.equal(fs.readFileSync(project.entryPath, 'utf8'), project.originalSource);
    } finally {
      fs.rmSync(project.projectRoot, { recursive: true, force: true });
    }
  }
}

function rejectsMockDataRecordedOutsideTheOverlayDirectory() {
  const project = createProject('stray-mock');
  try {
    const strayMockPath = path.join(project.projectRoot, 'src/mock-data.ts');
    fs.writeFileSync(strayMockPath, 'export {};\n');
    writeManifest(project, { mockData: { sourcePath: strayMockPath } });
    const injectedSource = fs.readFileSync(project.entryPath, 'utf8');

    const deletion = run(deleteScript, [`--project-root=${project.projectRoot}`]);
    assert.notEqual(deletion.status, 0);
    assert.match(deletion.stderr, /mockData\.sourcePath must stay inside \.figma-overlay-check/);

    assert.equal(fs.existsSync(project.overlayDirectory), true, 'a rejected deletion must not remove the overlay');
    assert.equal(fs.existsSync(strayMockPath), true);
    assert.equal(fs.readFileSync(project.entryPath, 'utf8'), injectedSource, 'a rejected deletion must not touch the entry');
  } finally {
    fs.rmSync(project.projectRoot, { recursive: true, force: true });
  }
}

function rejectsMalformedMockData() {
  const project = createProject('malformed-mock');
  try {
    const injectedSource = fs.readFileSync(project.entryPath, 'utf8');
    for (const mockData of ['__figma_mock__.ts', [], {}, { sourcePath: project.overlayDirectory }]) {
      writeManifest(project, { mockData });
      const deletion = run(deleteScript, [`--project-root=${project.projectRoot}`]);
      assert.notEqual(deletion.status, 0, `mockData ${JSON.stringify(mockData)} must be rejected`);
      assert.match(deletion.stderr, /mockData/);
      assert.equal(fs.existsSync(project.overlayDirectory), true);
      assert.equal(fs.readFileSync(project.entryPath, 'utf8'), injectedSource);
    }
  } finally {
    fs.rmSync(project.projectRoot, { recursive: true, force: true });
  }
}

function createProject(name) {
  const projectRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `figma-overlay-${name}-test-`)));
  const entryPath = path.join(projectRoot, 'src/main.tsx');
  const overlayDirectory = path.join(projectRoot, '.figma-overlay-check');
  const overlaySourcePath = path.join(overlayDirectory, '__figma_overlay__.ts');
  const designPath = path.join(overlayDirectory, 'design.png');
  const originalSource = 'export default function Page() { return <main><h1>Live title</h1></main>; }\n';

  fs.mkdirSync(path.dirname(entryPath), { recursive: true });
  fs.mkdirSync(overlayDirectory, { recursive: true });
  fs.writeFileSync(path.join(projectRoot, 'package.json'), JSON.stringify({ dependencies: { react: '19.0.0' } }));
  fs.writeFileSync(entryPath, originalSource);
  fs.writeFileSync(overlaySourcePath, 'export {};\n');
  fs.writeFileSync(designPath, 'test-image');

  const injection = run(injectScript, [
    `--project-root=${projectRoot}`,
    `--entry=${entryPath}`,
    '--imported-path=../.figma-overlay-check/__figma_overlay__',
  ]);
  assert.equal(injection.status, 0, injection.stderr);
  const injectionResult = JSON.parse(injection.stdout);

  return { projectRoot, entryPath, overlayDirectory, overlaySourcePath, designPath, originalSource, injectionResult };
}

function writeManifest(project, extraFields) {
  fs.writeFileSync(path.join(project.overlayDirectory, '.figma-overlay-state.json'), JSON.stringify({
    version: 4,
    switchState: 'ready',
    projectRoot: project.projectRoot,
    overlayDirectory: project.overlayDirectory,
    staticImagePath: project.designPath,
    downloadedImagePath: project.designPath,
    temporarySourcePath: project.overlaySourcePath,
    entryImport: project.injectionResult.entryImport,
    useClientDirective: project.injectionResult.useClientDirective,
    cleanupMode: 'ai-command',
    artifactPaths: [],
    ...extraFields,
  }, null, 2));
}

function run(script, args) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}
