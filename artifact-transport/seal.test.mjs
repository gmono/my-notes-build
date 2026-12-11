import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { seal, open } from './seal.mjs';

const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
async function fixture(run) {
  const dir = await fs.mkdtemp(join(tmpdir(), 'my-notes-transport-test-'));
  try { await run(dir); } finally { await fs.rm(dir, { recursive: true, force: true }); }
}
for (const size of [0, 5 * 1024 * 1024]) test(`流式往返 ${size} 字节`, () => fixture(async dir => {
  const input = randomBytes(size); await fs.writeFile(join(dir, 'input'), input);
  await seal(join(dir, 'input'), join(dir, 'sealed'), pair.publicKey);
  await open(join(dir, 'sealed'), join(dir, 'output'), pair.privateKey);
  assert.deepEqual(await fs.readFile(join(dir, 'output')), input);
}));
test('篡改与截断不能发布明文或留下临时文件', () => fixture(async dir => {
  await fs.writeFile(join(dir, 'input'), randomBytes(1024));
  await seal(join(dir, 'input'), join(dir, 'sealed'), pair.publicKey);
  const data = await fs.readFile(join(dir, 'sealed'));
  for (const [name, value] of [['tampered', Buffer.from(data)], ['truncated', data.subarray(0, data.length - 3)]]) {
    if (name === 'tampered') value[value.length - 20] ^= 1;
    await fs.writeFile(join(dir, name), value);
    await assert.rejects(open(join(dir, name), join(dir, 'output'), pair.privateKey));
    await assert.rejects(fs.access(join(dir, 'output')));
    assert.equal((await fs.readdir(dir)).some(name => name.endsWith('.partial')), false);
  }
}));
test('错误私钥不可解密', () => fixture(async dir => {
  await fs.writeFile(join(dir, 'input'), randomBytes(1024));
  await seal(join(dir, 'input'), join(dir, 'sealed'), pair.publicKey);
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
  await assert.rejects(open(join(dir, 'sealed'), join(dir, 'output'), other.privateKey));
  await assert.rejects(fs.access(join(dir, 'output')));
}));
test('已有输出不可覆盖', () => fixture(async dir => {
  await fs.writeFile(join(dir, 'input'), '新内容'); await fs.writeFile(join(dir, 'output'), '保留原件');
  await seal(join(dir, 'input'), join(dir, 'sealed'), pair.publicKey);
  await assert.rejects(open(join(dir, 'sealed'), join(dir, 'output'), pair.privateKey), { code: 'EEXIST' });
  assert.equal(await fs.readFile(join(dir, 'output'), 'utf8'), '保留原件');
  await assert.rejects(seal(join(dir, 'input'), join(dir, 'sealed'), pair.publicKey), { code: 'EEXIST' });
}));
