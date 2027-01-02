import { execFileSync } from "node:child_process";

function git(...args) {
  try {
    return execFileSync("git", ["--no-optional-locks", ...args], {
      cwd: new URL("../", import.meta.url),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    // Workers Builds supplies the commit and branch even without a local checkout.
    return "";
  }
}

export function gitInfo() {
  const { WORKERS_CI, WORKERS_CI_BRANCH, WORKERS_CI_COMMIT_SHA } = process.env;
  const [head, date, subject] = git("log", "-1", "--format=%H%n%cI%n%s").split("\n");
  const sha = WORKERS_CI_COMMIT_SHA || head;
  if (!/^[a-f0-9]{40}$/i.test(sha)) return null;

  const local = !WORKERS_CI && !WORKERS_CI_COMMIT_SHA && !WORKERS_CI_BRANCH;
  return {
    sha,
    branch: WORKERS_CI_BRANCH || (sha === head ? git("branch", "--show-current") : ""),
    date: sha === head ? date : undefined,
    subject: sha === head ? subject : undefined,
    dirty: local && Boolean(git("status", "--porcelain")),
  };
}
