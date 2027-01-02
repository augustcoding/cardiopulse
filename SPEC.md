# CardioPulse — Build Specification

CardioPulse is a 100 % offline-first clinical reasoning game for Android (React Native + Expo, TypeScript strict).
It combines fast 2–3 minute peer-reviewed clinical cases, diagnostic stewardship scoring, interactive clinical imaging,
spaced-repetition flashcards, MCQs, ranks, trophies, an offline weekly league, and **Pulse Consult** (verified-source
PubMed / Europe PMC medical Q&A and active-case No-Spoiler Tutor) — with original branding, original UI, and peer-reviewed
case content. No backend, no login, no ads, and zero background network calls.

## 1. Stack

| Concern | Choice |
| --- | --- |
| Framework | Expo SDK 58 (`expo ~58.1.5`), React Native 0.88, React 19.3, Expo Router (file routes in `src/app/`) |
| Language | TypeScript strict (`strict`, `noUncheckedIndexedAccess`), zero `any` |
| State | Zustand 5 + `persist` middleware with `@react-native-async-storage/async-storage` |
| Icons / Haptics | `@expo/vector-icons` (Ionicons, MaterialCommunityIcons), `expo-haptics` |
| Clipboard | `expo-clipboard` (Case Bank Manager paste/copy helpers) |
| Graphics | `react-native-svg` (daily-goal ring, score ring — included in Expo Go) |
| Fonts | System font (no custom font loading — faster cold start) |
| Test tooling | `tsx` dev dependency for `scripts/selftest.ts`; `eslint-config-expo` flat config (`eslint.config.js`) |

## 2. Directory map

```
src/
  app/                         Expo Router routes
    _layout.tsx                Root Stack + theme provider + hydration gate + clock sync
    (tabs)/_layout.tsx         5 bottom tabs: Home, Mastery, Learn, Consult, Profile
    (tabs)/index.tsx           Home dashboard (Clinical Mode, Mastery grid, goal ring, streak/XP/coins)
    (tabs)/mastery.tsx         Mastery Mode case browser (specialty, difficulty, status, search)
    (tabs)/learn.tsx           Flashcards, MCQ Practice, Modules, Saved Pearls
    (tabs)/consult.tsx         Pulse Consult verified-source medical chatbot tab
    (tabs)/profile.tsx         Ranks, trophies, weekly league, coin shop, GitHub sync, JSON case importer, settings
    case/[id].tsx              The 5-step Case Player with persistent Patient Chart + Pulse Consult companion
    module/[id].tsx            Custom module playlist player
  components/                  Reusable UI (ui/) and feature components (case/, consult/, learn/, profile/)
    case/ClinicalImageViewer.tsx   Interpret-first dark zoomable lightbox viewer (X-Ray, ECG, CT, US, Echo, Endoscopy)
    case/CaseConsultDrawer.tsx     Persistent in-window Pulse Consult overlay drawer across all 5 steps
  data/
    seedCases.ts               Assembles the 20 seed root cases (+ 6 follow-ups); flatten helpers
    seedImages.ts              Maps seed investigation IDs to bundled open-license clinical images
    clinicalImageManifest.ts   Pure Node-safe key → filename manifest for self-tests
    clinicalImages.ts          Metro static require() map for offline-bundled clinical images
    cases/*.ts                 One module per clinical case (content, rationale, follow-up visit)
    specialties.ts             Specialty + difficulty metadata (icons, colours, taglines)
    trophies.ts                20 trophy definitions
    shop.ts                    Coin Shop cosmetics
    exampleCase.ts             Valid template case (Acute gout flare) for the importer
  engine/                      Pure, dependency-free logic (unit-testable outside React Native)
    scoring.ts                 Investigation stewardship (30) + diagnosis (40) + management (30)
    streaks.ts                 Day streaks, automatic streak-freeze consumption
    ranks.ts                   Intern → Super Specialist ladder (XP + trophy gates)
    spacedRepetition.ts        Local SRS scheduler (Again / Good / Easy)
    league.ts                  Deterministic offline weekly league (14 simulated peers)
    trophies.ts                Trophy unlock rules
    caseValidator.ts           JSON import schema validation with path-prefixed errors
    githubSync.ts              On-demand GitHub Releases updater & cases-feed/ sync
    caseConsult.ts             Spoiler-safe active-case & review-mode context builder
    medicalEvidence.ts         Europe PMC + NCBI PubMed verified literature retrieval
    medicalChat.ts             BYOK LLM synthesis, model presets, live /models fetch & citation guard
  store/useAppStore.ts         Persisted Zustand store (all state + actions)
  theme/tokens.ts              Light/dark palettes, spacing, radius, typography, shadows
  theme/ThemeProvider.tsx      Theme context + system/light/dark resolution
  types/case.ts                Content schema (ClinicalCase and children)
  types/progress.ts            Scoring, SRS, league, module, bookmark, settings types
  utils/date.ts                Local-date helpers (YYYY-MM-DD keys, week start, countdowns)
  utils/haptics.ts             Haptic wrapper honouring the user's setting
  components/ui/               AppText, Button/IconButton, Card/Pill/IconBadge, ProgressBar/AnimatedProgressBar/Ring, Sheet, Chip/TextField/SegmentedControl/EmptyState
scripts/selftest.ts            Engine + seed-data self test (`npm run test:engines`)
scripts/generate-assets.ps1    Draws the original icon / adaptive foreground / splash / favicon (System.Drawing)
eas.json                       EAS Build profiles: preview (APK), production-apk (APK), production (AAB)
```

## 3. Content schema (`src/types/case.ts`)

`ClinicalCase` = metadata (`id, title, subtitle, specialty, difficulty, tags, estimatedMinutes, xpReward,
coinReward, isFollowUp?, parentCaseId?`) + content:

- `brief`: age, sex, setting, chiefComplaint, hpi, `vitals[]` (label/value/unit/status normal|abnormal|critical),
  `examFindings[]` (system/finding/abnormal), `mentorInsight` (on-demand hint), `chartNotes`
  (allergies, medications, pastHistory, socialHistory).
- `investigations[]` (6–10 in seed): id, name, category (Bedside | Labs | Imaging | Microbiology),
  value (**essential | helpful | unnecessary | harmful**), result (revealed the moment it is ordered), rationale.
- `differentials[]` (id, label, sublabel?) and `correctDiagnosisId`.
- `comorbidities[]`: id, label, detail?, `correct` (boolean), rationale. May be empty.
- `management[]`: id, label, detail?, value (essential | helpful | unnecessary | harmful), rationale.
- `explanation`, `keyPoints[]`, `pitfalls[]`, `flashcards[]` (id, front, back), `mcqs[]` (question, 4 options,
  correctIndex, rationale).
- `followUp?`: a nested `ClinicalCase` (isFollowUp, parentCaseId) played as "Patient Returns to Hospital".

### Seed bank (20 root cases + 6 follow-ups, all 8 specialties, Intern / Resident / Attending)

| # | id | Specialty | Difficulty | Follow-up visit |
| --- | --- | --- | --- | --- |
| 1 | `stemi-anterior` | Cardiology | Resident | `stemi-vsd` — post-MI ventricular septal rupture |
| 2 | `adhf-cardiorenal` | Cardiology | Resident | — |
| 3 | `aortic-dissection` | Cardiology | Attending | — |
| 4 | `cap-community` | Pulmonology | Intern | `cap-empyema` — empyema thoracis |
| 5 | `status-asthmaticus` | Pulmonology | Resident | — |
| 6 | `pe-massive` | Pulmonology | Attending | — |
| 7 | `dka-adult` | Endocrinology | Resident | `dka-euglycemic` — SGLT2-inhibitor euglycemic DKA |
| 8 | `adrenal-crisis` | Endocrinology | Attending | — |
| 9 | `ugi-variceal-bleed` | Gastroenterology | Resident | — |
| 10 | `acute-pancreatitis` | Gastroenterology | Intern | — |
| 11 | `ascending-cholangitis` | Gastroenterology | Resident | — |
| 12 | `dengue-warning-signs` | Infectious Disease | Resident | `dengue-shock` — dengue shock syndrome |
| 13 | `urosepsis-shock` | Infectious Disease | Intern | — |
| 14 | `bacterial-meningitis` | Neurology | Resident | — |
| 15 | `ischemic-stroke` | Neurology | Resident | — |
| 16 | `status-epilepticus` | Neurology | Attending | — |
| 17 | `thyroid-storm` | Emergency | Resident | `thyroid-storm-agranulocytosis` — carbimazole agranulocytosis |
| 18 | `anaphylaxis-shock` | Emergency | Intern | — |
| 19 | `appendicitis-acute` | Surgery | Intern | `appendicitis-abscess` — pelvic abscess |
| 20 | `necrotising-fasciitis` | Surgery | Attending | — |

Every case has 6–10 investigations spanning essential, helpful, unnecessary and harmful tiers; ≥ 4 differentials;
management options with essential/helpful/harmful (and often unnecessary) tiers; explanation; 5–6 key points;
4–5 pitfalls; 3 flashcards; 3 MCQs. Follow-ups have 8–10 investigations, 3–4 key points, 4 pitfalls,
3 flashcards and 2 MCQs.

## 4. Scoring engine (`src/engine/scoring.ts`)

Total 0–100, three components:

| Component | Max | Formula |
| --- | --- | --- |
| Investigation stewardship | 30 | `clamp01(coverage − 0.10·Ufrac − 0.25·Xfrac) × 30` |
| Diagnosis accuracy | 40 | Primary wrong → 0. No comorbidities → 40 if correct. With comorbidities → `32 + 8·tp/(tp+fp+fn)` if primary correct (0 otherwise). |
| Management quality | 30 | `clamp01(coverage − 0.10·Ufrac − 0.35·Xfrac) × 30` |

- `coverage = 0.75·(essential chosen / essential total) + 0.25·(helpful chosen / helpful total)`; if one of those
  tiers is absent its weight is redistributed to the other.
- `Ufrac` / `Xfrac` = fraction of the unnecessary / harmful options that were ordered or selected.
- Duplicate or unknown ids in answers are ignored.
- Grade bands: ≥ 90 **Exceptional (distinction)**, 75–89 **Strong**, 60–74 **Developing**, < 60 **Needs Review**.
  `MASTERY_THRESHOLD = 70` (a case is "mastered" when its best score ≥ 70).
- Flags: `zeroOverTesting` = no unnecessary/harmful tests ordered **and** every essential test ordered;
  `safeManagement` = no harmful action selected; `perfect` = total 100 with no harmful action.

### Rewards

- `quality = 0.5 + 0.5 × score/100`; `baseXp = round(xpReward × quality) + (perfect ? 10 : 0)`;
  `baseCoins = round(coinReward × quality) + (perfect ? 5 : 0)`.
- First completion: full `baseXp` / `baseCoins`.
- Replay (case already completed): `35 %` of base, minimum 5 XP / 2 coins; setting a new best adds
  `round((newScore − previousBest) × 0.8) + 10` XP and +5 coins.
- XP and coins both count toward totals; the weekly league uses XP earned in the current Monday–Sunday week.

## 5. Streaks (`src/engine/streaks.ts`)

- Completing any case (first attempt of the day) extends the streak: yesterday active → +1, otherwise → 1.
- `reconcileStreak(state, now)` runs on hydration, app foreground and every attempt. If whole days were missed:
  - enough freezes (one per missed day, max held 5) → they are consumed automatically, the missed dates are
    logged in `frozenDates`, and `lastActiveDate` is bridged to yesterday so the next case continues the streak;
  - not enough freezes → streak resets to 0 (longest streak is kept).
- New users receive no freezes; Streak Freezes are bought in the Coin Shop for 120 coins (stack up to 5).

## 6. Ranks (`src/engine/ranks.ts`)

Highest tier whose **XP** and **trophy count** are both met:

| Rank | Min XP | Min trophies |
| --- | --- | --- |
| Intern | 0 | 0 |
| Junior Resident | 200 | 1 |
| Senior Resident | 600 | 3 |
| Registrar | 1200 | 6 |
| Specialist | 2200 | 9 |
| Super Specialist | 3500 | 12 |

`getRankProgress` exposes XP/trophy progress toward the next tier (overall progress = the slower requirement).

## 7. Trophies (`src/data/trophies.ts`, `src/engine/trophies.ts`)

20 trophies: First Case, Case Explorer (5 cases), Case Scholar (10 cases), Case Bank Master (all 10 seed cases),
On a Roll (3-day streak), Week Warrior (7-day), Unstoppable (30-day), Steward of Diagnostics (zero over-testing),
Perfect Score (100), Specialty Master (every seed case of one specialty ≥ 70), Follow-Up Finisher,
Attending Mind (≥ 85 on an Attending case — reachable via imported Attending cases), Growth Mindset
(+20 on a previous best), Card Sharp (25 reviews), Memory Master (100 reviews), MCQ Ace (20 correct),
Curriculum Designer (first custom module), Smart Shopper (first purchase), League Climber (first promotion),
Pearl Collector (5 bookmarks). Trophies are evaluated after every relevant action and stored with an ISO date.

## 8. Spaced repetition (`src/engine/spacedRepetition.ts`)

- Cards unlock when their case is completed; progress is keyed `caseId::cardId` and seeded due today.
- `Again` → due today, interval 0, lapse +1. `Good` → 1 day for new/lapsed cards, then `round(prev × 2.2)`.
  `Easy` → 3 days for new cards, then `round(prev × 2.8) + 1`. Due date = local date + interval.
- A study session queues all due cards (filtered by specialty or "All unlocked"); `Again` cards go to the back of
  the current session queue.

## 9. Offline weekly league (`src/engine/league.ts`)

- 4 tiers: Bronze, Silver, Gold, Diamond. 15 members = user + 14 deterministic simulated peers generated from
  `hash(weekStart + tier)` (FNV-1a + mulberry32). Each bot has a weekly XP target within the tier band, a start
  delay and a pace exponent, so its XP at any moment in the week is deterministic and reproducible.
- User weekly XP = sum of `xpLog` for the Monday–Sunday week. Top 3 promote (bonus 150/120/100 coins; Diamond
  holds), bottom 3 demote (20 coins), middle holds (50 coins). A week with 0 XP is "unranked" — no promotion,
  no demotion, no reward.
- Rollover runs in `syncWithClock` (hydration, app foreground, Profile refresh) whenever the stored week start is
  older than the current Monday; the previous week is evaluated at its exact end. The result banner stays visible
  for the following week.
- `xpLog` is pruned to the last 60 days.

## 10. Store (`src/store/useAppStore.ts`)

Persisted (`cardiopulse-store-v1`, AsyncStorage): xp, coins, lifetime totals, streak, caseResults, cardProgress,
cardsReviewedTotal, mcqStats, modules, bookmarks, trophies, league, leaguePromotions, xpLog, customCases,
lastPlayedCaseId, recentCaseIds, ownedCosmetics, equippedBadge, purchasesCount, settings.

Actions: `syncWithClock`, `recordCaseAttempt` (returns the full `CaseResult`), `reviewCard`, `answerMcq`,
`toggleBookmark`, `createModule`, `updateModule`, `deleteModule`, `buyStreakFreeze`, `buyCosmetic`, `equipBadge`,
`addCustomCases`, `removeCustomCase`, `setThemeMode`, `setHapticsEnabled`, `setDailyGoalXp`, `setDisplayName`,
`resetProgress` (keeps custom cases + settings), `evaluateTrophies`.

Imported follow-ups are flattened into the global case list; follow-ups are excluded from Clinical Mode random
selection and from Mastery grid progress counts, and are reached from the parent's summary (or via modules).

## 11. Case Player (`src/app/case/[id].tsx`)

Full-screen stack route. Top: step indicator (5 segments: Brief · Workup · Diagnosis · Management · Review).
Persistent footer: **Patient Chart** button (opens bottom-sheet Modal with demographics, vitals, exam, HPI,
chart notes) + primary CTA.

1. **Patient Brief** — demographics, setting pill, chief complaint, HPI, vitals grid (abnormal amber, critical red),
   exam findings, collapsible Mentor Insight.
2. **Order Investigations** — search + category chips, grouped list; tapping orders the test, reveals its result
   immediately and adds it to the "Results" section. No value tier is leaked before submission.
3. **Diagnosis** — single-select primary differential + optional multi-select comorbidities (when present).
4. **Management** — multi-select actions → **Submit & Review** → `recordCaseAttempt`.
5. **Score & Structured Learning Summary** — animated score count-up and breakdown bars; XP/coins/new-best/
   streak/trophy notifications; tabs: Explanation (diagnosis + per-test feedback + management review),
   Key Learning Points (bookmarkable), Common Pitfalls (bookmarkable), Flashcards (all cards with reveal),
   Learn with MCQs (instant rationale, results recorded). Follow-Up Visit card when `followUp` exists →
   `router.replace('/case/<followUpId>')`. Footer: Patient Chart + Done (`router.back()` or Home fallback).

Back handling: Android hardware back steps backward through steps 2–4; at step 1 with any input it opens an
exit-confirmation Alert; `usePreventRemove` covers other removal paths (gesture/hardware) with the same Alert.
The summary step leaves freely. All progress in a session is local until submission.

## 12. Tabs

- **Home** — brand header + theme cycle button; rank badge; streak (flame + freeze count), XP, coins tiles;
  daily goal ring (today's XP / goal, editable goal); Quick Practice (random case preferring unattempted →
  not mastered → any except last) + Continue (last played, not yet mastered); Clinical Mode hero card (random
  case), Mastery Mode hero card (opens Mastery tab); Specialty mastery grid (8 specialties with progress bars;
  tapping opens Mastery tab filtered to that specialty); recent cases.
- **Mastery** — search, specialty chips, difficulty chips, status chips (All / Not attempted / Mastered /
  Needs review), list of root cases with best score, mastery bar, difficulty pill, follow-up badge; respects a
  `specialty` route param from Home.
- **Learn** — segmented: Cards (due-only or all unlocked, specialty filter, flip card, Again/Good/Easy with
  next-interval labels, session queue), MCQs (scope: unlocked or all cases, shuffled drill, instant rationale,
  accuracy stats), Modules (list + builder modal with quick-select by missed/unattempted/specialty and manual
  checklist; open playlist at `/module/[id]`), Pearls (bookmarked points/pitfalls with remove).
- **Profile** — editable display name + equipped badge + rank; rank ladder; trophy grid; weekly league card
  (tier, countdown, last week's result, live table of 15); Coin Shop (streak freeze, cosmetic badges with
  buy/equip); Case Bank Manager (JSON textarea, Paste, Load Example, Copy Example, Import with validation
  report, imported case list with delete); Settings (theme System/Light/Dark, haptics switch, daily goal chips,
  reset progress); pull-to-refresh syncs the clock and league.

## 13. Case Bank Manager / validator (`src/engine/caseValidator.ts`)

- Accepts a JSON array of case objects (also a single object or `{ "cases": [...] }`), max 50 per import.
- Validates every field and enum with path-prefixed errors (`cases[0].investigations[2].value: must be one of …`),
  limits (investigations 5–14 with ≥ 1 essential, differentials 3–10, comorbidities 0–8 with ≥ 1 correct when
  present, management 3–14 with ≥ 1 essential, vitals 3–10, exam findings 2–14, flashcards 1–8, MCQs 1–6 with
  2–6 unique options, key points/pitfalls 1–12), unique ids within a case, correct diagnosis id, correctIndex in
  range, slug-safe ids, and uniqueness across the whole case bank (including nested follow-ups).
- Optional fields with defaults: `subtitle ""`, `tags []`, `estimatedMinutes 3`, `xpReward`/`coinReward` by
  difficulty (70/35 Intern, 90/45 Resident, 110/55 Attending), `chartNotes.socialHistory ""`.
- Non-fatal warnings (e.g. no harmful management option). Imported cases are marked `createdBy: 'custom'`.
- "Load Example" inserts `EXAMPLE_CUSTOM_CASE` (gout flare) pretty-printed; "Copy Example" copies it to clipboard.

## 14. Design tokens

- Slate neutrals, teal primary (`#0F766E` light / `#2DD4BF` dark), indigo accent, semantic feedback:
  green = essential/correct, amber = helpful/caution, orange = unnecessary, red = harmful/danger; gold for
  trophies/coins; flame for streaks. Light and dark palettes in `src/theme/tokens.ts`; theme mode persisted.
- Cards with 16 px radius, pill tags, segmented controls, bottom-sheet modals, animated progress bars and rings,
  haptics on selection, ordering, submission, card rating, trophy unlock (respecting the haptics setting).

## 15. Verification

- `npx tsc --noEmit` — zero errors (strict, `noUncheckedIndexedAccess`, typed routes generated by `expo start`).
- `npm run test:engines` (`tsx scripts/selftest.ts`) — **7,800+ assertions** across seed integrity, validator, scoring, rewards,
  streaks, ranks, SRS, league, trophies, `buildCaseResult`, GitHub sync, Pulse Consult RAG & live models, clinical images,
  zero answer-clueing audit across all 29 cases, active-case anti-spoiler checks, and brand-hygiene guard.
- `npx expo export --platform android` — Metro/Hermes production bundle for Android compiles.
- `npx eslint .` — 0 errors, 0 warnings (React Compiler hooks rules included).
- Android emulator runtime pass (Expo Go 58.0.7, 1080×2340 AVD, `expo start --go` via `@expo/agent-cli`): Home dashboard,
  case Brief → Workup → Diagnosis → Management → Summary, Patient Chart sheet, flashcard flip + Good/Again scheduling,
  bookmark → Learn → Pearls, module builder → module playlist screen, MCQ drill feedback, Profile (rank ladder, trophies,
  Bronze league table, Coin Shop disabled states), dark mode switch, Settings, JSON import of the example case (success path)
  and empty-clipboard error path, hardware Back stepping and exit-confirmation Alert, deep link to a follow-up case, and
  AsyncStorage persistence across `runtime:reload`.
- Not verified here: cloud EAS build and installing the resulting APK on a physical device (needs an Expo account).

## 16. Running & building

```bash
npm install
npm run verify                      # tsc + lint + engine self-test
npx expo start --go                 # scan QR with Expo Go (Android) — 100 % offline app logic
npx @expo/agent-cli dev --android   # optional: launch on a bound emulator/device via Expo Go
npx expo export --platform android  # verify the production Android bundle
npx eas-cli@latest login
npx eas-cli@latest build:configure  # one time, links the EAS project
npx eas-cli@latest build -p android --profile preview   # standalone APK (see eas.json)
```
