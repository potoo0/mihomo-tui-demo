import { execFileSync } from "node:child_process";

function git(...args) {
  try {
    return execFileSync("git", ["--no-optional-locks", ...args], {
      cwd: new URL("../", import.meta.url),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    // CI builds can supply metadata without a local checkout.
    return "";
  }
}

export function gitInfo() {
  const { WORKERS_CI, WORKERS_CI_BRANCH, WORKERS_CI_COMMIT_SHA } = process.env;
  const [commit, date, subject] = git("log", "-1", "--format=%H%n%cI%n%s").split("\n");
  const head = commit || git("rev-parse", "--verify", "HEAD");
  const ciSha = WORKERS_CI_COMMIT_SHA?.trim().toLowerCase();
  const validCiSha = /^[a-f0-9]{7,40}$/.test(ciSha ?? "");
  // Prefer the full checkout hash when CI only supplies its prefix.
  const sha = validCiSha && !head.startsWith(ciSha) ? ciSha : head;
  const branch = WORKERS_CI_BRANCH?.trim() || (sha === head ? git("branch", "--show-current") : "");
  const local = !WORKERS_CI && !WORKERS_CI_COMMIT_SHA && !WORKERS_CI_BRANCH;

  if (sha) {
    console.info(`[git] ${sha.slice(0, 7)} (${validCiSha ? "WORKERS_CI_COMMIT_SHA" : "git HEAD"})`);
  } else {
    const reason = ciSha ? "invalid" : "missing";
    console.warn(`[git] WORKERS_CI_COMMIT_SHA is ${reason} and git HEAD is unavailable. Showing repository link.`);
  }

  return {
    sha,
    branch,
    date: sha === head ? date : undefined,
    subject: sha === head ? subject : undefined,
    dirty: local && Boolean(sha) && Boolean(git("status", "--porcelain")),
  };
}
