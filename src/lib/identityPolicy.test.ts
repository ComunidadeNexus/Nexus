import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { formatCpf } from "./cpf";
import {
  IDENTITY_ATTEMPT_DAY_LIMIT,
  IDENTITY_ATTEMPT_HOUR_LIMIT,
  IDENTITY_MESSAGES,
  cpfFromRequestBody,
  decideAttemptAllowance,
  IDENTITY_HMAC_WRITE_CONFIRMATION,
  hmacSha256Hex,
  identityHashWritesEnabled,
  planCpfBind,
  readIdentityHmacSecrets,
} from "./identityPolicy";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

function officialDigit(digits: string): number {
  let weight = digits.length + 1;
  let sum = 0;
  for (const char of digits) {
    sum += Number(char) * weight;
    weight -= 1;
  }
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

function officialCpf(base9: string): string {
  const first = officialDigit(base9);
  const second = officialDigit(base9 + String(first));
  return base9 + String(first) + String(second);
}

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const userA = "user-a";
const userB = "user-b";
const hashA = "a".repeat(64);
const hashB = "b".repeat(64);
const hashPrevious = "c".repeat(64);

assert(
  planCpfBind({
    userId: userA,
    candidateHashes: [hashA],
    existingForUser: null,
    hashOwners: [],
  }) === "insert",
  "free number is recorded",
);
assert(
  planCpfBind({
    userId: userA,
    candidateHashes: [hashA, hashPrevious],
    existingForUser: { userId: userA, cpfHash: hashPrevious },
    hashOwners: [{ userId: userA, cpfHash: hashPrevious }],
  }) === "idempotent",
  "same account and previous key replays",
);
assert(
  planCpfBind({
    userId: userB,
    candidateHashes: [hashA],
    existingForUser: null,
    hashOwners: [{ userId: userA, cpfHash: hashA }],
  }) === "opaque_conflict",
  "other account is an opaque conflict",
);
assert(
  planCpfBind({
    userId: userA,
    candidateHashes: [hashB],
    existingForUser: { userId: userA, cpfHash: hashA },
    hashOwners: [],
  }) === "opaque_conflict",
  "second number on the same account conflicts",
);

assert(decideAttemptAllowance(4, 19) === "allow", "under both limits");
assert(decideAttemptAllowance(IDENTITY_ATTEMPT_HOUR_LIMIT, 0) === "limit", "hour limit");
assert(decideAttemptAllowance(0, IDENTITY_ATTEMPT_DAY_LIMIT) === "limit", "day limit");

const ignoredKey = readIdentityHmacSecrets({
  IDENTITY_HMAC_SECRET: "  ",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-must-not-be-hmac",
});
assert(
  ignoredKey.primary === null && ignoredKey.previous === null,
  "service role is not an HMAC key",
);
assert(
  identityHashWritesEnabled({
    IDENTITY_HMAC_SECRET: "dedicated-secret",
    SUPABASE_SERVICE_ROLE_KEY: "service-role-must-not-be-hmac",
  }) === false,
  "a dedicated secret alone does not enable hash writes",
);
assert(
  identityHashWritesEnabled({
    IDENTITY_HMAC_WRITE_MODE: IDENTITY_HMAC_WRITE_CONFIRMATION,
    IDENTITY_HMAC_SECRET: "dedicated-secret",
  }) === true,
  "writes require the exact confirmation and a dedicated secret",
);

const messages = Object.values(IDENTITY_MESSAGES).join("\n");
assert(!/j[aá] est[aá] vinculad/i.test(messages), "messages do not enumerate a link");
assert(!/outra conta/i.test(messages), "messages do not reveal another account");

assert(cpfFromRequestBody({ cpf: "111.111.111-11" }) === null, "repeated digits rejected");
const synthetic = officialCpf("123456789");
assert(
  cpfFromRequestBody({ cpf: formatCpf(synthetic) }) === synthetic,
  "formatted synthetic CPF accepted",
);

const migration = read("supabase/migrations/20261231235000_identity_attempt_limits.sql");
assert(migration.includes("digits_checked"), "new status added");
assert(!/UPDATE\s+public\.identity_verifications\b/i.test(migration), "rows are not rewritten");
assert(
  !/DELETE\s+FROM\s+public\.identity_verifications\b/i.test(migration),
  "rows are not deleted",
);
assert(migration.includes(`hour_count >= ${IDENTITY_ATTEMPT_HOUR_LIMIT}`), "hour limit matches");
assert(migration.includes(`day_count >= ${IDENTITY_ATTEMPT_DAY_LIMIT}`), "day limit matches");

const verifyFn = read("supabase/functions/verify-identity/index.ts");
assert(!verifyFn.includes("IDENTITY_API_URL"), "registry URL is ignored");
assert(verifyFn.includes("planCpfBind"), "conflict plan is shared");
assert(
  verifyFn.indexOf("IDENTITY_MESSAGES.unavailable") < verifyFn.indexOf("req.json"),
  "missing key fails before the CPF is read",
);
assert(
  verifyFn.indexOf("begin_identity_attempt") < verifyFn.indexOf("req.json"),
  "limiter runs before the CPF is read",
);
assert(!verifyFn.includes("já está vinculado"), "old enumeration copy is gone");
assert(!verifyFn.includes("outra conta"), "old enumeration copy is gone");
assert(
  !/IDENTITY_HMAC_SECRET[\s\S]{0,180}SERVICE_ROLE/.test(verifyFn),
  "HMAC does not fall back to service role",
);

const one = await hmacSha256Hex("dedicated-test-secret", "synthetic-payload");
const two = await hmacSha256Hex("dedicated-test-secret", "synthetic-payload");
assert(one === two, "hmac is stable");
assert(/^[0-9a-f]{64}$/.test(one), "hmac is hex");

console.log("identity policy tests passed");
