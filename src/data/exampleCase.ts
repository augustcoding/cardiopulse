import type { ClinicalCase } from '@/types/case';

/**
 * Compact, fully valid custom case used by the Case Bank Manager as a template.
 * It doubles as a schema example for anyone authoring their own JSON cases.
 */
export const EXAMPLE_CUSTOM_CASE: ClinicalCase = {
  id: 'gout-flare-example',
  title: 'A Red, Hot, Painful Big Toe',
  subtitle: '52-year-old man with sudden severe right first MTP joint pain',
  specialty: 'Emergency',
  difficulty: 'Intern',
  tags: ['monoarthritis', 'crystal arthropathy', 'gout'],
  estimatedMinutes: 2,
  xpReward: 70,
  coinReward: 35,
  brief: {
    age: 52,
    sex: 'Male',
    setting: 'Emergency Room',
    chiefComplaint: 'Sudden severe pain and swelling of the right big toe since waking 8 hours ago.',
    hpi:
      '52-year-old man with hypertension, obesity and a high-purine diet (daily beer and red meat) presents with sudden severe pain, redness and swelling at the base of the right big toe that woke him from sleep. The pain is so intense that he cannot tolerate the weight of a bedsheet. He had a similar episode 2 years ago that settled with painkillers. No recent trauma, no fever with rigors, no skin break or diabetes.',
    vitals: [
      { label: 'BP', value: '138/86', unit: 'mmHg', status: 'normal' },
      { label: 'HR', value: '88', unit: 'bpm', status: 'normal' },
      { label: 'Temp', value: '37.4', unit: '°C', status: 'abnormal' },
      { label: 'SpO₂', value: '98', unit: '% room air', status: 'normal' },
    ],
    examFindings: [
      { system: 'Right foot', finding: 'Erythema, warmth and marked swelling of the first metatarsophalangeal joint; exquisite tenderness; overlying skin shiny but intact', abnormal: true },
      { system: 'Cardiovascular', finding: 'Regular pulse, no murmur; no edema', abnormal: false },
      { system: 'Skin', finding: 'No tophi, no skin breaks or puncture wounds', abnormal: false },
    ],
    mentorInsight:
      'A red hot joint is septic arthritis until proven otherwise — but in a man with recurrent podagra and no systemic toxicity, gout is most likely. Aspirate the joint if there is any doubt and look for negatively birefringent needle-shaped crystals.',
    chartNotes: {
      allergies: ['No known drug allergies'],
      medications: ['Amlodipine 5 mg OD'],
      pastHistory: ['Hypertension', 'Obesity (BMI 33)', 'Previous episode of right first MTP arthritis 2 years ago'],
      socialHistory: 'Office manager; drinks 4–5 beers per week; high-purine diet; no intravenous drug use.',
    },
  },
  investigations: [
    {
      id: 'gout-aspirate',
      name: 'Joint aspiration (synovial fluid analysis)',
      category: 'Labs',
      value: 'essential',
      result: 'Turbid fluid; WCC 24,000/µL (neutrophils 88%); Gram stain no organisms; polarised microscopy shows needle-shaped negatively birefringent monosodium urate crystals.',
      rationale: 'Definitive diagnosis and the only reliable way to exclude septic arthritis.',
    },
    {
      id: 'gout-urate',
      name: 'Serum urate',
      category: 'Labs',
      value: 'helpful',
      result: '7.9 mg/dL (470 µmol/L); may be normal during an acute attack.',
      rationale: 'Supports the diagnosis and provides a baseline for urate-lowering decisions after the flare.',
    },
    {
      id: 'gout-crp',
      name: 'CBC and CRP',
      category: 'Labs',
      value: 'helpful',
      result: 'WCC 11.8 ×10⁹/L (neutrophilia), CRP 64 mg/L.',
      rationale: 'Inflammation markers are raised in gout; marked elevation or toxicity should prompt a search for sepsis.',
    },
    {
      id: 'gout-renal',
      name: 'Renal function and electrolytes',
      category: 'Labs',
      value: 'helpful',
      result: 'Creatinine 108 µmol/L (eGFR 70), K 4.3, Na 139.',
      rationale: 'Guides NSAID and colchicine safety and is needed before urate-lowering therapy.',
    },
    {
      id: 'gout-bc',
      name: 'Blood cultures',
      category: 'Microbiology',
      value: 'unnecessary',
      result: 'No growth at 48 hours. No sepsis features; low yield in an afebrile, well patient with a clear crystal-proven flare.',
      rationale: 'Not indicated without systemic features of infection.',
    },
    {
      id: 'gout-xray',
      name: 'X-ray of the right foot',
      category: 'Imaging',
      value: 'unnecessary',
      result: 'Soft-tissue swelling around the first MTP joint; no fracture, no erosions.',
      rationale: 'Erosions take years to develop; radiographs are not needed for the acute diagnosis and do not exclude septic arthritis.',
    },
  ],
  differentials: [
    { id: 'gout', label: 'Acute gout flare (podagra)', sublabel: 'Recurrent sudden monoarthritis in a hyperuricaemic man, crystals on aspiration' },
    { id: 'septic', label: 'Septic arthritis', sublabel: 'Fever, systemic toxicity, Gram-positive cocci on synovial Gram stain' },
    { id: 'cppd', label: 'Calcium pyrophosphate deposition (pseudogout)', sublabel: 'Positively birefringent rhomboid crystals; often knee or wrist' },
    { id: 'cellulitis', label: 'Cellulitis / skin infection', sublabel: 'Spreading erythema with a portal of entry; pain on movement rather than joint-line tenderness' },
  ],
  correctDiagnosisId: 'gout',
  comorbidities: [],
  management: [
    {
      id: 'gout-nsaid',
      label: 'Oral NSAID (e.g., naproxen 500 mg twice daily) with gastroprotection for 5–7 days — renal function is normal',
      value: 'essential',
      rationale: 'NSAIDs, colchicine or corticosteroids are all first-line for an acute flare; NSAIDs are preferred here with normal renal function and no peptic ulcer history.',
    },
    {
      id: 'gout-support',
      label: 'Rest, ice, elevation and simple analgesia; encourage oral fluids',
      value: 'helpful',
      rationale: 'Reduces pain and swelling and supports recovery alongside anti-inflammatory therapy.',
    },
    {
      id: 'gout-colchicine',
      label: 'Low-dose colchicine 0.5 mg twice daily if NSAIDs are contraindicated (adjust in renal impairment)',
      value: 'helpful',
      rationale: 'An effective alternative anti-inflammatory for flares, especially when NSAIDs and steroids are unsuitable.',
    },
    {
      id: 'gout-review',
      label: 'Review in 2–4 weeks for urate-lowering therapy (allopurinol) if recurrent flares, tophi or CKD; continue any existing allopurinol',
      value: 'helpful',
      rationale: 'Long-term urate-lowering therapy prevents recurrence and tophi; it is decided after the flare, not as an emergency.',
    },
    {
      id: 'gout-antibiotics',
      label: 'Empiric IV antibiotics and admission for presumed cellulitis',
      value: 'unnecessary',
      rationale: 'No systemic toxicity and aspiration confirms crystals; antibiotics add cost and resistance without benefit.',
    },
    {
      id: 'gout-aspirin',
      label: 'Analgesic-dose aspirin for pain',
      value: 'harmful',
      rationale: 'Low-to-moderate analgesic doses of aspirin inhibit renal urate excretion and cause urate fluctuations that can prolong a gout flare; use a non-aspirin NSAID instead.',
    },
  ],
  explanation:
    'This is a classic acute gout flare (podagra) in a man with recurrent first-MTP monoarthritis, obesity and a high-purine diet. Joint aspiration showing needle-shaped negatively birefringent monosodium urate crystals confirms the diagnosis, while normal renal function allows NSAID therapy. Low-dose colchicine is an alternative if NSAIDs are contraindicated, and urate-lowering therapy can be planned at follow-up for recurrent disease. Antibiotics, blood cultures and radiographs are not needed in this typical presentation.',
  keyPoints: [
    'Gout classically affects the first metatarsophalangeal joint and causes intensely painful, red, warm monoarthritis with onset over hours.',
    'Joint aspiration with polarised microscopy (needle-shaped, negatively birefringent crystals) is the gold standard and excludes septic arthritis.',
    'First-line treatment of a flare is an NSAID, low-dose colchicine or corticosteroid; choose based on comorbidity and renal function.',
  ],
  pitfalls: [
    'Diagnosing cellulitis and prescribing antibiotics without considering septic arthritis.',
    'Using high-dose aspirin for analgesia (it raises urate levels).',
    'Checking a serum urate during the attack and being falsely reassured by a normal value.',
  ],
  flashcards: [
    {
      id: 'gout-fc1',
      front: 'What crystal finding confirms acute gout on joint aspiration?',
      back: 'Needle-shaped monosodium urate crystals that are strongly negatively birefringent under polarised light (yellow when parallel to the compensator axis, blue when perpendicular).',
    },
    {
      id: 'gout-fc2',
      front: 'Which three drug classes can be used first-line for an acute gout flare?',
      back: 'NSAIDs (e.g., naproxen/indomethacin), colchicine (low-dose), or corticosteroids (oral or intra-articular). Choice depends on comorbidity and renal function.',
    },
  ],
  mcqs: [
    {
      id: 'gout-mcq1',
      question: 'Which investigation confirms acute gout and helps exclude septic arthritis?',
      options: ['Synovial fluid analysis with polarised microscopy', 'Serum urate level', 'X-ray of the foot', 'Blood cultures'],
      correctIndex: 0,
      rationale: 'Synovial fluid analysis is the gold standard: negatively birefringent needle-shaped crystals confirm gout, and Gram stain/culture exclude infection. Serum urate may be normal in an acute attack and radiographs are insensitive early.',
    },
    {
      id: 'gout-mcq2',
      question: 'A 52-year-old man with an acute gout flare has normal renal function and no peptic ulcer history. Which is the most appropriate first-line treatment?',
      options: ['Oral NSAID (e.g., naproxen) with gastroprotection', 'High-dose aspirin', 'Allopurinol 300 mg stat', 'IV antibiotics'],
      correctIndex: 0,
      rationale: 'An oral NSAID is first-line for an acute flare when renal function is normal and there is no contraindication to NSAIDs. High-dose aspirin worsens hyperuricaemia and antibiotics are not indicated.',
    },
  ],
};
