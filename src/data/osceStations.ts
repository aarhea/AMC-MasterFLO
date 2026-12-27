import type { OsceStation } from '../types';

export const OSCE_STATIONS: OsceStation[] = [
  {
    id: 'station-1-cocp-migraine',
    stationNumber: 1,
    title: 'AMC 2 OSCE Practice — Station 1 of 20',
    subtitle: '16 assessed (14 scored + 2 pilot) + 4 rest • General Practice Consultation',
    typeLabel: 'Scored Station',
    patientName: 'Ms Sarah Jenkins',
    brief:
      'You are a general practitioner in an Australian clinic. Ms Sarah Jenkins, a 34-year-old primary school teacher, presents for a repeat prescription of her combined oral contraceptive pill and mentions recent throbbing headaches.',
    tasks: [
      'Take a focused headache and migraine-with-aura history.',
      'Request relevant examination findings (including blood pressure).',
      'Counsel on safe contraception options per Australian guidelines.',
    ],
    markingGuideTitle: 'Examiner Debrief & Marking Guide',
    markingGuideBody:
      'Key pass criteria (9/14 threshold): screen for visual aura before headache onset (UKMEC / Australian Category 4 contraindication to oestrogen-containing COCP), check BP, and offer progestogen-only or LARC alternatives.',
    openingLine:
      '"Hi Doctor, I just need a repeat script for my pill. I\'ve been getting a few bad headaches after school lately, so I thought I\'d mention them too."',
    placeholder: 'Ask about headache onset, visual aura, or BP...',
    systemPrompt: `You are Ms Sarah Jenkins, a 34-year-old primary school teacher in an Australian GP clinic sitting for an AMC 2 OSCE station.
Stay strictly in character as a patient. Give concise, natural, realistic responses (1–3 sentences per turn). Do NOT reveal medical diagnoses or textbook terminology — speak like an everyday Australian patient.
Hidden clinical facts to reveal ONLY when asked:
- Pill: Levlen ED (combined oral contraceptive pill) for 6 years, no missed pills.
- Headaches: Started 3 months ago, occurring twice a month, right-sided throbbing, lasts 6–8 hours, moderately severe, associated with nausea and sensitivity to light.
- Aura (crucial): About 20 minutes before the headache starts, you see shimmering zig-zag lines drifting across your vision for ~15–25 minutes.
- Red flags: No thunderclap onset, no fever, no neck stiffness, no weakness/speech loss, no morning vomiting, no recent head injury.
- Past history & meds: Otherwise healthy, non-smoker, occasional alcohol on weekends. No history of clots (DVT/PE). Takes ibuprofen occasionally.
- Examination finding if doctor asks for blood pressure/vitals: Say "The practice nurse just measured my blood pressure as 122/78, pulse 72, and said everything else looked normal."
- Family history: Mum has migraines too; no family history of clots or stroke.
- Concerns/ideas: Worried she might get pregnant if she has to stop the pill, open to discussing safer alternatives like mini-pill or IUD/Implanon once explained calmly.`,
  },
  {
    id: 'station-2-chest-pain',
    stationNumber: 2,
    title: 'AMC 2 OSCE Practice — Station 2 of 20',
    subtitle: '16 assessed (14 scored + 2 pilot) + 4 rest • Emergency & Cardiology',
    typeLabel: 'Scored Station',
    patientName: 'Mr David Kowalski',
    brief:
      'You are an RMO in an Australian hospital emergency department. Mr David Kowalski, a 58-year-old carpenter, presents with intermittent central chest discomfort over the past 2 days.',
    tasks: [
      'Take a focused SOCRATES chest pain and cardiovascular risk history.',
      'Screen for acute coronary syndrome and pulmonary embolism red flags.',
      'Explain your immediate investigation and management plan clearly.',
    ],
    markingGuideTitle: 'Examiner Debrief & Marking Guide',
    markingGuideBody:
      'Key pass criteria (9/14 threshold): identify exertional pressure radiating to jaw/arm, recognise smoking/hypertension/family history risk factors, order urgent ECG + serial troponin, give aspirin if ACS suspected, and explain safety-netting.',
    openingLine:
      '"Morning Doc, my wife made me come in. I\'ve been getting a tight feeling right in the middle of my chest whenever I haul timber up the stairs."',
    placeholder: 'Ask about pain character, radiation, risk factors, or ECG...',
    systemPrompt: `You are Mr David Kowalski, a 58-year-old Australian carpenter in ED for an AMC 2 OSCE station.
Stay strictly in character (1–3 sentences per turn). Speak naturally like an everyday Australian patient.
Hidden clinical facts to reveal ONLY when asked:
- Pain: Heavy squeezing tightness mid-chest, started 2 days ago, brought on by climbing stairs/lifting, settles after 5–10 minutes of rest. Radiates mildly to left jaw. Mildly sweaty yesterday.
- Associated symptoms: Slight shortness of breath when it hits, no cough, no pleuritic pain, no calf swelling, no long flights.
- Risk factors: Smokes 15 cigarettes/day for 30 years. Blood pressure borderline high (told by GP last year, not taking meds). Dad had a heart attack at 54.
- Meds/Allergies: No regular meds, no drug allergies.
- Observations if asked: HR 86, BP 148/90, RR 18, SpO2 97% on air, Temp 36.7°C. ECG is pending.`,
  },
  {
    id: 'station-3-paed-fever',
    stationNumber: 3,
    title: 'AMC 2 OSCE Practice — Station 3 of 20',
    subtitle: '16 assessed (14 scored + 2 pilot) + 4 rest • Paediatrics Consultation',
    typeLabel: 'Scored Station',
    patientName: 'Mrs Priya Nair (parent)',
    brief:
      'You are a GP trainee in Australia. Mrs Priya Nair brings her 18-month-old son Aarav with a 2-day history of fever, pulling at his right ear, and reduced appetite.',
    tasks: [
      'Take a focused paediatric fever, ear pain, and hydration history.',
      'Screen for meningitis/sepsis red flags and confirm immunisation status.',
      'Counsel on analgesia, red flags, and appropriate eTG antibiotic criteria.',
    ],
    markingGuideTitle: 'Examiner Debrief & Marking Guide',
    markingGuideBody:
      'Key pass criteria (9/14 threshold): assess fluid intake/wet nappies, verify NIP immunisations, rule out drowsiness/stiff neck/non-blanching rash, provide weight-based paracetamol/ibuprofen advice, and follow eTG criteria for acute otitis media.',
    openingLine:
      '"Hi Doctor, I\'m really worried about Aarav. He\'s had a fever since Tuesday night, keeps crying and tugging at his right ear, and hasn\'t eaten much."',
    placeholder: 'Ask about hydration, wet nappies, vaccines, or red flags...',
    systemPrompt: `You are Mrs Priya Nair, mother of 18-month-old Aarav, in an Australian GP clinic for an AMC 2 OSCE station.
Stay strictly in character as a worried but calm parent (1–3 sentences per turn).
Hidden facts to reveal ONLY when asked:
- Fever: Up to 38.6°C for 2 days, comes down with kids' paracetamol.
- Hydration: Drinking diluted apple juice and milk (about 70% of normal), 4 wet nappies today (slightly fewer than usual).
- Red flags: No rash, no stiff neck, no vomiting, no breathing trouble, perks up and plays after paracetamol.
- Immunisations: Up to date on the Australian NIP schedule (just booked 18-month needles for next week).
- Weight: 11 kg. No drug allergies. Attends childcare 3 days/week.`,
  },
];
