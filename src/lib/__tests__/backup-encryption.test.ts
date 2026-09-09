import { describe, it } from 'node:test';
import assert from 'node:assert';
import { encryptBackupData, decryptBackupData, isEncryptedBackupData } from '@/lib/backup-encryption';

describe('backup-encryption', () => {
  it('encrypts and decrypts a string correctly', async () => {
    const original = JSON.stringify({ version: '1', bookmarks: [], metadata: { id: 'test', timestamp: '2025-01-01T00:00:00Z', bookmarkCount: 0, checksum: 'abc', deviceId: 'dev1' } });
    const password = 'test-password-123';

    const encrypted = await encryptBackupData(original, password);
    assert.ok(isEncryptedBackupData(encrypted));
    assert.ok(encrypted.startsWith('ENC:'));

    const decrypted = await decryptBackupData(encrypted, password);
    assert.equal(decrypted, original);
  });

  it('produces different ciphertext for same data with same password', async () => {
    const data = 'hello world';
    const password = 'password';

    const encrypted1 = await encryptBackupData(data, password);
    const encrypted2 = await encryptBackupData(data, password);

    assert.notEqual(encrypted1, encrypted2);
  });

  it('rejects a different password', async () => {
    const data = 'secret data';
    const password1 = 'correct-password';
    const password2 = 'wrong-password';

    const encrypted = await encryptBackupData(data, password1);
    await assert.rejects(
      () => decryptBackupData(encrypted, password2),
      /无法解密/,
    );
  });

  it('rejects non-encrypted data', async () => {
    assert.ok(!isEncryptedBackupData('just plain json'));
    await assert.rejects(
      () => decryptBackupData('not encrypted', 'any'),
      /数据不是加密格式/,
    );
  });

  it('rejects malformed encrypted data', async () => {
    await assert.rejects(
      () => decryptBackupData('ENC:badformat', 'password'),
      /加密数据格式无效/,
    );
  });
});
