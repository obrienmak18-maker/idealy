import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Reads the dedicated AES-256 key. No authentication secret or development
 * seed is accepted as a substitute: missing or malformed configuration fails
 * closed instead of silently encrypting credentials with an unpredictable key.
 */
function getDerivedKey(): Buffer {
  const encoded = process.env.INTEGRATION_ENCRYPTION_KEY?.trim();
  if (!encoded) {
    throw new Error(
      "INTEGRATION_ENCRYPTION_KEY is required to access connector credentials."
    );
  }

  const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) {
    throw new Error("INTEGRATION_ENCRYPTION_KEY must be valid base64.");
  }

  const key = Buffer.from(normalized, "base64");
  const canonicalInput = normalized.replace(/[=]+$/, "");
  const canonicalKey = key.toString("base64").replace(/[=]+$/, "");
  if (key.byteLength !== 32 || canonicalKey !== canonicalInput) {
    throw new Error(
      "INTEGRATION_ENCRYPTION_KEY must decode to exactly 32 bytes."
    );
  }

  return key;
}
/**
 * Encrypts a connector access token or API key using AES-256-GCM.
 * The 16-byte authentication tag is appended to the ciphertext to ensure integrity.
 */
export function encryptConnectorToken(plaintext: string): {
  algorithm: string;
  ciphertext: string;
  iv: string;
} {
  const key = getDerivedKey();
  const iv = randomBytes(12); // Standard 96-bit IV for GCM
  const cipher = createCipheriv("aes-256-gcm", key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag(); // 16 bytes auth tag

  // Pack ciphertext + tag together (compatible with Supabase Edge Functions)
  const packed = Buffer.concat([encrypted, tag]);

  return {
    algorithm: "AES-GCM-256",
    ciphertext: packed.toString("base64"),
    iv: iv.toString("base64"),
  };
}

/**
 * Decrypts a connector token encrypted with encryptConnectorToken.
 */
export function decryptConnectorToken(
  ciphertextBase64: string,
  ivBase64: string
): string {
  const key = getDerivedKey();
  const iv = Buffer.from(ivBase64, "base64");
  const packed = Buffer.from(ciphertextBase64, "base64");

  if (packed.length < 16) {
    throw new Error("Ciphertext too short to contain authentication tag.");
  }

  const ciphertext = packed.subarray(0, packed.length - 16);
  const tag = packed.subarray(packed.length - 16);

  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}
