import { createReadStream, createWriteStream } from 'node:fs';
import { promises as fs } from 'node:fs';
import { createCipheriv, createDecipheriv, constants, publicEncrypt, privateDecrypt, randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { dirname, resolve, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const magic = Buffer.from('MNOTE001');
const maxHeaderBytes = 16384;
const keyOptions = key => ({ key, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' });

async function publish(output, write) {
  await fs.mkdir(dirname(resolve(output)), { recursive: true });
  const temporary = resolve(output) + '.' + randomBytes(12).toString('hex') + '.partial';
  try {
    await write(temporary);
    // 认证完成后才发布，link 原子拒绝覆盖已有文件。
    await fs.link(temporary, output);
  } finally {
    await fs.rm(temporary, { force: true });
  }
}

export async function seal(input, output, publicKey) {
  const key = randomBytes(32), iv = randomBytes(12);
  const header = Buffer.from(JSON.stringify({ version: 1, cipher: 'AES-256-GCM', key: publicEncrypt(keyOptions(publicKey), key).toString('base64'), iv: iv.toString('base64') }));
  const prefix = Buffer.alloc(12);
  magic.copy(prefix); prefix.writeUInt32BE(header.length, 8);
  const aad = Buffer.concat([prefix, header]);
  const cipher = createCipheriv('aes-256-gcm', key, iv); cipher.setAAD(aad);
  try {
    await publish(output, async temporary => {
      await fs.writeFile(temporary, aad, { flag: 'wx', mode: 0o600 });
      await pipeline(createReadStream(input), cipher, createWriteStream(temporary, { flags: 'a', mode: 0o600 }));
      await fs.appendFile(temporary, cipher.getAuthTag());
    });
  } finally { key.fill(0); }
}

export async function open(input, output, privateKey) {
  const handle = await fs.open(input, 'r');
  let key;
  try {
    const { size } = await handle.stat();
    const prefix = Buffer.alloc(12);
    if ((await handle.read(prefix, 0, prefix.length, 0)).bytesRead !== prefix.length || !prefix.subarray(0, 8).equals(magic)) throw new Error('无效的构建产物封装');
    const length = prefix.readUInt32BE(8);
    if (length < 1 || length > maxHeaderBytes || size < 12 + length + 16) throw new Error('构建产物封装长度无效');
    const header = Buffer.alloc(length);
    if ((await handle.read(header, 0, length, 12)).bytesRead !== length) throw new Error('构建产物头不完整');
    const metadata = JSON.parse(header.toString('utf8'));
    if (metadata.version !== 1 || metadata.cipher !== 'AES-256-GCM') throw new Error('不支持的构建产物版本');
    const iv = Buffer.from(metadata.iv, 'base64');
    if (iv.length !== 12) throw new Error('构建产物随机数无效');
    key = privateDecrypt(keyOptions(privateKey), Buffer.from(metadata.key, 'base64'));
    if (key.length !== 32) throw new Error('构建产物密钥无效');
    const tag = Buffer.alloc(16);
    if ((await handle.read(tag, 0, 16, size - 16)).bytesRead !== 16) throw new Error('构建产物认证尾部不完整');
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.concat([prefix, header])); decipher.setAuthTag(tag);
    const start = 12 + length, end = size - 17;
    await publish(output, async temporary => {
      const source = end < start ? Readable.from([]) : handle.createReadStream({ start, end, autoClose: false });
      await pipeline(source, decipher, createWriteStream(temporary, { flags: 'wx', mode: 0o600 }));
    });
  } finally { key?.fill(0); await handle.close(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [mode, input, output] = process.argv.slice(2);
    if (!input || !output || !['seal', 'open'].includes(mode)) throw new Error('用法：node seal.mjs seal|open 输入文件 输出文件');
    if (mode === 'seal') await seal(input, output, await fs.readFile(new URL('./public.pem', import.meta.url)));
    else {
      const key = process.env.MY_NOTES_ARTIFACT_PRIVATE_PEM || await fs.readFile(process.env.MY_NOTES_ARTIFACT_PRIVATE_KEY_FILE || join(homedir(), '.local/share/my-notes/ci-artifacts/transport-private.pem'));
      await open(input, output, key);
    }
    console.log(mode === 'seal' ? '构建产物流式加密完成' : '构建产物认证与流式解密完成');
  } catch (error) { console.error('构建产物处理失败：' + error.message); process.exitCode = 1; }
}
