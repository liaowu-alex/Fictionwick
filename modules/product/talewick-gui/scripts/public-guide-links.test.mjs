import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFile, mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('public checks resolve titled guide badges but still reject missing destinations', async t => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'guide-links-'));
  t.after(() => rm(cwd, {recursive:true, force:true}));
  await mkdir(path.join(cwd, 'tools'));
  await mkdir(path.join(cwd, 'examples'));
  const script = path.join(cwd, 'tools/check-public.mjs');
  await copyFile(new URL('../../../../tools/check-public.mjs', import.meta.url), script);
  const run = () => spawnSync(process.execPath, [script], {cwd, encoding:'utf8'});
  const guide = path.join(cwd, 'examples/README.zh-CN.md');
  await writeFile(path.join(cwd, 'README.md'),
    '[![简体中文](https://example.org/lang.svg)](examples/README.zh-CN.md "切换到简体中文")');
  await writeFile(guide, "[English](../README.md 'Switch to English') [Anchor](../README.md#start \"Start\")");
  const valid = run();
  assert.equal(valid.status, 0, valid.stderr);
  await writeFile(guide, '[Absent](missing.md "More at https://example.org") [Other](absent.md)');
  const invalid = run();
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /missing link: missing\.md\n/);
  assert.match(invalid.stderr, /missing link: absent\.md\n/);
});
