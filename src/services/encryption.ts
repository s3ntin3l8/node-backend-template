import crypto from "node:crypto";

const AES_PREFIX = "enc:";
const KEY_BYTES = 32;

export class DecryptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DecryptionError";
  }
}

export class EncryptionService {
  private key: Buffer | null;
  private _isEnabled: boolean;

  constructor(opts: { key: string }) {
    if (opts.key) {
      // Reject any other length here, at startup. Truncating a longer key would
      // make a "rotated" key with the same first 32 bytes a silent no-op, and a
      // short one would only fail at the first encrypt.
      // Buffer.from() skips characters outside the alphabet, so check those too.
      if (!/^[A-Za-z0-9+/_-]+=*$/.test(opts.key)) {
        throw new Error("DB_ENCRYPTION_KEY is not valid base64url");
      }
      const decoded = Buffer.from(opts.key, "base64url");
      if (decoded.length !== KEY_BYTES) {
        throw new Error(
          `DB_ENCRYPTION_KEY must decode to exactly ${KEY_BYTES} bytes (got ${decoded.length})`,
        );
      }
      this.key = decoded;
      this._isEnabled = true;
    } else {
      this.key = null;
      this._isEnabled = false;
    }
  }

  get isEnabled(): boolean {
    return this._isEnabled;
  }

  encryptString(plaintext: string): string {
    if (!this.key) return plaintext;
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv("aes-256-gcm", this.key, iv);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, "utf8"),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    return `${AES_PREFIX}${iv.toString("base64url")}:${authTag.toString("base64url")}:${encrypted.toString("base64url")}`;
  }

  decryptString(ciphertext: string): string {
    if (!this.key) return ciphertext;

    if (!ciphertext.startsWith(AES_PREFIX)) {
      return ciphertext;
    }

    try {
      const parts = ciphertext.slice(AES_PREFIX.length).split(":");
      if (parts.length !== 3) {
        throw new DecryptionError("Malformed encrypted value");
      }
      const [ivB64, tagB64, dataB64] = parts;
      const iv = Buffer.from(ivB64, "base64url");
      const authTag = Buffer.from(tagB64, "base64url");
      const encrypted = Buffer.from(dataB64, "base64url");

      const decipher = crypto.createDecipheriv("aes-256-gcm", this.key, iv);
      decipher.setAuthTag(authTag);
      return decipher.update(encrypted) + decipher.final("utf8");
    } catch (err) {
      if (err instanceof DecryptionError) throw err;
      throw new DecryptionError(
        `Decryption failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  encryptJson(data: unknown): string {
    return this.encryptString(JSON.stringify(data));
  }

  decryptJson(ciphertext: string): unknown {
    const plaintext = this.decryptString(ciphertext);
    try {
      return JSON.parse(plaintext);
    } catch {
      return {};
    }
  }
}
