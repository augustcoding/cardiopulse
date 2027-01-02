# CardioPulse — Offline Clinical Reasoning Game

CardioPulse is a 100 % offline-first Android learning game built with **React Native + Expo (SDK 58, Expo Router, TypeScript strict)**.
It combines fast 2–3 minute peer-reviewed clinical cases, diagnostic stewardship scoring, interactive medical imaging, spaced-repetition
flashcards, MCQs, custom study modules, XP, coins, ranks, trophies, an offline weekly league, and **Pulse Consult** (on-demand
verified-source clinical Q&A and active-case coaching) — with original branding, original UI, and peer-reviewed case content. No backend,
no login, no ads, and zero background network calls.

The full build specification lives in [`SPEC.md`](./SPEC.md).

## What is inside

- **Home** — rank badge, streak + freezes, XP/coins, daily goal ring, Quick Practice, Clinical Mode (random unsolved case),
  Mastery Mode (specialty × condition grid with mastery bars) and recently played cases.
- **Mastery** — searchable case bank filtered by specialty, difficulty tier and status (not attempted / mastered / needs review).
- **Case Player** (`/case/[id]`) — 5-step engine with zero answer-clueing options:
  1. Patient Brief with structured vitals (abnormal highlighted), exam findings and a collapsible **Mentor Insight**.
  2. Order Investigations with live results, diagnostic-stewardship scoring, and **interactive clinical imaging** (offline-bundled open-license **X-Rays, 12-lead ECGs, CTs, ultrasounds, echocardiograms & endoscopy** inside a dark zoomable lightbox where the official report stays hidden until you tap **Reveal Official Report** so you interpret the film first).
  3. Diagnosis (primary differential + optional comorbidities/secondary findings — neutral labels only, no hint leaks).
  4. Management (multi-select neutral EMR orders, including contraindicated traps; thresholds and guidelines appear in Review).
  5. Score & Structured Learning Summary: animated 0–100 score, XP/coins, trophy toasts, tabbed Explanation (per-test and
     per-action feedback), Key Learning Points, Common Pitfalls (both bookmarkable), Flashcards, MCQs with rationale and a
     **Follow-Up Visit** button where a Part 2 exists.
  Both a persistent **Patient Chart** bottom sheet and the **Pulse Consult** companion drawer follow you across all 5 steps.
- **Learn** — flashcards with local spaced repetition (`Again` / `Good` / `Easy`, due filter, specialty filter), MCQ drill mode
  with accuracy tracking, a **Create Your Own Module** builder (quick picks: missed cases, not attempted, specialties; or
  hand-pick) with playable playlists, and saved Pearls (bookmarked key points and pitfalls).
- **Pulse Consult (Verified-Source Medical Chatbot & Active-Case Companion)** — available both as a dedicated **Consult** tab
  and as a persistent **Consult** button beside **Chart** inside every clinical case. Ask clinical questions, look up unfamiliar
  medical terms, or brainstorm differentials grounded strictly in peer-reviewed **PubMed / Europe PMC** literature (preprints excluded)
  and CardioPulse's verified guideline bank, with clickable inline citations (`[1]`), expandable Source/PMID detail sheets with direct
  PubMed links, free zero-key **Verified Evidence Mode**, and optional on-device BYOK RAG synthesis (Google Gemini, Groq, OpenAI,
  OpenRouter, or custom endpoint) featuring a searchable **Model Dropdown Picker** with on-demand **Fetch live models**. Inside active
  cases (Steps 1–4), **No-Spoiler Tutor** mode hides un-ordered tests, unrevealed image reports, diagnoses, and pitfalls; at Step 5 it
  switches to full **Case Debrief** mode.
- **Profile & Progress** — medical rank ladder (Intern → Junior Resident → Senior Resident → Registrar → Specialist →
  Super Specialist), 20 trophies, offline weekly league (14 deterministic simulated peers, promotion/demotion, coin rewards),
  Coin Shop (Streak Freezes and cosmetic badges), **GitHub Updates & Sync** (on-demand check for newer Android APK releases
  and remote `cases-feed/*.json` cases), **Case Bank Manager** (import validated JSON cases at runtime), settings
  (system/light/dark theme, haptics, daily goal, reset).

### Seed content

20 original, peer-reviewed clinical cases across all 8 specialties and all 3 difficulty tiers (Intern, Resident, Attending), plus 6 playable follow-up visits (26 built-in cases total; 29 total audited including `exampleCase.ts` and 2 starter `cases-feed/` JSON cases), grounded in NEJM landmark trials and international clinical guidelines:

| Case | Specialty | Difficulty | Follow-up |
| --- | --- | --- | --- |
| Crushing Chest Pain at Rest (anterior STEMI) | Cardiology | Resident | Ventricular septal rupture on day 4 |
| Breathless in Bed at Night (decompensated heart failure) | Cardiology | Resident | — |
| Tearing Pain Between the Shoulder Blades (Stanford Type A aortic dissection — 2022 ACC/AHA) | Cardiology | Attending | — |
| Fever, Rusty Sputum and Right-Sided Chest Pain (CAP) | Pulmonology | Intern | Empyema thoracis |
| Can't Speak in Full Sentences (status asthmaticus) | Pulmonology | Resident | — |
| Sudden Collapse After a Long-Haul Flight (high-risk PE — 2019 ESC / NEJM 2022) | Pulmonology | Attending | — |
| Vomiting and Deep Rapid Breathing (DKA) | Endocrinology | Resident | SGLT2-inhibitor euglycemic DKA |
| Shock That Ignores Fluids and Pressors (adrenal crisis — NEJM 2019) | Endocrinology | Attending | — |
| Vomiting Blood in a Patient with Cirrhosis (variceal bleed) | Gastroenterology | Resident | — |
| Epigastric Pain Boring Through to the Back (gallstone pancreatitis — NEJM WATERFALL 2022 / ACG 2024) | Gastroenterology | Intern | — |
| Fever, Jaundice and Confusion (ascending cholangitis — Tokyo Guidelines TG18) | Gastroenterology | Resident | — |
| Five Days of Fever, Now Vomiting (dengue with warning signs) | Infectious Disease | Resident | Dengue shock syndrome |
| Shaking Chills, Flank Pain and Falling Pressure (obstructive urosepsis — SSC 2021) | Infectious Disease | Intern | — |
| Fever, Headache and a Rash That Doesn't Fade (meningococcal meningitis) | Neurology | Resident | — |
| Sudden Right-Sided Weakness and Slurred Speech (acute LVO stroke — AHA/ASA & NEJM) | Neurology | Resident | — |
| Twelve Minutes of Unrelenting Convulsions (status epilepticus — NEJM ESETT 2019 / AES) | Neurology | Attending | — |
| Fever, Agitation and a Racing Irregular Pulse (thyroid storm) | Emergency | Resident | Carbimazole agranulocytosis |
| Hives, Wheeze and Dizziness After Dinner (severe anaphylaxis — WAO 2020) | Emergency | Intern | — |
| Pain That Moved to the Right Side (appendicitis) | Surgery | Intern | Post-appendectomy pelvic abscess |
| Pain Far Worse Than the Skin Looks (necrotising fasciitis — NEJM 2017 / IDSA) | Surgery | Attending | — |

*(Plus `stemi-vsd`, `cap-empyema`, `dka-euglycemic`, `dengue-shock`, `thyroid-storm-agranulocytosis`, and `appendicitis-abscess` — 6 playable follow-ups total.)*

Each root case includes 7–10 investigations spanning essential / helpful / unnecessary / harmful tiers, ≥ 5 differentials, comorbidities, management options, evidence-based explanation, key points, pitfalls, 3 flashcards and 3 MCQs. Follow-ups have 8–10 investigations, 3 flashcards and 2 MCQs.

## Download Android APK & In-App Updates

Push to `main` (or push a version tag like `v1.1.0`) or manually trigger the **Build Android APK** GitHub Actions workflow to build a persistently signed Android release `.apk` on GitHub Actions and publish it to **GitHub Releases**.

Once installed on your Android device:
- **Check for newer app versions inside the app**: open **Profile → GitHub Updates & Sync → Check Updates & New Cases**. If a newer release exists on GitHub Releases, tap **Download APK** to download and install the update right over the existing app without losing your progress.
- **Import new cases from GitHub without rebuilding the app**: drop any valid `.json` case file into [`cases-feed/`](./cases-feed/README.md) on GitHub and push to `main`. On your phone, tap **Check Updates & New Cases** and then **Import New Cases** — the app scans `cases-feed/`, skips already-installed IDs, validates new cases, and adds them directly to Mastery Mode and Clinical Mode.

The app remains **100% offline by default** — zero background network requests are ever made; GitHub is only contacted when you explicitly tap the check button.

## Exact commands

```bash
# 1. Install dependencies (Node 20+)
npm install

# 2. Verify: types, lint, pure-logic self-test (7,800+ assertions)
npm run verify

# 3. Preview in Expo Go on Android (scan the QR code with Expo Go)
npx expo start --go
#    or: npm start

# 4. Verify the production Android bundle compiles
npx expo export --platform android

# 5. Build a standalone Android APK in the cloud with EAS Build
npx eas-cli@latest login                    # free Expo account (one time)
npx eas-cli@latest build:configure          # links the project, writes extra.eas.projectId (one time)
npx eas-cli@latest build -p android --profile preview        # installable .apk (internal distribution)
#    other profiles: --profile production-apk (APK)  |  --profile production (AAB for Google Play)
```

Everything works in Expo Go (SDK 58) — no development build is required. The APK is fully offline: no internet permission is
requested beyond Expo's defaults and the app never makes network calls.

### Optional: regenerate the original icon/splash artwork

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/generate-assets.ps1
```

Draws `assets/images/icon.png`, `android-icon-foreground.png`, `splash-icon.png` and `favicon.png` from pure geometry
(heart + ECG pulse in the CardioPulse palette) with `System.Drawing`.

## Adding your own cases without rebuilding

Profile → **Case Bank Manager** → **Load Example** → edit → **Import JSON** (or paste your own JSON and tap Import JSON).
A JSON array of `ClinicalCase` objects (or a single case) is validated field-by-field; errors are shown with paths such as
`cases[0].investigations[2].value: must be one of essential | helpful | unnecessary | harmful`. Imported cases are stored
locally, appear in Mastery Mode and the module builder, and may include an optional nested `"followUp"` case.
The full schema is documented in `SPEC.md` §3 and §13, and `src/data/exampleCase.ts` is a complete valid example.

## Project structure (short)

```
src/app/            Expo Router routes (tabs + case/[id] + module/[id])
src/components/     UI primitives, case player steps, learn/ and profile/ feature components
src/data/           seedCases.ts (+ cases/*.ts), specialties, trophies, shop, exampleCase
src/engine/         pure logic: scoring, streaks, ranks, spacedRepetition, league, trophies, caseValidator, selection, githubSync
cases-feed/         remote GitHub case feed (.json files synced on demand from inside the app)
src/store/          persisted Zustand store (AsyncStorage)
src/theme/          design tokens + ThemeProvider
src/types/          strict schema + progress types
scripts/            selftest.ts (engine tests), generate-assets.ps1
```

## Verification status

- `npx tsc --noEmit` — passes (strict, zero `any`).
- `npx eslint .` — passes (0 errors, 0 warnings).
- `npm run test:engines` — **7,800+ assertions pass** (schema, validator, scoring, rewards, streaks, ranks, SRS, league, trophies, GitHub sync, Pulse Consult RAG & live models, clinical images, zero answer-clueing audit across all 29 cases, active-case anti-spoiler checks, and brand-hygiene guard).
- `npx expo export --platform android` — Hermes bundle compiles cleanly.
- GitHub Actions **Build Android APK** workflow builds and publishes persistently signed release APKs directly to GitHub Releases.
