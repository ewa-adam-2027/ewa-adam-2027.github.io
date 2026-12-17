---
name: resolve-issues
description: Work through open issues in issues/new/ – the issue-engineer agent fixes each one on its own branch, the issue-qa agent independently verifies it (up to 3 attempts), then a PR into develop is opened for the user to merge. Also syncs issues whose PRs were merged into issues/done/. Use when the user runs /resolve-issues, optionally with issue IDs (e.g. "/resolve-issues 0001 0003"), or asks to fix/resolve the collected issues.
---

# Resolve issues: engineer → QA → PR

You are the coordinator. You do the git/GitHub steps yourself; the **issue-engineer** agent changes
code, the **issue-qa** agent verifies. Read `CLAUDE.md` first (privacy model, Node PATH, git rules).

Rules that override everything else:
- Never merge a PR, push to `develop`, force-push, or change secrets/repo settings. The user merges.
- Never put the key or real invitation data into a commit, PR title/body or branch name.
- Issues are processed **one at a time** in the main working tree (agents share it).

## 0. Preflight

```bash
export PATH=$HOME/.local/share/node/bin:$PATH
git switch develop && git pull --ff-only
git status --porcelain        # must be empty (issues/ and .qa/ are git-ignored, so they don't count)
test -f config.json && test -f .wedding-key && gh auth status
```

Stop and tell the user if anything fails (dirty tree, missing `config.json`/`.wedding-key`, gh not
logged in). Don't stash or discard their changes.

## 1. Sync finished issues

For every issue in `issues/new/` with `status: awaiting-merge` and a `pr:` URL:
`gh pr view <pr> --json state,mergedAt`.
- merged → set `status: done`, update `updated:`, move the file to `issues/done/`.
- closed without merge → `status: blocked`, add a line to *Notes* ("PR closed without merging on …").
- open → leave it.

## 1a. Check the merged `develop`

Only if step 1 moved **at least one** issue to `done` (otherwise skip). PRs are tested one by one, but
merged together they can break each other (this happened with PRs #3–#5), so run every suite once on
the merged `develop` (you are on it after preflight):

```bash
cmp .wedding-key ~/.local/share/wedding-page/klucze/partia-1-2026-12.key   # frozen batch-1 key; silent output = identical
for s in smoke maps a11y compat keys qr leaks; do
  npm run -s qa:$s > /tmp/qa-$s.log 2>&1; echo "qa:$s exit $?"
done
```

- If `cmp` says the files differ, also run the suites with `WEDDING_KEY="$(cat <that file>)"` set (CLAUDE.md,
  "FROZEN"), never echoing it. Run the suites one after another – they share ports and `dist/`.
- Keep the output in the log files, not in the conversation. For a failing suite look only at the
  relevant lines of its log (`tail`, `grep -i fail`); never paste a key, a `#k=` address or real data.
- Report to the user in step 4: all green, or the list of failing suites with a one-line symptom each.
- **Never fix failures yourself** and don't start the engineer. The user decides whether to record an
  issue (`/issue`).

## 2. Pick issues

The IDs given by the user, otherwise every issue in `issues/new/` with `status: new`, in ID order.
Skip `blocked`/`awaiting-merge` unless the user named them explicitly. If nothing to do, report and stop.

## 3. For each issue

1. **Branch:** `git switch develop && git pull --ff-only && git switch -c fix/<id>-<slug>`.
   Set front matter `status: in-progress`, `branch: fix/<id>-<slug>`, `updated:` today.

2. **Engineer** (attempt N = 1, 2, 3; increment `attempts:` in the front matter):
   Start the agent with the Agent tool, `subagent_type: "issue-engineer"`, `run_in_background: false`.
   Prompt: the issue file path, the branch name, the attempt number, and – for attempts 2–3 – "QA
   rejected attempt N-1; its report is the last *QA reports* entry in the issue file; address every
   finding."
   The engineer replies with `STATUS: FIXED | NEEDS_USER | CANNOT_REPRODUCE`.
   - `NEEDS_USER` → set `status: blocked`, show the user the engineer's question (use
     `AskUserQuestion` if it's a clear choice), and continue with the next issue.
   - `CANNOT_REPRODUCE` with no commits → treat like `NEEDS_USER` (we need more info from the user).
   - `FIXED` → continue.

3. **QA:** set `status: in-review`. Start a **new** agent, `subagent_type: "issue-qa"`,
   `run_in_background: false`. Prompt: the issue file path, the branch name, base `develop`,
   attempt number. Do not pass on the engineer's reasoning – QA must judge independently from the
   issue, the diff and its own tests. It replies with `VERDICT: PASS | FAIL`.
   - `FAIL` and attempt < 3 → back to step 2 with attempt + 1 (same branch).
   - `FAIL` on attempt 3 → `status: blocked`; leave the branch local (don't push); report the QA
     findings to the user; next issue.
   - `PASS` → step 4.

4. **Pull request:**
   - Check the branch once more yourself: `git log develop..HEAD --format='%h %ae %s'` (only
     `noreply` addresses), `npm run -s qa:leaks`.
   - Write the PR body to a temp file and run `node scripts/qa/leak-check.mjs <that file>` before
     using it. The body (Polish, like the existing PRs): what was wrong and what changed (no real
     names/places/dates – say "nazwy miejsc", "dane gości" instead), how QA verified it, and a
     **"Do sprawdzenia na telefonie"** checklist copied from the QA report's manual checks. End with
     the PR attribution line from the system instructions, if any.
   - `git push -u origin fix/<id>-<slug>` and `gh pr create --base develop --title "<Polish title>" --body-file <file>`.
   - Front matter: `status: awaiting-merge`, `pr: <url>`, `updated:` today.

5. `git switch develop` before the next issue.

## 4. Report

A short table: issue, result (PR link / blocked + why / needs info), attempts. Then what the user
should do: review and merge the PRs (merging deploys the live site), the manual phone checks, and
answers needed for blocked issues, and – if step 1a ran – the result of the suites on `develop`. Run `/resolve-issues` again after merging to move issues to done.
