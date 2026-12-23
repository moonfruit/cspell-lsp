import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'comment-json';
import { createProtocolConnection, FileChangeType, TextDocumentSyncKind } from 'vscode-languageserver/node';

const server = process.env.CSPELL_LSP_BIN ?? fileURLToPath(new URL('../dist/cspell-lsp.js', import.meta.url));

async function startServer(t, runtime, files, { workspace = {}, args = [] } = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'cspell-lsp-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const [name, contents] of Object.entries(files)) {
    writeFileSync(join(cwd, name), contents);
  }

  const runtimeArgs = runtime === 'bun' ? ['--bun', '--no-install'] : [];
  const child = spawn(runtime, [...runtimeArgs, server, '--stdio', ...args], {
    cwd,
    env: { ...process.env, HOME: cwd, XDG_CONFIG_HOME: cwd, APPDATA: cwd },
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const client = createProtocolConnection(child.stdout, child.stdin);
  t.after(() => {
    client.dispose();
    child.kill();
  });

  const events = new EventEmitter();
  const watchers = [];
  const registeredMethods = [];
  client.onRequest('client/registerCapability', ({ registrations }) => {
    for (const registration of registrations) {
      registeredMethods.push(registration.method);
      watchers.push(...(registration.registerOptions?.watchers ?? []));
      events.emit(registration.method);
    }
    return null;
  });
  client.onNotification('textDocument/publishDiagnostics', (params) => events.emit('diagnostics', params));
  client.listen();
  const { capabilities } = await client.sendRequest('initialize', {
    processId: process.pid,
    rootUri: pathToFileURL(cwd).href,
    capabilities: { workspace: { didChangeWatchedFiles: { dynamicRegistration: true }, ...workspace } },
  });
  assert.equal(capabilities.textDocumentSync.change, TextDocumentSyncKind.Incremental);
  // The server registers config file watchers last during initialization.
  const ready = once(events, 'workspace/didChangeWatchedFiles', { signal: t.signal });
  await client.sendNotification('initialized', {});
  await ready;

  const uri = pathToFileURL(join(cwd, 'example.txt')).href;
  async function diagnosticsAfter(send) {
    const next = once(events, 'diagnostics', { signal: t.signal });
    await send();
    const [published] = await next;
    assert.equal(published.uri, uri);
    return published.diagnostics;
  }
  const open = (text) => diagnosticsAfter(() => client.sendNotification('textDocument/didOpen', {
    textDocument: { uri, languageId: 'plaintext', version: 1, text },
  }));
  const actions = (diagnostic) => client.sendRequest('textDocument/codeAction', {
    textDocument: { uri }, range: diagnostic.range, context: { diagnostics: [diagnostic] },
  });
  return { cwd, uri, client, watchers, registeredMethods, diagnosticsAfter, open, actions };
}

for (const runtime of ['node', 'bun']) {
  for (const [name, workspace, count] of [
    ['disabled', { configuration: true, didChangeConfiguration: { dynamicRegistration: false } }, 0],
    ['omitted', { configuration: true }, 0],
    ['enabled', { configuration: false, didChangeConfiguration: { dynamicRegistration: true } }, 1],
  ]) {
    test(`${runtime}: configuration change registration ${name}`, { timeout: 15000 }, async (t) => {
      const { registeredMethods } = await startServer(t, runtime, {}, { workspace });
      assert.equal(registeredMethods.filter((m) => m === 'workspace/didChangeConfiguration').length, count);
    });
  }

  test(`${runtime}: YAML words, inline ignores and incremental UTF-16 quick fixes`, { timeout: 15000 }, async (t) => {
    const { uri, client, open, actions, diagnosticsAfter } = await startServer(t, runtime, {
      'cspell.config.yaml': 'words:\n  - zorbflax\n',
    });
    const diagnostics = await open('cspell:ignore glorpnix\nzorbflax glorpnix\n中文🙂 speling');
    assert.deepEqual(diagnostics.map((d) => d.data.text), ['speling']);
    const [typo] = diagnostics;
    assert.equal(typo.source, 'cSpell');
    assert.deepEqual(typo.range, {
      start: { line: 2, character: 5 }, end: { line: 2, character: 12 },
    });

    const fixes = await actions(typo);
    const fix = fixes.find((a) => a.kind === 'quickfix' && a.edit?.changes[uri][0].newText === 'spelling');
    assert.deepEqual(fix?.edit.changes[uri], [{ range: typo.range, newText: 'spelling' }]);
    const change = (version, range, text) => diagnosticsAfter(() => client.sendNotification('textDocument/didChange', {
      textDocument: { uri, version }, contentChanges: [{ range, text }],
    }));
    const [{ range, newText }] = fix.edit.changes[uri];
    assert.deepEqual(await change(2, range, newText), []);
    // Removing the second 'l' only works if the previous edit preserved the rest of the document.
    const again = await change(3, { start: { line: 2, character: 9 }, end: { line: 2, character: 10 } }, '');
    assert.deepEqual(again.map((d) => d.range), [typo.range]);
  });

  test(`${runtime}: --config and --sortWords apply to workspace quick fixes`, { timeout: 15000 }, async (t) => {
    const { cwd, client, open, actions, diagnosticsAfter } = await startServer(t, runtime, {
      'project.json': '{\n  // Project terms\n  "words": ["zorbflax"]\n}\n',
    }, { args: ['--config', 'project.json', '--sortWords'] });
    const diagnostics = await open('zorbflax glorpnix');
    assert.deepEqual(diagnostics.map((d) => d.data.text), ['glorpnix']);
    const fixes = await actions(diagnostics[0]);
    const { command } = fixes.find((a) => a.command?.command === 'AddToWorkspaceWordsConfig');
    const updated = await diagnosticsAfter(() => client.sendRequest('workspace/executeCommand', command));
    assert.deepEqual(updated, []);
    const config = readFileSync(join(cwd, 'project.json'), 'utf8');
    assert.match(config, /\/\/ Project terms/);
    assert.deepEqual([...parse(config).words], ['glorpnix', 'zorbflax']);
  });

  test(`${runtime}: writable dictionary action and watched file reload`, { timeout: 15000 }, async (t) => {
    const { cwd, client, open, actions, watchers, diagnosticsAfter } = await startServer(t, runtime, {
      'cspell.json': JSON.stringify({
        dictionaries: ['project', 'shared'],
        dictionaryDefinitions: [
          { name: 'project', path: './project.txt', addWords: true },
          { name: 'shared', path: './shared.txt', addWords: false },
        ],
      }),
      'project.txt': 'zorbflax\n',
      'shared.txt': 'hello\n',
    });
    const diagnostics = await open('zorbflax glorpnix');
    assert.deepEqual(diagnostics.map((d) => d.data.text), ['glorpnix']);
    const fixes = await actions(diagnostics[0]);
    const commands = fixes.filter((a) => a.command?.command === 'AddToCustomDictionary');
    assert.equal(commands.length, 1);
    const [{ command }] = commands;
    const dictionary = join(cwd, 'project.txt');
    assert.equal(command.arguments[0].path, dictionary);
    const updated = await diagnosticsAfter(() => client.sendRequest('workspace/executeCommand', command));
    assert.deepEqual(updated, []);
    assert.equal(readFileSync(dictionary, 'utf8'), 'zorbflax\nglorpnix\n');

    writeFileSync(dictionary, 'glorpnix\n');
    const reloaded = await diagnosticsAfter(() => client.sendNotification('workspace/didChangeWatchedFiles', {
      changes: [{ uri: pathToFileURL(dictionary).href, type: FileChangeType.Changed }],
    }));
    assert.deepEqual(reloaded.map((d) => d.data.text), ['zorbflax']);
    assert.equal(watchers.filter((w) => w.globPattern.pattern === 'project.txt').length, 1);
    assert.ok(!watchers.some((w) => w.globPattern.pattern === 'shared.txt'));
  });
}
