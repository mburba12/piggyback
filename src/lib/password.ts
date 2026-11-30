/**
 * Password hashing: Argon2id (OWASP parameters: 19 MiB memory, 2 iterations, 1 lane).
 * hash-wasm is pure WebAssembly, so it runs the same on Windows ARM/x64, macOS, Linux and in
 * the bundled demo without a C++ toolchain. Plain-text passwords are never stored or logged.
 *
 * Accounts created before Argon2 have bcrypt hashes ($2a$/$2b$). They still verify, and are
 * re-hashed with Argon2id on the next successful login (see needsRehash).
 */
import { argon2id, argon2Verify } from "hash-wasm";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

const PARAMS = { parallelism: 1, iterations: 2, memorySize: 19456, hashLength: 32 } as const;

export async function hashPassword(password: string): Promise<string> {
  return argon2id({ ...PARAMS, password, salt: randomBytes(16), outputType: "encoded" });
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    if (hash.startsWith("$argon2")) return await argon2Verify({ password, hash });
    if (hash.startsWith("$2")) return await bcrypt.compare(password, hash);
  } catch {
    /* malformed hash */
  }
  return false;
}

export function needsRehash(hash: string) {
  return !hash.startsWith("$argon2id$");
}

export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return "Password must be at least 8 characters";
  if (pw.length > 200) return "Password is too long";
  if (/^(.)\1+$/.test(pw) || ["password", "12345678", "piggyback"].includes(pw.toLowerCase())) return "Pick a less guessable password";
  return null;
}
