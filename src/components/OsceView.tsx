import { type FormEvent, useEffect, useRef, useState } from 'react';
import { OSCE_STATIONS } from '../data/osceStations';
import { checkAiHealth, postAiJson } from '../lib/aiClient';
import type { AccountProgress, OsceMessage, RouteId } from '../types';

interface OsceViewProps {
  account: AccountProgress;
  onNavigate: (route: RouteId) => void;
  onCompleteStation: (stationId: string) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

export function OsceView({ account, onNavigate, onCompleteStation }: OsceViewProps) {
  const [stationIndex, setStationIndex] = useState(0);
  const station = OSCE_STATIONS[stationIndex];

  const [phase, setPhase] = useState<'reading' | 'assess'>('reading');
  const [remaining, setRemaining] = useState(120);
  const [running, setRunning] = useState(false);
  const [showDebrief, setShowDebrief] = useState(false);

  const [messages, setMessages] = useState<OsceMessage[]>([
    {
      id: `${station.id}-open`,
      role: 'patient',
      sender: station.patientName,
      text: station.openingLine,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [aiUnavailableReason, setAiUnavailableReason] = useState<string | null>(null);
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void checkAiHealth().then((status) => {
      if (active && !status.available) {
        setAiUnavailableReason(status.reason ?? 'AI patient responses are currently offline.');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const isCompleted = account.completedStationIds.includes(station.id);

  // Reset state cleanly when changing station
  const selectStation = (idx: number) => {
    const next = OSCE_STATIONS[idx];
    setStationIndex(idx);
    setPhase('reading');
    setRemaining(120);
    setRunning(false);
    setShowDebrief(false);
    setChatError(null);
    setInput('');
    setMessages([
      {
        id: `${next.id}-open`,
        role: 'patient',
        sender: next.patientName,
        text: next.openingLine,
      },
    ]);
  };

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const handlePhaseChange = (nextPhase: 'reading' | 'assess') => {
    setRunning(false);
    setPhase(nextPhase);
    setRemaining(nextPhase === 'reading' ? 120 : 480);
  };

  const formattedTime = `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(
    remaining % 60
  ).padStart(2, '0')}`;

  const timerLabel = remaining === 0 ? 'Time Up' : running ? 'Pause Timer' : remaining === (phase === 'reading' ? 120 : 480) ? 'Start Timer' : 'Resume Timer';

  const handleToggleVoice = () => {
    setVoiceNote(null);
    if (voiceActive) {
      recognitionRef.current?.stop();
      setVoiceActive(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setVoiceNote('Voice dictation is not supported in this browser — type your question below.');
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = 'en-AU';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setVoiceActive(false);
        setVoiceNote('Microphone input stopped. Check browser microphone permissions.');
      };
      rec.onend = () => {
        setVoiceActive(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setVoiceActive(true);
    } catch {
      setVoiceActive(false);
      setVoiceNote('Unable to start microphone dictation.');
    }
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setChatError(null);
    const candidateMsg: OsceMessage = {
      id: `c-${Date.now()}`,
      role: 'candidate',
      sender: 'Candidate (You)',
      text: trimmed,
    };

    const nextMessages = [...messages, candidateMsg];
    setMessages(nextMessages);
    setInput('');
    setSending(true);

    try {
      const result = await postAiJson<{ reply?: string }>('/api/osce/chat', {
        stationId: station.id,
        messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
      });
      if (!result.ok || !result.data.reply) {
        const msg = !result.ok
          ? result.error
          : 'Unable to reach the simulated patient right now.';
        setChatError(msg);
        if (!result.ok && (result.status === 503 || result.status === 404)) {
          setAiUnavailableReason(msg);
        }
        return;
      }

      setAiUnavailableReason(null);
      setMessages((prev) => [
        ...prev,
        {
          id: `p-${Date.now()}`,
          role: 'patient',
          sender: station.patientName,
          text: result.data.reply!,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Station Header & Timer Bar */}
      <header className="flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-gutter-xs font-label text-label-md text-light-secondary hover:underline w-fit"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Dashboard</span>
          </button>

          {/* Station Switcher */}
          <div className="flex flex-wrap items-center gap-1 p-0.5 rounded border border-light-outline-variant bg-light-surface-container-lowest">
            {OSCE_STATIONS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => selectStation(idx)}
                className={`px-2.5 py-1 rounded-sm font-label text-label-sm transition-colors duration-state-change whitespace-nowrap ${
                  idx === stationIndex
                    ? 'bg-light-secondary-container text-light-on-secondary-container'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
                }`}
              >
                Station {s.stationNumber}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-md text-light-on-surface">
              {station.title}
            </h1>
            <p className="font-title text-body-md italic text-light-on-surface-variant">
              {station.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            <div className="inline-flex rounded border border-light-outline-variant bg-light-surface-container-lowest p-0.5">
              <button
                type="button"
                onClick={() => handlePhaseChange('reading')}
                className={`px-3 py-1 rounded-sm font-label text-label-sm transition-colors duration-state-change whitespace-nowrap ${
                  phase === 'reading'
                    ? 'bg-light-secondary-container text-light-on-secondary-container'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
                }`}
              >
                2m Reading
              </button>
              <button
                type="button"
                onClick={() => handlePhaseChange('assess')}
                className={`px-3 py-1 rounded-sm font-label text-label-sm transition-colors duration-state-change whitespace-nowrap ${
                  phase === 'assess'
                    ? 'bg-light-secondary-container text-light-on-secondary-container'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
                }`}
              >
                8m Assessment
              </button>
            </div>

            <span className="px-3 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-sm text-light-primary tabular-nums whitespace-nowrap">
              {formattedTime}
            </span>

            <button
              type="button"
              onClick={() => {
                if (remaining === 0) {
                  setRemaining(phase === 'reading' ? 120 : 480);
                  setRunning(true);
                } else {
                  setRunning((r) => !r);
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
            >
              <span>{timerLabel}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Two-Column Station Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 items-start gap-gutter-lg">
        {/* Left Column: Candidate Brief & Video Debrief */}
        <section className="lg:col-span-5 flex flex-col gap-gutter-md">
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
              <h2 className="font-title text-title-md text-light-on-surface">
                Candidate Instructions
              </h2>
              <span className="font-label text-label-sm text-light-secondary whitespace-nowrap">
                {station.typeLabel}
              </span>
            </header>

            <p className="font-body text-body-md text-light-on-surface text-pretty">
              {station.brief}
            </p>

            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-label text-label-md text-light-on-surface">
                Your tasks:
              </h3>
              <ul className="flex flex-col gap-gutter-xs pl-gutter-md list-disc font-body text-body-sm text-light-on-surface-variant">
                {station.tasks.map((task) => (
                  <li key={task}>{task}</li>
                ))}
              </ul>
            </div>

            <footer className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-sm">
              <button
                type="button"
                onClick={() => setShowDebrief((prev) => !prev)}
                className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container transition-colors duration-state-change"
              >
                <span
                  className="material-symbols-outlined text-title-md text-light-secondary"
                  aria-hidden="true"
                >
                  smart_display
                </span>
                <span>Video Explanation &amp; Marking Guide</span>
              </button>

              <button
                type="button"
                onClick={() => onCompleteStation(station.id)}
                disabled={isCompleted}
                className={`w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 rounded font-label text-label-sm transition-colors duration-state-change ${
                  isCompleted
                    ? 'bg-success-container text-on-success-container cursor-default'
                    : 'bg-light-secondary-container text-light-on-secondary-container hover:bg-light-secondary hover:text-light-on-secondary'
                }`}
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  {isCompleted ? 'check_circle' : 'task_alt'}
                </span>
                <span>
                  {isCompleted ? 'Station Logged in Progress' : 'Log Station Completed (+25 XP)'}
                </span>
              </button>
            </footer>
          </article>

          {showDebrief && (
            <article className="bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-lg flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-md text-light-primary">
                {station.markingGuideTitle}
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                {station.markingGuideBody}
              </p>
            </article>
          )}
        </section>

        {/* Right Column: Voice + Text Consultation */}
        <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
            <div className="flex flex-col gap-0.5">
              <h2 className="font-title text-title-md text-light-on-surface">
                {station.patientName} — Simulated Patient
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Voice + Text Consultation
              </p>
            </div>
            <button
              type="button"
              aria-pressed={voiceActive}
              onClick={handleToggleVoice}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-label text-label-sm transition-colors duration-state-change whitespace-nowrap ${
                voiceActive
                  ? 'bg-light-secondary text-light-on-secondary'
                  : 'bg-light-secondary-container text-light-on-secondary-container hover:bg-light-secondary hover:text-light-on-secondary'
              }`}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                {voiceActive ? 'mic_off' : 'mic'}
              </span>
              <span>{voiceActive ? 'Listening...' : 'Voice Ready'}</span>
            </button>
          </header>

          {voiceNote && (
            <p className="font-body text-body-sm text-light-on-surface-variant bg-light-surface-container-low rounded px-gutter-md py-gutter-xs">
              {voiceNote}
            </p>
          )}

          {/* Transcript */}
          <div className="flex flex-col gap-gutter-sm min-h-64 max-h-96 overflow-y-auto pr-gutter-xs">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded p-gutter-md flex flex-col gap-gutter-xs ${
                  msg.role === 'candidate'
                    ? 'bg-light-surface-container-low ml-8'
                    : 'bg-light-secondary-container/40 mr-8'
                }`}
              >
                <span
                  className={`font-label text-label-sm ${
                    msg.role === 'candidate' ? 'text-light-primary' : 'text-light-secondary'
                  }`}
                >
                  {msg.sender}
                </span>
                <p
                  className={`font-body text-body-md text-light-on-surface ${
                    msg.role === 'patient' ? 'italic' : ''
                  }`}
                >
                  {msg.text}
                </p>
              </div>
            ))}

            {sending && (
              <div className="bg-light-surface-container-low rounded p-gutter-md mr-8 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-light-secondary">
                  {station.patientName}
                </span>
                <p className="font-body text-body-sm italic text-light-on-surface-variant">
                  Responding...
                </p>
              </div>
            )}
            <div ref={transcriptEndRef} />
          </div>

          {chatError ? (
            <p
              role="alert"
              className="font-body text-body-sm text-light-error bg-light-error-container/50 rounded px-gutter-md py-gutter-sm"
            >
              {chatError}
            </p>
          ) : (
            aiUnavailableReason && (
              <p className="font-body text-body-sm text-light-on-surface-variant bg-light-surface-container-low border border-light-outline-variant rounded px-gutter-md py-gutter-sm">
                {aiUnavailableReason}
              </p>
            )
          )}

          {/* Composer */}
          <form
            onSubmit={handleSend}
            className="flex items-center gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant"
          >
            <label className="sr-only" htmlFor="osce-input">
              Ask the patient a question
            </label>
            <input
              id="osce-input"
              type="text"
              value={input}
              disabled={sending}
              onChange={(e) => setInput(e.target.value)}
              placeholder={station.placeholder}
              className="flex-1 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-secondary focus:ring-2 focus:ring-light-secondary/20 focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors duration-state-change shrink-0 disabled:opacity-50"
            >
              <span>{sending ? 'Sending...' : 'Send'}</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
