# Wedding page – notes for Claude

Digital wedding invitation (React + Vite) opened from a QR code on the paper invitation.
Live: https://ewa-adam-2027.github.io/ (repo `ewa-adam-2027/ewa-adam-2027.github.io`, **public**).
UI text, comments and commit messages are in Polish.

## Environment

- Node is not on the system PATH. Before any `npm`/`node`/`npx` command run:
  `export PATH=$HOME/.local/share/node/bin:$PATH`
- Build: `npm run build` (runs `npm run encrypt` first). Dev server: `npm run dev`.
- QA tools (Playwright, Chromium; WebKit needs `libavif16` installed on the host):
  - `npm run qa:smoke` – build + browser regression tests on desktop/Android/iPhone profiles, screenshots.
  - `npm run qa:maps` – build + Google Maps navigation buttons on the venue cards (destination, mobile/desktop
    label, new tab) and returning to the invitation (closing the Maps tab, Back, tab reloaded after discard),
    with working/blocked/non-persistent storage; Google requests are stubbed.
  - `npm run link -- "<etykieta>"` – osobisty link gościa (własny klucz, `.wedding-links.json` / sekret `WEDDING_LINKS`); `--list`, `--revoke`.
    Testy: część „linki” w `qa:keys`.
  - `npm run qa:leaks` – checks `dist/` and all git-tracked files for real invitation data or the key.
  - `npm run qa:a11y` – build + accessibility: axe-core (WCAG 2.1 AA, no serious/critical), text contrast
    incl. gold gradients, headings/link names/hidden ornaments, 200% text and 200% zoom on phones (nothing
    cut off/overlapping, no sideways scroll), keyboard focus, reduced motion. Desktop, Pixel 7, 360 px
    Android, Firefox 360 px, iPhone 15; axe details with real text go to the output dir only.
  - Ad-hoc Playwright scripts go in `.qa/<issue-id>/` (git-ignored, resolves `node_modules`).
  - `npm run qa:compat` – build + old-browser fallback message (no WebCrypto, unparsable bundle, missing
    APIs) and a syntax check of the built bundle against `build.target` (minimum versions: README).
  - `npm run qa:qr` – QR code with temporary keys: grid size (≤ 33×33 for a 16-byte key), quiet zone,
    colours, no key in the output, and decoding after a simulated 3 cm print (dpi, blur, noise; jsQR).
    `-- --real` also checks the real key without printing it.
  - `npm run qa:keys` – run for every change: opens the site with the real batch-1 key from the frozen copy
    and checks the multi-key tooling. New QR codes = `--new-key --batch <name>`, never `--new-key --force`.
  - Browser profiles are shared in `scripts/qa/profiles.mjs` (use them in new QA scripts): desktop Chrome,
    Pixel 7, Samsung Internet (UA), Firefox Android (Gecko; `npx playwright install firefox`), old small
    phone (Chrome 88 UA, 320 px), iPhone 15.

## Privacy model – never break it

- Real data (names, date, places, phones, e-mails) lives only in `config.json` (git-ignored) and the
  GitHub secret `WEDDING_CONFIG`. `config.example.json` holds placeholders only.
- The build encrypts it (AES-GCM) into `public/zaproszenie.enc`; the key is in `.wedding-key`
  (git-ignored) and secret `WEDDING_KEY`, and reaches guests via the QR link `…/#k=<key>`.
  Since 2026-12-16 the key is 16 bytes (AES-128) for a less dense QR code (33×33); 32-byte keys are
  still accepted.
- Never commit, print, or paste the key or real data into tracked files, commit messages, PR text or
  issue files – write `#k=<key>` instead. Never put real data in source code (it would be public).
- Never regenerate the key (`--new-key`) unless the user explicitly asks: it invalidates every printed
  QR code. Rotation steps are in the README.

## FROZEN since 2026-12-16 – printed invitations depend on it

Invitations with the QR code were handed out on 2026-12-16 ("partia 1 – grudzień 2026"). Until after
the wedding, these must **never change**, whatever an issue asks for:

- the address `https://ewa-adam-2027.github.io/` (no repo/org rename, no custom domain, no move),
- the link format `…/#k=<key>` (fragment parameter `k`, base64url key),
- the batch-1 key: a read-only copy is outside the repo in
  `~/.local/share/wedding-page/klucze/partia-1-2026-12.key`. Never modify or delete it, never print it.
  It must stay among the accepted keys (it is `.wedding-key` / secret `WEDDING_KEY` today; if more keys
  are added later – issues 0008/0009 – it must remain one of them).
- Every change must still open the site with the batch-1 key: run the QA suites with it (today
  `.wedding-key` is that key – check with `cmp .wedding-key ~/.local/share/wedding-page/klucze/partia-1-2026-12.key`;
  if they ever differ, test with `WEDDING_KEY="$(cat <that file>)"` as well).
- If a task seems to require changing any of this, stop and ask the user (engineer: `NEEDS_USER`).
- Do not change GitHub secrets, Pages settings, rulesets or other repo settings unless the user asks.

## Git workflow

- `develop` is the default branch; **every push/merge to `develop` deploys the live site**.
- Work on a branch, open a PR into `develop`; the user merges. Never push to `develop` directly,
  never force-push, never merge PRs unless the user explicitly asks.
- Commits use the private address already set in the local git config (`…@users.noreply.github.com`).

## Issues

Local issue tracker in `issues/` (git-ignored): `issues/new/` (open, any status) and `issues/done/`.
- `/issue` – record an issue the user describes (skill `.claude/skills/issue`).
- `/resolve-issues` – engineer agent fixes, QA agent verifies, PR for the user to merge
  (skill `.claude/skills/resolve-issues`, agents in `.claude/agents/`).
