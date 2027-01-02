import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();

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

const pkg = readJson("package.json");
const lock = readJson("package-lock.json");

const current = parseSemver(pkg.version);
if (!current) {
  console.error(`Invalid package.json version: ${pkg.version}`);
  process.exit(1);
}

if (current.major !== 2) {
  console.error(`Version major must stay on 2.x.x (found ${current.raw}).`);
  process.exit(1);
}

const lockTop = lock.version;
const lockRoot = lock.packages?.[""]?.version;
if (lockTop !== current.raw || lockRoot !== current.raw) {
  console.error(
    `Version mismatch: package.json=${current.raw}, package-lock.json version=${lockTop}, packages[""].version=${lockRoot}`,
  );
  process.exit(1);
}

const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);
const remoteRefs = ["origin/dev", "origin/main"];
if (branch && branch !== "HEAD") {
  const tracking = `origin/${branch}`;
  if (!remoteRefs.includes(tracking)) remoteRefs.push(tracking);
}

let highestRemote = null;
let highestRemoteRef = "";
for (const ref of remoteRefs) {
  const rawJson = git(["show", `${ref}:package.json`]);
  if (!rawJson) continue;
  try {
    const parsed = parseSemver(JSON.parse(rawJson).version);
    if (parsed && (!highestRemote || compareSemver(parsed, highestRemote) > 0)) {
      highestRemote = parsed;
      highestRemoteRef = ref;
    }
  } catch {
    // Ignore malformed remote package.json
  }
}

if (highestRemote && compareSemver(current, highestRemote) < 0) {
  console.error(
    `Current version ${current.raw} is lower than ${highestRemoteRef} (${highestRemote.raw}). Never downgrade.`,
  );
  process.exit(1);
}

if (branch && branch !== "HEAD") {
  const originBranch = `origin/${branch}`;
  const originExists = git(["rev-parse", "--verify", originBranch]);
  if (originExists) {
    const aheadCount = Number(git(["rev-list", "--count", `${originBranch}..HEAD`]) || "0");
    if (aheadCount > 0) {
      const originJson = git(["show", `${originBranch}:package.json`]);
      const originVer = originJson ? parseSemver(JSON.parse(originJson).version) : null;
      if (originVer && compareSemver(current, originVer) <= 0) {
        console.error(
          `Branch ${branch} has ${aheadCount} unpushed commit(s) vs ${originBranch}, but version (${current.raw}) is not higher than ${originBranch} (${originVer.raw}). Run: npm run version:bump -- patch|minor`,
        );
        process.exit(1);
      }
      if (highestRemote && compareSemver(current, highestRemote) <= 0) {
        console.error(
          `Branch ${branch} has unpushed commits, and version (${current.raw}) must exceed highest remote (${highestRemoteRef}: ${highestRemote.raw}).`,
        );
        process.exit(1);
      }
    }
  }
}

console.log(
  `version:check OK — ${current.raw} (lockfile synced${highestRemote ? `, highest remote ${highestRemoteRef}=${highestRemote.raw}` : ""})`,
);
