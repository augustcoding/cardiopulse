# CardioPulse GitHub Case Feed (`cases-feed/`)

Drop any valid CardioPulse `.json` case file into this folder on GitHub (either a single `ClinicalCase` object, an array of cases `[...]`, or `{ "cases": [...] }`), and the app's **Profile → GitHub Updates & Sync → Check Updates & New Cases** button will automatically discover, validate, and offer to import any cases not yet installed on your Android device — **no APK rebuild required**.

## How to add a new case from GitHub

1. Create a new `.json` file inside `cases-feed/` (for example `cases-feed/acute-pericarditis.json`) directly in GitHub's web editor or by pushing from your computer.
2. Make sure its `"id"` is unique (letters, digits, hyphens, or underscores) and matches the schema in [`SPEC.md`](../SPEC.md) (or copy one of the existing files in this folder as a template).
3. **Anti-clueing rule**: write every `investigations[].name`, `differentials[].label`, `comorbidities[].label`, and `management[].label` as a clean, neutral EMR-style order or diagnosis without embedded thresholds (`only if SpO₂ < 90%`, `if SBP > 90`), hints, or `detail`/`sublabel` leaks. Put all cutoffs, contraindications, and clinical reasoning in `rationale`.
4. Push to `main`. GitHub Actions automatically runs `npm run test:engines`, which validates every `.json` file in `cases-feed/` against the exact same strict validator used inside the app.
5. On your phone, open **CardioPulse → Profile → Check Updates & New Cases** and tap **Import New Cases**.

## Included peer-reviewed starter feed cases

| File | Case | Specialty | Difficulty | Reference |
| --- | --- | --- | --- | --- |
| `hyperosmolar-hhs.json` | Six Days of Thirst and Growing Confusion (HHS) | Endocrinology | Resident | 2024 ADA/EASD Hyperglycemic Crises Consensus Report (*Diabetes Care* 2024) |
| `hyperkalaemia-emergency.json` | Heavy Legs and a Slow Wide Pulse (Severe Hyperkalaemia) | Emergency | Resident | UK Kidney Association (UKKA) 2023 Clinical Practice Guideline & MHRA 2023 Safety Alert |

## Adding X-ray, ECG, CT or ultrasound images to feed cases

Any investigation inside a `cases-feed/*.json` file can include an optional `"image"` object:

```json
"image": {
  "url": "https://thumb.wikimedia.org/wikipedia/commons/thumb/.../image.jpg",
  "modality": "X-Ray",
  "view": "PA upright chest radiograph",
  "attribution": "Author · Wikimedia Commons (CC BY-SA 4.0)",
  "sourceUrl": "https://commons.wikimedia.org/wiki/File:...",
  "hideReportInitially": true
}
```

Supported modalities: `X-Ray`, `ECG`, `CT`, `Ultrasound`, `Echo`, `MRI`, `Endoscopy`, `Clinical Photo`. When `hideReportInitially` is `true` (default), the app displays the image first inside a dark zoomable lightbox and hides the official report behind a **Reveal Official Report** button so the learner interprets the film first.
