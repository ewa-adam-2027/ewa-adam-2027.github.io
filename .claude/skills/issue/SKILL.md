---
name: issue
description: Record a bug or change request for the wedding page as a Markdown issue file in issues/new/. Use when the user describes a problem, bug, wish or change to the site ("ISSUE: …", "add an issue", "I noticed that…", /issue), or asks to list issues (/issue list). Only records the issue – does not fix it (fixing is /resolve-issues).
---

# Record an issue

Issues are local Markdown files (git-ignored – the repo is public):

- `issues/new/` – every issue that is not finished (status `new`, `in-progress`, `in-review`, `awaiting-merge`, `blocked`)
- `issues/done/` – merged and finished issues

File name: `NNNN-short-english-slug.md` (e.g. `0001-refresh-after-qr-scan.md`). The template is
[template.md](template.md) next to this file.

## `/issue list` (or "show issues")

List every file in `issues/new/` and `issues/done/` as a table: ID, title, status, PR (from the
front matter). Nothing else.

## Recording a new issue

1. **Read the description.** The user usually gives a title, steps and an intent, often in short
   form. Keep their meaning; fix only obvious typos.

2. **Check what an engineer needs to reproduce and fix it.** Missing pieces that matter:
   - steps clear enough to reproduce,
   - the actual result vs. what they want (intent),
   - environment when it plausibly matters (phone model/OS, browser, *how* the QR was scanned –
     camera app, Google Lens, a QR app, Messenger/Instagram in-app browser), how often it happens.

   Ask with `AskUserQuestion` only about things that change the fix – at most 3 questions, each with
   concrete options plus "unknown / don't know". Don't ask what you can find out from the code or
   by testing. If the user doesn't know, record "unknown" and move on.

3. **Turn the intent into acceptance criteria** – short, checkable statements QA can verify. Keep
   the user's "maybe" ideas as options in *Intent* or *Notes*, not as hard requirements. Always keep
   the last criterion from the template (no data/key leak; smoke + leak checks pass). If an intent
   conflicts with the privacy model in `CLAUDE.md` (e.g. "show the address without the QR"), say so
   in *Notes* – the engineer must not silently weaken it.

4. **Add useful observations to *Notes*.** For example, what you already know from the code about
   where the problem probably is. Mark guesses as hypotheses. Don't investigate deeply – that's the
   engineer's job.

5. **Write the file.**
   - ID = highest existing number across `issues/new/` and `issues/done/` + 1, 4 digits.
   - Fill every `{{…}}` from the template. `created`/`updated` = today (YYYY-MM-DD).
     `status: new`, `attempts: 0`, empty `branch`/`pr`.
   - Write in English, quoting Polish UI texts exactly as on the site.
   - **Never** write the invitation key (anything after `#k=`); write `#k=<key>`. Real names/places are
     fine here (local file) but never copy them into anything that gets committed.

6. **Confirm briefly:** the path, the title, and the acceptance criteria in 2–4 lines, so the user
   can correct them. Mention that `/resolve-issues` will work on it. Do not start fixing.

If the user describes several issues at once, create one file per issue.
