import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { REFERENCE_BOOKS } from './src/data/books.ts';
import { OSCE_STATIONS } from './src/data/osceStations.ts';
import type { McqQuestion, OptionLetter, QuestionPattern } from './src/types.ts';

const VALID_PATTERNS: QuestionPattern[] = [
  'Diagnosis',
  'Next Step',
  'Management',
  'Investigation',
  'Prescribing',
  'Red Flags',
  'Screening',
  'Examination',
  'Ethics & Communication',
];

const OPTION_LETTERS: OptionLetter[] = ['A', 'B', 'C', 'D', 'E'];

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, geminiConfigured: Boolean(getGeminiClient()) });
  });

  app.post('/api/osce/chat', async (req, res) => {
    try {
      const { stationId, messages } = req.body as {
        stationId?: string;
        messages?: Array<{ role?: string; text?: string }>;
      };

      const station = OSCE_STATIONS.find((s) => s.id === stationId);
      if (!station) {
        res.status(400).json({ error: 'Unknown OSCE station.' });
        return;
      }

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Conversation messages are required.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'AI patient responses require GEMINI_API_KEY to be configured in Settings > Secrets.',
        });
        return;
      }

      const cleanedTranscript = messages
        .slice(-16)
        .filter((m) => typeof m?.text === 'string' && m.text.trim().length > 0)
        .map((m) => {
          const speaker = m.role === 'candidate' ? 'Doctor (Candidate)' : `Patient (${station.patientName})`;
          return `${speaker}: ${String(m.text).trim().slice(0, 800)}`;
        })
        .join('\n\n');

      const prompt = `Here is the OSCE consultation transcript so far:\n\n${cleanedTranscript}\n\nRespond ONLY as ${station.patientName} to the doctor's latest message. Stay completely in character, keep your reply concise (1 to 3 natural spoken sentences), and do not include speaker labels or stage directions.`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction: station.systemPrompt,
        store: false,
      });

      const replyText = interaction.output_text?.trim();
      if (!replyText) {
        res.status(502).json({
          error: 'The AI patient returned an empty response. Please try asking again.',
        });
        return;
      }

      res.json({ reply: replyText });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const statusCode = typeof errorObj?.status === 'number' && errorObj.status >= 400 && errorObj.status < 600
        ? errorObj.status
        : 500;
      const message = errorObj?.message || 'Unable to generate patient response right now.';
      console.error('[OSCE Chat Error]', statusCode, message);
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/qbank/generate', async (req, res) => {
    try {
      const { trackId, pattern, excludeLeads } = req.body as {
        trackId?: string | null;
        pattern?: string | null;
        excludeLeads?: unknown;
      };

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Generating fresh questions requires GEMINI_API_KEY to be configured in Settings > Secrets.',
        });
        return;
      }

      const book =
        trackId && trackId !== 'all'
          ? REFERENCE_BOOKS.find((b) => b.id === trackId)
          : REFERENCE_BOOKS[Math.floor(Math.random() * REFERENCE_BOOKS.length)];

      if (!book) {
        res.status(400).json({ error: 'Unknown reference book track.' });
        return;
      }

      const chosenPattern: QuestionPattern =
        pattern && pattern !== 'All' && VALID_PATTERNS.includes(pattern as QuestionPattern)
          ? (pattern as QuestionPattern)
          : VALID_PATTERNS[Math.floor(Math.random() * VALID_PATTERNS.length)];

      const safeExcludes = Array.isArray(excludeLeads)
        ? excludeLeads
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .slice(-30)
            .map((item) => item.trim().slice(0, 140))
        : [];

      const excludeSection =
        safeExcludes.length > 0
          ? `\n\nDo NOT repeat or closely paraphrase any of these previously seen topics/stems:\n${safeExcludes
              .map((line, i) => `${i + 1}. ${line}`)
              .join('\n')}`
          : '';

      const prompt = `Write ONE brand-new, high-yield AMC Part 1 / Australian medical exam single-best-answer MCQ strictly aligned with:
- Reference book / guideline: ${book.title} (${book.description})
- Question pattern: ${chosenPattern}
- Clinical realism: Include patient age, sex, presentation, vital signs/findings, and realistic Australian clinical terminology (e.g., paracetamol, adrenaline, salbutamol, eGFR, 000, GP, ED).
- Option quality: Provide exactly 5 plausible options labeled A, B, C, D, E with a single unambiguous best answer. Randomise which letter (A–E) is correct.${excludeSection}`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are a senior Australian Medical Council (AMC) medical examiner writing exam-grade MCQs grounded strictly in current Australian guidelines (Therapeutic Guidelines eTG, RACGP Red Book, AMH, RCH Clinical Practice Guidelines, John Murtagh General Practice 9th Edn, Talley & O\'Connor, RANZCOG, and RANZCP). Output strictly valid JSON matching the requested schema.',
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              specialty: { type: 'string' },
              pattern: { type: 'string', enum: VALID_PATTERNS },
              guideline: { type: 'string' },
              stem: { type: 'string' },
              leadIn: { type: 'string' },
              options: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    letter: { type: 'string', enum: OPTION_LETTERS },
                    text: { type: 'string' },
                  },
                  required: ['letter', 'text'],
                },
              },
              correctOption: { type: 'string', enum: OPTION_LETTERS },
              rationaleTitle: { type: 'string' },
              rationaleBody: { type: 'string' },
              rationalePoints: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    drugOrOption: { type: 'string' },
                    explanation: { type: 'string' },
                  },
                  required: ['drugOrOption', 'explanation'],
                },
              },
            },
            required: [
              'specialty',
              'pattern',
              'guideline',
              'stem',
              'leadIn',
              'options',
              'correctOption',
              'rationaleTitle',
              'rationaleBody',
              'rationalePoints',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'The question generator returned an empty response. Please try again.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as Partial<McqQuestion>;
      const validOptions =
        Array.isArray(parsed.options) &&
        parsed.options.length === 5 &&
        OPTION_LETTERS.every((ltr) =>
          parsed.options!.some(
            (o) => o && o.letter === ltr && typeof o.text === 'string' && o.text.trim().length > 0
          )
        );

      if (
        !validOptions ||
        !parsed.stem?.trim() ||
        !parsed.leadIn?.trim() ||
        !parsed.correctOption ||
        !OPTION_LETTERS.includes(parsed.correctOption)
      ) {
        res.status(502).json({
          error: 'Generated question did not meet exam format validation. Please try again.',
        });
        return;
      }

      const normalizedOptions = OPTION_LETTERS.map((ltr) => {
        const found = parsed.options!.find((o) => o.letter === ltr)!;
        return { letter: ltr, text: found.text.trim() };
      });

      const question: McqQuestion = {
        id: `gen-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        trackId: book.id,
        specialty: parsed.specialty?.trim() || 'Clinical Medicine',
        pattern: VALID_PATTERNS.includes(parsed.pattern as QuestionPattern)
          ? (parsed.pattern as QuestionPattern)
          : chosenPattern,
        guideline: parsed.guideline?.trim() || book.title,
        stem: parsed.stem.trim(),
        leadIn: parsed.leadIn.trim(),
        options: normalizedOptions,
        correctOption: parsed.correctOption,
        rationaleTitle: parsed.rationaleTitle?.trim() || `${book.title} Rationale`,
        rationaleBody: parsed.rationaleBody?.trim() || '',
        rationalePoints: Array.isArray(parsed.rationalePoints)
          ? parsed.rationalePoints
              .filter(
                (pt) =>
                  pt &&
                  typeof pt.drugOrOption === 'string' &&
                  typeof pt.explanation === 'string'
              )
              .slice(0, 5)
          : [],
        isGenerated: true,
      };

      res.json({ question });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const statusCode =
        typeof errorObj?.status === 'number' && errorObj.status >= 400 && errorObj.status < 600
          ? errorObj.status
          : 500;
      const message = errorObj?.message || 'Unable to generate a fresh question right now.';
      console.error('[QBank Generate Error]', statusCode, message);
      res.status(statusCode).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, '..', 'dist');
    const resolvedDist = fs.existsSync(path.join(distDir, 'index.html'))
      ? distDir
      : path.resolve(__dirname);
    app.use(express.static(resolvedDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(resolvedDist, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AMC MasterFLO server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
