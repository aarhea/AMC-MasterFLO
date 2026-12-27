import type { FlashcardDeck, FlashcardItem } from '../types';

export const FLASHCARD_DECKS: FlashcardDeck[] = [
  {
    id: 'murtagh',
    source: 'Murtagh 9th Edn',
    cardCountLabel: '120 cards',
    title: 'Red Flags & Seven Masquerades',
    description: 'High-yield diagnostic safety nets for general practice.',
  },
  {
    id: 'etg-amh',
    source: 'eTG & AMH',
    cardCountLabel: '240 cards',
    title: 'First-Line Australian Prescribing',
    description: 'Empirical antibiotics, renal dose adjustments, and pregnancy categories.',
  },
  {
    id: 'rch',
    source: 'RCH Guidelines',
    cardCountLabel: '95 cards',
    title: 'Acute Paediatrics & Immunisation',
    description: 'Croup, bronchiolitis, febrile infant, and NIP schedule milestones.',
  },
  {
    id: 'racgp',
    source: 'RACGP Red Book',
    cardCountLabel: '85 cards',
    title: 'Preventive Screening Intervals',
    description: 'Cervical, bowel, breast, and cardiovascular risk screening ages.',
  },
];

export const FLASHCARDS: FlashcardItem[] = [
  {
    id: 'fc-murtagh-1',
    deckId: 'murtagh',
    deckTag: "John Murtagh's GP • Red Flags",
    question:
      "Murtagh's Seven Masquerades: Name all 7 conditions that commonly masquerade as other illnesses in general practice.",
    hint: 'Think through endocrine, haematological, psychiatric, and musculoskeletal causes before revealing.',
    answer:
      '1. Depression • 2. Diabetes mellitus • 3. Drugs (iatrogenic) • 4. Anaemia • 5. Thyroid disease • 6. Spinal dysfunction • 7. Urinary tract infection (UTI).',
  },
  {
    id: 'fc-etg-1',
    deckId: 'etg-amh',
    deckTag: 'eTG • Respiratory',
    question:
      'What is the first-line oral antibiotic for low-severity (mild) community-acquired pneumonia in an adult with no penicillin allergy?',
    hint: 'Targets Streptococcus pneumoniae in outpatient Australian care.',
    answer:
      'Amoxicillin 1 g orally, 8-hourly for 5 to 7 days (add doxycycline or clarithromycin if atypical pathogens suspected).',
  },
  {
    id: 'fc-rch-1',
    deckId: 'rch',
    deckTag: 'RCH • Paediatrics',
    question:
      'What is the first-line corticosteroid dose for mild-to-moderate viral croup in children?',
    hint: "Single oral dose per Royal Children's Hospital guidelines.",
    answer:
      'Dexamethasone 0.15 mg/kg orally as a single dose (or Prednisolone 1 mg/kg if dexamethasone unavailable).',
  },
  {
    id: 'fc-racgp-1',
    deckId: 'racgp',
    deckTag: 'RACGP Red Book • Preventive',
    question:
      "At what age does Australia's National Bowel Cancer Screening Program begin for asymptomatic average-risk adults?",
    hint: 'Updated opt-in age threshold in the RACGP Red Book.',
    answer:
      'Age 45–49 (opt-in) and routine biennial iFOBT invitation from age 50 to 74.',
  },
  {
    id: 'fc-murtagh-2',
    deckId: 'murtagh',
    deckTag: "John Murtagh's GP • Strategy",
    question:
      "State the 5 questions of Murtagh's Safe Diagnostic Strategy.",
    hint: 'Probabilities, serious diagnoses, pitfalls, masquerades, and hidden agenda.',
    answer:
      '1. What is the probability diagnosis? • 2. What serious disorders must not be missed? • 3. What conditions are often missed (pitfalls)? • 4. Could this be one of the seven masquerades? • 5. Is the patient trying to tell me something else?',
  },
  {
    id: 'fc-etg-2',
    deckId: 'etg-amh',
    deckTag: 'AMH • Pharmacology',
    question:
      'At what eGFR threshold is metformin strictly contraindicated in chronic kidney disease?',
    hint: 'Consider the risk of metformin-associated lactic acidosis.',
    answer:
      'Persistently < 30 mL/min/1.73 m² (halve maximum dose and monitor closely between 30–45 mL/min/1.73 m²).',
  },
  {
    id: 'fc-rch-2',
    deckId: 'rch',
    deckTag: 'RCH • Immunisation',
    question:
      'Which vaccines are scheduled at the 12-month Australian NIP visit?',
    hint: 'Three vaccines protecting against measles, meningococcus, and pneumococcus.',
    answer:
      'MMR (dose 1), Meningococcal ACWY (Nimenrix), and Pneumococcal (13vPCV booster).',
  },
  {
    id: 'fc-racgp-2',
    deckId: 'racgp',
    deckTag: 'RACGP Red Book • Women’s Health',
    question:
      'What are the screening interval and age range for Australia’s National Cervical Screening Program?',
    hint: 'Primary oncogenic HPV test with optional self-collection.',
    answer:
      'Every 5 years from age 25 to 74 using primary oncogenic HPV testing (clinician-collected or self-collected vaginal swab).',
  },
];
