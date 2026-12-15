# Personal Prompt & Workflow Playbook Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and deploy Duy's personal online Prompts & Workflows website on GitHub Pages (`https://duy-pon7.github.io/prompt-playbook/`) styled after `cartoon-show-site.vercel.app` with vibrant orange (`#ff7a1a`) accents, paired with a zero-dependency Node CLI helper and a global Antigravity skill.

**Architecture:** Zero-build static site (`index.html`, `styles.css`, `app.js`) fetching `data/playbook.json` with cache-busting, served directly from `main` via GitHub Pages. A pure Node.js ESM CLI (`scripts/playbook.mjs`) validates schema, scans for accidental secrets, manages CRUD operations, and publishes via `git push`. A global Antigravity skill at `C:\Users\Duy\.agents\skills\personal-prompt-playbook\SKILL.md` enables any future chat to read and update the site.

**Tech Stack:** HTML5, CSS3, Vanilla JS (ESM), Node.js v22+ (`node:test`, `node:assert`, `node:http`), GitHub Pages, `gh` CLI.

**Spec:** `docs/superpowers/specs/2026-12-15-prompt-playbook-design.md`

## Global Constraints
- 100% free hosting on GitHub Pages (`Duy-Pon7/prompt-playbook`, public repo, no paid services, no login).
- Zero npm runtime dependencies; pure Node.js ESM (`>= 20`) and vanilla browser HTML/CSS/JS.
- Theme: Pure black `#000000`, panels `#111111` / `#181818` / `#131313`, 1px hairline `#2a2a2a`, primary accent **vibrant orange `#ff7a1a`** (hover `#ff9447`, ink `#1a0a00`) — NO yellow (`#f5d542`).
- Typography: `Montserrat` (700/800) + `Manrope` (400–800) with Vietnamese diacritics support.
- Read-only browser UI (view, search, filter, expand/collapse, copy prompt/example/link); zero edit/delete UI on web.
- XSS-safe DOM rendering (`textContent`, validated URLs only: `https://`, `http://`, `#`, `./assets/`).
- Global skill installed at verified path `C:\Users\Duy\.agents\skills\personal-prompt-playbook\SKILL.md`.

## Review Focus
- Vietnamese diacritics in titles (e.g., `"Đọc & Lưu Cách Làm Tiếng Việt"`) must slugify cleanly to ASCII kebab-case IDs (`doc-luu-cach-lam-tieng-viet`) and deduplicate when colliding (`-2`, `-3`).
- Malicious URLs (`javascript:alert(1)`, `data:text/html,...`) in `tools[].url`, `prompts[].actionLink.url`, or `images[].src` must be rejected by both `playbook.mjs` validation and `app.js` rendering.
- High-confidence secret tokens (`ghp_...`, `sk-...`, `AIza...`, `AKIA...`, private keys) must fail validation unless `--allow-secrets` is passed, while ordinary prompt words like `API_KEY` or `your_token_here` must pass cleanly.
- Prompts shorter than `290px` must NOT display an unnecessary "Xem toàn bộ prompt" expand button, while long prompts must clamp to `290px` with fade gradient and expand/collapse cleanly.
- Search and filter combinations (query + type + category) must dynamically re-index visible segments (`01`, `02`, ...) and rebuild both desktop sticky TOC and mobile horizontal pills, showing a clean empty state with reset button when 0 matches.

---

### Task 1: Core Data Library, Validator, Secret Scanner & CLI (`scripts/playbook-core.mjs`, `scripts/playbook.mjs`)
**Files:**
- Create: `scripts/playbook-core.mjs`
- Create: `scripts/playbook.mjs`
- Create: `tests/playbook.test.mjs`
- Create: `package.json` (`type: "module"`, `test` & `dev` scripts only, 0 dependencies)

**Interfaces:**
- Produces from `scripts/playbook-core.mjs`:
  - `slugifyVietnamese(text: string): string`
  - `isSafeUrl(url: string, options?: { allowRelativeAssets?: boolean }): boolean`
  - `scanSecrets(data: unknown): Array<{ path: string, rule: string }>`
  - `validatePlaybook(data: unknown, options?: { allowSecrets?: boolean }): { valid: boolean, errors: string[], secretMatches: Array<{ path: string, rule: string }> }`
  - `addEntry(playbook: object, rawEntry: object, options?: { nowDate?: string, allowSecrets?: boolean }): { playbook: object, entry: object }`
  - `updateEntry(playbook: object, id: string, patch: object, options?: { nowDate?: string, allowSecrets?: boolean }): { playbook: object, entry: object }`
  - `deleteEntry(playbook: object, id: string): { playbook: object, removed: object }`
  - `filterEntries(entries: object[], filters?: { type?: string, category?: string, tag?: string, query?: string }): object[]`
- Produces CLI `scripts/playbook.mjs` commands: `list`, `get <id>`, `add`, `update <id>`, `delete <id>`, `validate`, `publish [message]`.

- [ ] **Step 1:** Write failing unit tests in `tests/playbook.test.mjs` covering slugification (Vietnamese `đ/Đ`, accents, collision dedup), URL safety, secret scanner (true positives & benign false-positive checks + `--allow-secrets`), schema validation (missing prompts+steps, invalid `actionLink`, `example`, `images`), CRUD (`add`, `update`, `delete`), and filtering.
- [ ] **Step 2:** Run `node --test tests/playbook.test.mjs` and confirm FAIL.
- [ ] **Step 3:** Implement `scripts/playbook-core.mjs` and `scripts/playbook.mjs` (supporting `--file`, `--stdin`, `--data`, `--json`, `--allow-secrets`, and `publish` with `git pull --rebase`, `git add`, `git commit`, `git push`).
- [ ] **Step 4:** Run `node --test tests/playbook.test.mjs` and verify all tests PASS.
- [ ] **Step 5:** Commit Task 1.

---

### Task 2: Starter Data & Orange Dark-Mode Web UI (`data/playbook.json`, `index.html`, `styles.css`, `app.js`, `scripts/dev.mjs`)
**Files:**
- Create: `.nojekyll`, `.gitignore`
- Create: `data/playbook.json` (3 helpful Vietnamese starter entries covering both `workflow` and `prompt`, including how to use Antigravity with this site, a long collapsible prompt, an `example` block, and an `actionLink`)
- Create: `index.html`
- Create: `styles.css` (exact `cartoon-show-site` layout & proportions, with `#ff7a1a` vibrant orange accent replacing yellow everywhere)
- Create: `app.js` (fetch with `cache: 'no-store'`, XSS-safe DOM builders, search + type/category filter, dynamic `01`/`02` numbering, sticky TOC + scroll-spy + mobile pill bar, copy prompt/example/anchor + toast, dynamic `290px` collapse detection via `scrollHeight`)
- Create: `scripts/dev.mjs` (zero-dep Node HTTP static server on localhost)

**Interfaces:**
- Consumes `data/playbook.json` schema validated by `scripts/playbook.mjs validate`.

- [ ] **Step 1:** Create `.nojekyll`, `.gitignore`, and starter `data/playbook.json`; validate via `node scripts/playbook.mjs validate`.
- [ ] **Step 2:** Create `index.html`, `styles.css`, `app.js`, and `scripts/dev.mjs`.
- [ ] **Step 3:** Verify `node scripts/playbook.mjs validate`, `node scripts/playbook.mjs list`, and `node --test tests/playbook.test.mjs` all pass.
- [ ] **Step 4:** Commit Task 2.

---

### Task 3: Publish to GitHub & Activate GitHub Pages
**Files:** None (remote repo + Pages config)

- [ ] **Step 1:** Create public repo `Duy-Pon7/prompt-playbook` via `gh repo create Duy-Pon7/prompt-playbook --public --source . --remote origin --push`.
- [ ] **Step 2:** Enable GitHub Pages from `main` branch root (`/`) via `gh api -X POST repos/Duy-Pon7/prompt-playbook/pages -f source[branch]=main -f source[path]=/`.
- [ ] **Step 3:** Wait/check GitHub Pages build status until `https://duy-pon7.github.io/prompt-playbook/` is live.

---

### Task 4: Install Global Antigravity Skill & End-to-End Verification
**Files:**
- Create: `C:\Users\Duy\.agents\skills\personal-prompt-playbook\SKILL.md`

- [ ] **Step 1:** Write `C:\Users\Duy\.agents\skills\personal-prompt-playbook\SKILL.md` with clear Vietnamese & English triggers, exact repo path, live URL, `playbook.mjs` usage (`list`, `get`, `add`, `update`, `delete`, `validate`, `publish`), full JSON schema examples, and public-repo secret safety rules.
- [ ] **Step 2:** Run full test suite (`node --test tests/playbook.test.mjs`) and CLI smoke tests (`list`, `get`, `validate`).
- [ ] **Step 3:** Open the **live** URL `https://duy-pon7.github.io/prompt-playbook/` in the `browser` subagent on desktop (`1440x900`) and mobile (`390x844`) to visually inspect the orange dark-mode theme, verify zero console/network errors, test search/filter, test `Copy prompt` + toast, test `Xem toàn bộ prompt` expand/collapse, and verify sticky TOC & mobile pills.
