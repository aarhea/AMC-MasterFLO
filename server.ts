import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { OSCE_STATIONS } from './src/data/osceStations.ts';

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
