/**
 * Reset the enterprise owner password in Cloudflare D1.
 *
 * Usage:
 *   node scripts/reset-enterprise-owner-password.mjs [newPassword] [email]
 *
 * Defaults:
 *   email    = first owner in DB (or youcizi@gmail.com if present)
 *   password = Admin@2026Reset
 */
import { execFileSync } from "node:child_process";
import { webcrypto } from "node:crypto";

const PBKDF2_ITERATIONS = 100000;
const KEY_LENGTH_BITS = 256;
const DIGEST_ALGORITHM = "SHA-256";

const newPassword = process.argv[2] || "Admin@2026Reset";
const preferredEmail = (process.argv[3] || "").trim().toLowerCase();

function bufferToHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes;
}

async function hashPassword(password, existingSalt) {
  const saltBytes = existingSalt
    ? hexToBytes(existingSalt)
    : webcrypto.getRandomValues(new Uint8Array(32));
  const salt = existingSalt || bufferToHex(saltBytes.buffer);

  const passwordKey = await webcrypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"],
  );

  const derivedBits = await webcrypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: hexToBytes(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: DIGEST_ALGORITHM,
    },
    passwordKey,
    KEY_LENGTH_BITS,
  );

  return { hash: bufferToHex(derivedBits), salt };
}

function runD1(sql) {
  const isWin = process.platform === "win32";
  const output = execFileSync(
    isWin ? "npx.cmd" : "npx",
    ["wrangler", "d1", "execute", "office-website-ltd-db", "--remote", "--command", sql, "--json"],
    { encoding: "utf8", shell: isWin },
  );
  // wrangler may print non-JSON logs before the JSON payload
  const start = output.indexOf("[");
  const jsonText = start >= 0 ? output.slice(start) : output;
  return JSON.parse(jsonText);
}

const listSql = preferredEmail
  ? `SELECT id, email, name, role FROM users WHERE lower(email) = '${preferredEmail.replace(/'/g, "''")}' LIMIT 1;`
  : `SELECT id, email, name, role FROM users WHERE role = 'owner' ORDER BY created_at ASC LIMIT 1;`;

const listed = runD1(listSql);
const user = listed?.[0]?.results?.[0];
if (!user) {
  console.error("No owner user found in D1. Open https://ltd.ycz.me and complete first-time initialization.");
  process.exit(1);
}

const { hash, salt } = await hashPassword(newPassword);
const updateSql =
  `UPDATE users SET password_hash = '${hash}', salt = '${salt}', updated_at = ${Date.now()} ` +
  `WHERE id = '${user.id}';`;
runD1(updateSql);

// Invalidate existing sessions so the new password is required immediately
runD1(`DELETE FROM user_sessions WHERE user_id = '${user.id}';`);

console.log("Owner password reset successfully.");
console.log(`  Email   : ${user.email}`);
console.log(`  Name    : ${user.name}`);
console.log(`  Role    : ${user.role}`);
console.log(`  Password: ${newPassword}`);
console.log("Sign in at https://ltd.ycz.me (not o.ycz.me).");
