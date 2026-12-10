import type { ConfigBackupBundle } from '../types/config-backup';

/**
 * 导出文件的静态保护：AES-GCM 加密后写成文件，导入时自动解密，无需用户输入密码。
 * 密钥只由内置常量派生（不绑定设备），因此备份文件可以换设备/重装后继续导入。
 * 注意：密钥随扩展代码分发，这只能算「混淆」而非机密保护——拿到扩展包的人可以解密，
 * 文件仍不应外传；需要真正机密的字段（如 WebDAV 密码、AI Key）应视为会随文件一同暴露。
 */

const CIPHER_PREFIX = 'CFGENC:v1:';
const KEY_ITERATIONS = 100_000;
// 盐不带产品名：换名/换品牌后无需再动这里。
const STATIC_SALT = 'config-backup-salt-v1';
const KEY_SECRET = 'shelvo-config-backup-key-v1';

const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
};

const base64ToBytes = (base64: string): Uint8Array => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const toArrayBuffer = (bytes: Uint8Array): ArrayBuffer => new Uint8Array(bytes).buffer;

const deriveKey = async (salt: string): Promise<CryptoKey> => {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(KEY_SECRET), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(encoder.encode(salt)),
      iterations: KEY_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
};

/** 把一份备份内容序列化并加密成一个字符串（放进导出文件） */
export const encryptConfigBackupBundle = async (bundle: ConfigBackupBundle): Promise<string> => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(STATIC_SALT);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(JSON.stringify(bundle)),
  );
  return `${CIPHER_PREFIX}${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(ciphertext))}`;
};

/** 解密备份内容；格式不符或解密失败时返回 null */
export const decryptConfigBackupBundle = async (raw: string): Promise<ConfigBackupBundle | null> => {
  if (typeof raw !== 'string' || !raw.startsWith(CIPHER_PREFIX)) return null;
  const payload = raw.slice(CIPHER_PREFIX.length);
  const [ivPart, dataPart] = payload.split(':');
  if (!ivPart || !dataPart) return null;

  try {
    const key = await deriveKey(STATIC_SALT);
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(base64ToBytes(ivPart)) },
      key,
      toArrayBuffer(base64ToBytes(dataPart)),
    );
    return JSON.parse(new TextDecoder().decode(plaintext)) as ConfigBackupBundle;
  } catch {
    return null;
  }
};
