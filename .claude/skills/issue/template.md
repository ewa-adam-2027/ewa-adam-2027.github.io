---
id: "{{ID}}"
title: "{{TITLE}}"
status: new            # new | in-progress | in-review | awaiting-merge | blocked | done
created: {{DATE}}
updated: {{DATE}}
attempts: 0
branch:
pr:
---

# {{ID}} – {{TITLE}}

## Problem

{{One or two sentences: what goes wrong, for whom.}}

## Steps to reproduce

1. {{step}}

## Actual result

{{What the user sees now.}}

## Intent

{{What the user wants – their words, lightly cleaned up. Include any "maybe" ideas as options, not requirements.}}

## Acceptance criteria

- [ ] {{Checkable outcome derived from the intent. QA verifies each one.}}
- [ ] No private invitation data or key becomes public; `npm run qa:smoke` and `npm run qa:leaks` pass.

## Environment

- Device / OS: {{e.g. Android 14, Samsung S23 – or "unknown"}}
- Browser / how opened: {{e.g. camera app → Chrome; QR app in-app browser – or "unknown"}}
- Frequency: {{always / sometimes / once – or "unknown"}}

## Notes

{{Observations, hypotheses, links. Never the key: write `#k=<key>`.}}

---

## Engineer log

<!-- issue-engineer appends one "### Attempt N – YYYY-MM-DD" entry per attempt -->

## QA reports

<!-- issue-qa appends one "### QA N – YYYY-MM-DD – PASS|FAIL" entry per review -->
