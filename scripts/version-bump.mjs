import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const arg = process.argv.slice(2).find((a) => a !== "--");

if (arg !== "patch" && arg !== "minor") {
  console.error("Usage: npm run version:bump -- patch|minor");
  process.exit(1);
}

function readJson(relPath) {
  return JSON.parse(readFileSync(resolve(root, relPath), "utf8"));
}

function parseSemver(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(version ?? "").trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    raw: `${match[1]}.${match[2]}.${match[3]}`,
  };
}

function compareSemver(a, b) {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

function git(args) {
  try {
    return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

function replaceTopVersion(text, newVersion) {
  return text.replace(/("version"\s*:\s*)"[^"]+"/, `$1"${newVersion}"`);
}

function replaceLockVersions(text, newVersion) {
  let out = replaceTopVersion(text, newVersion);
  out = out.replace(
    /(""\s*:\s*\{\s*\n\s*"name"\s*:\s*"[^"]+",\s*\n\s*"version"\s*:\s*)"[^"]+"/,
    `$1"${newVersion}"`,
  );
  return out;
}

const pkg = readJson("package.json");
const localVer = parseSemver(pkg.version);
if (!localVer || localVer.major !== 2) {
  console.error(`Expected local version on 2.x.x, found: ${pkg.version}`);
  process.exit(1);
}

let base = localVer;
const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);
const refs = ["origin/dev", "origin/main"];
if (branch && branch !== "HEAD" && !refs.includes(`origin/${branch}`)) {
  refs.push(`origin/${branch}`);
}

for (const ref of refs) {
  const raw = git(["show", `${ref}:package.json`]);
  if (!raw) continue;
  try {
    const parsed = parseSemver(JSON.parse(raw).version);
    if (parsed && parsed.major === 2 && compareSemver(parsed, base) > 0) {
      base = parsed;
    }
  } catch {
    // Ignore malformed remote package.json
  }
}

const next =
  arg === "minor"
    ? `${base.major}.${base.minor + 1}.0`
    : `${base.major}.${base.minor}.${base.patch + 1}`;

const pkgRaw = readFileSync(resolve(root, "package.json"), "utf8");
const lockRaw = readFileSync(resolve(root, "package-lock.json"), "utf8");

writeFileSync(resolve(root, "package.json"), replaceTopVersion(pkgRaw, next), "utf8");
writeFileSync(resolve(root, "package-lock.json"), replaceLockVersions(lockRaw, next), "utf8");

console.log(`Bumped version: ${localVer.raw} (base ${base.raw}) -> ${next}`);
