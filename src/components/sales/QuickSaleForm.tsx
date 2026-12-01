import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Mic,
  Minus,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Square,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatPKR } from '../../lib/format';
import { createSaleEntry } from '../../lib/salesService';
import {
  normalizeVoicePreview,
  parseVoiceSaleCommand,
} from '../../lib/voiceParser';
import { PaymentMode, SaleDraft, SaleEntry, ServiceItem } from '../../types';

interface QuickSaleFormProps {
  services: ServiceItem[];
  recentSales?: SaleEntry[];
  onSaved: (message: string) => void;
  onError: (message: string) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const QUICK_POPULAR_IDS = [
  'photocopy-a4',
  'bw-print-a4',
  'color-print-a4',
  'lamination-soft',
  'lamination-hard',
  'passport-pics',
  'nadra-biometric',
  'pvc-card',
  'spiral-binding',
];

const QUICK_QTY_PRESETS = [2, 5, 10, 20, 50];
const EXPRESS_MODE_KEY = 'nd_sales_express_mode';
const VOICE_LANG_KEY = 'nd_sales_voice_lang';
type VoiceLang = 'ur-PK' | 'en-PK';

export const QuickSaleForm: React.FC<QuickSaleFormProps> = ({
  services,
  recentSales = [],
  onSaved,
  onError,
}) => {
  const { user, device } = useAuth();
  const serviceInputRef = useRef<HTMLInputElement>(null);
  const rateInputRef = useRef<HTMLInputElement>(null);

  const [expressMode, setExpressMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(EXPRESS_MODE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [lastLoggedDraft, setLastLoggedDraft] = useState<SaleDraft | null>(null);

  // Voice entry state
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);
  const [voiceLang, setVoiceLang] = useState<VoiceLang>(() => {
    try {
      return localStorage.getItem(VOICE_LANG_KEY) === 'en-PK' ? 'en-PK' : 'ur-PK';
    } catch {
      return 'ur-PK';
    }
  });
  const [isListening, setIsListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [voiceFilledFrom, setVoiceFilledFrom] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTranscriptRef = useRef('');
  const interimTranscriptRef = useRef('');
  const voiceHandledRef = useRef(false);

  const activeServices = useMemo(
    () => services.filter((s) => s.active),
    [services]
  );

  // Rank frequent services by real usage in recentSales, backfilled with shop defaults
  const popularServices = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of recentSales) {
      if (s.serviceId) {
        counts.set(s.serviceId, (counts.get(s.serviceId) || 0) + 1);
      }
    }

    const byId = new Map(activeServices.map((s) => [s.id, s]));
    const rankedIds = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id)
      .filter((id) => byId.has(id));

    const combined: ServiceItem[] = [];
    const seen = new Set<string>();

    for (const id of [...rankedIds, ...QUICK_POPULAR_IDS]) {
      if (seen.has(id)) continue;
      const srv = byId.get(id);
      if (srv) {
        seen.add(id);
        combined.push(srv);
      }
      if (combined.length >= 9) break;
    }
    return combined;
  }, [activeServices, recentSales]);

  const repeatCandidate: SaleDraft | null = useMemo(() => {
    if (lastLoggedDraft) return lastLoggedDraft;
    const latest = recentSales[0];
    if (!latest) return null;
    return {
      serviceName: latest.serviceName,
      serviceId: latest.serviceId,
      category: latest.category,
      isCustom: latest.isCustom,
      qty: latest.qty,
      unitPrice: latest.unitPrice,
      calculatedPrice: latest.calculatedPrice,
      finalPrice: latest.finalPrice,
      discountAmount: latest.discountAmount,
      paymentMode: latest.paymentMode,
      note: latest.note,
    };
  }, [lastLoggedDraft, recentSales]);

  const [serviceInput, setServiceInput] = useState('');
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);

  const [qty, setQty] = useState<number>(1);
  const [unitPriceInput, setUnitPriceInput] = useState<string>('');
  const [discountedPriceInput, setDiscountedPriceInput] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Global keyboard shortcut: press "/" outside inputs to focus Service search
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.key !== '/') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      serviceInputRef.current?.focus();
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
    };
  }, []);

  const toggleExpressMode = () => {
    setExpressMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(EXPRESS_MODE_KEY, String(next));
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const applyParsedVoice = useCallback(
    (transcript: string) => {
      const clean = transcript.trim();
      if (!clean) {
        onError('Koi aawaz detect nahi hui, dobara try karein.');
        return;
      }

      const parsed = parseVoiceSaleCommand(clean, activeServices);
      setServiceInput(parsed.serviceName);
      setSelectedService(parsed.matchedService);
      setDropdownOpen(false);
      setQty(parsed.qty);

      if (parsed.unitPrice !== null && parsed.unitPrice > 0) {
        setUnitPriceInput(String(parsed.unitPrice));
      } else {
        setUnitPriceInput('');
      }

      if (parsed.discountedPrice !== null && parsed.discountedPrice >= 0) {
        setDiscountedPriceInput(String(parsed.discountedPrice));
        setExtrasOpen(true);
      } else {
        setDiscountedPriceInput('');
      }

      if (parsed.paymentMode) {
        setPaymentMode(parsed.paymentMode);
      }

      setVoiceFilledFrom(parsed.normalizedTranscript || clean);

      if (parsed.unitPrice === null || parsed.unitPrice <= 0) {
        setTimeout(() => rateInputRef.current?.focus(), 60);
      }

      const previewTotal =
        parsed.discountedPrice !== null
          ? parsed.discountedPrice
          : (parsed.unitPrice || 0) * parsed.qty;
      onSaved(
        `🎤 Filled: ${parsed.serviceName} ×${parsed.qty}${
          previewTotal > 0 ? ` — ${formatPKR(previewTotal)}` : ''
        }`
      );
    },
    [activeServices, onError, onSaved]
  );

  const startVoiceEntry = (overrideLang?: VoiceLang) => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      onError('Is browser mein Voice recognition support nahi hai. Chrome ya Safari use karein.');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      onError('Voice recognition ke liye internet connection zaroori hai.');
      return;
    }

    const activeLang = overrideLang || voiceLang;
    const prevRec = recognitionRef.current;
    finalTranscriptRef.current = '';
    interimTranscriptRef.current = '';
    voiceHandledRef.current = false;
    setLiveTranscript('');
    setVoiceFilledFrom(null);

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = activeLang;
    recognitionRef.current = rec;
    prevRec?.abort();

    rec.onresult = (event) => {
      if (recognitionRef.current !== rec) return;
      let finals = '';
      let interims = '';
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0]?.transcript || '';
        if (res.isFinal) {
          finals += `${txt} `;
        } else {
          interims += `${txt} `;
        }
      }
      finalTranscriptRef.current = finals.trim();
      interimTranscriptRef.current = interims.trim();
      const combinedRaw = `${finals} ${interims}`.replace(/\s+/g, ' ').trim();
      setLiveTranscript(normalizeVoicePreview(combinedRaw));
    };

    rec.onerror = (event) => {
      if (recognitionRef.current !== rec) return;
      if (event.error === 'aborted' || voiceHandledRef.current) return;
      if (event.error === 'language-not-supported' && activeLang === 'ur-PK') {
        handleVoiceLangChange('en-PK', false);
        startVoiceEntry('en-PK');
        return;
      }
      voiceHandledRef.current = true;
      setIsListening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        onError('Microphone permission allow karein.');
      } else if (event.error === 'network') {
        onError('Voice ke liye internet connection check karein.');
      } else if (event.error === 'no-speech') {
        onError('Koi aawaz nahi sunai di, dobara try karein.');
      } else {
        onError(`Voice error: ${event.error}`);
      }
    };

    rec.onend = () => {
      if (recognitionRef.current !== rec) return;
      setIsListening(false);
      if (!voiceHandledRef.current) {
        const combined = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
        voiceHandledRef.current = true;
        if (combined) {
          applyParsedVoice(combined);
        }
      }
    };

    try {
      rec.start();
      setIsListening(true);
    } catch {
      if (recognitionRef.current === rec) {
        recognitionRef.current = null;
        onError('Mic start nahi ho saka, dobara tap karein.');
        setIsListening(false);
      }
    }
  };

  const handleVoiceLangChange = (nextLang: VoiceLang, restartIfListening = true) => {
    setVoiceLang(nextLang);
    try {
      localStorage.setItem(VOICE_LANG_KEY, nextLang);
    } catch {
      // Ignore storage errors
    }
    if (restartIfListening && isListening) {
      startVoiceEntry(nextLang);
    }
  };

  const finishVoiceEntry = () => {
    if (voiceHandledRef.current) return;
    voiceHandledRef.current = true;
    const combined = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
    setIsListening(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop error if already stopped
    }
    applyParsedVoice(combined);
  };

  const cancelVoiceEntry = () => {
    voiceHandledRef.current = true;
    setIsListening(false);
    setLiveTranscript('');
    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore abort error
    }
  };

  const suggestions = useMemo(() => {
    const q = serviceInput.trim().toLowerCase();
    if (!q) return activeServices.slice(0, 12);

    const scored = activeServices
      .map((srv) => {
        const nameLower = srv.name.toLowerCase();
        const catLower = srv.category.toLowerCase();
        const aliases = (srv.aliases || []).map((a) => a.toLowerCase());

        let score = 0;
        if (nameLower === q) score = 100;
        else if (nameLower.startsWith(q)) score = 80;
        else if (aliases.some((a) => a.startsWith(q))) score = 70;
        else if (nameLower.includes(q)) score = 50;
        else if (aliases.some((a) => a.includes(q))) score = 40;
        else if (catLower.includes(q)) score = 20;

        return { srv, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.srv.sortOrder - b.srv.sortOrder);

    return scored.slice(0, 10).map((x) => x.srv);
  }, [activeServices, serviceInput]);

  const resetForm = () => {
    setServiceInput('');
    setSelectedService(null);
    setQty(1);
    setUnitPriceInput('');
    setDiscountedPriceInput('');
    setPaymentMode('cash');
    setNote('');
    setVoiceFilledFrom(null);
    setExtrasOpen(false);
    setDropdownOpen(false);
    setTimeout(() => serviceInputRef.current?.focus(), 50);
  };

  const submitDraft = async (draft: SaleDraft, prefix = 'Saved') => {
    if (submitting || !user || !device) return;
    setSubmitting(true);
    try {
      await createSaleEntry(draft, {
        deviceId: device.id,
        deviceName: device.name,
        userId: user.uid,
        username: user.username,
      });
      setLastLoggedDraft(draft);
      const msg = `${prefix}: ${draft.serviceName} ×${draft.qty} — ${formatPKR(draft.finalPrice)}`;
      resetForm();
      onSaved(msg);
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : 'Entry save nahi ho saki. Dobara try karein.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectCatalogService = (srv: ServiceItem) => {
    setSelectedService(srv);
    setServiceInput(srv.name);
    setDropdownOpen(false);
    setHighlightIndex(0);
    setVoiceFilledFrom(null);
    if (srv.isVariablePrice) {
      setUnitPriceInput('');
      setTimeout(() => rateInputRef.current?.focus(), 60);
    } else {
      setUnitPriceInput(String(srv.unitPrice));
    }
    setDiscountedPriceInput('');
  };

  const handlePopularTap = (srv: ServiceItem) => {
    if (expressMode && !srv.isVariablePrice && srv.unitPrice > 0) {
      const draft: SaleDraft = {
        serviceName: srv.name,
        serviceId: srv.id,
        category: srv.category,
        isCustom: false,
        qty: 1,
        unitPrice: srv.unitPrice,
        calculatedPrice: srv.unitPrice,
        finalPrice: srv.unitPrice,
        discountAmount: 0,
        paymentMode,
        note: '',
      };
      void submitDraft(draft, '⚡ Express Saved');
      return;
    }
    selectCatalogService(srv);
  };

  const handleRepeatLast = () => {
    if (!repeatCandidate || submitting) return;
    void submitDraft(repeatCandidate, '🔁 Repeated');
  };

  const handleServiceTextChange = (val: string) => {
    setServiceInput(val);
    setDropdownOpen(true);
    setHighlightIndex(0);
    setVoiceFilledFrom(null);
    if (selectedService && val.trim() !== selectedService.name) {
      setSelectedService(null);
      setUnitPriceInput('');
      setDiscountedPriceInput('');
    }
  };

  const handleServiceKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIndex((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && dropdownOpen && !selectedService) {
      const target = suggestions[highlightIndex];
      if (target && serviceInput.trim().length > 0) {
        e.preventDefault();
        selectCatalogService(target);
      }
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
    }
  };

  const numericUnitPrice = Math.max(0, Number(unitPriceInput) || 0);
  const safeQty = Math.max(1, Math.floor(qty) || 1);
  const calculatedPrice = Math.round(numericUnitPrice * safeQty);

  const hasDiscountInput = discountedPriceInput.trim() !== '';
  const parsedDiscounted = hasDiscountInput
    ? Math.max(0, Number(discountedPriceInput) || 0)
    : calculatedPrice;

  const isDiscountHigherThanTotal =
    hasDiscountInput && parsedDiscounted > calculatedPrice && calculatedPrice > 0;

  const finalPrice = hasDiscountInput ? Math.round(parsedDiscounted) : calculatedPrice;
  const discountAmount = Math.max(0, calculatedPrice - finalPrice);

  const handleDirectSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !user || !device) return;

    const cleanName = serviceInput.trim();
    if (!cleanName) {
      onError('Pehle kaam / service ka naam likhein ya list se select karein.');
      serviceInputRef.current?.focus();
      return;
    }

    if ((unitPriceInput.trim() === '' || numericUnitPrice <= 0) && finalPrice <= 0) {
      onError('Rate / Price enter karein.');
      rateInputRef.current?.focus();
      return;
    }

    if (isDiscountHigherThanTotal) {
      onError(
        'Discounted price calculated price se kam honi chahiye. Zyada ke liye upar Rate edit kar dein.'
      );
      return;
    }

    const effectiveCalculated = calculatedPrice > 0 ? calculatedPrice : finalPrice;
    const effectiveUnit =
      numericUnitPrice > 0
        ? numericUnitPrice
        : Math.round(effectiveCalculated / safeQty);

    const draft: SaleDraft = {
      serviceName: cleanName,
      serviceId: selectedService ? selectedService.id : null,
      category: selectedService ? selectedService.category : 'Custom',
      isCustom: !selectedService,
      qty: safeQty,
      unitPrice: effectiveUnit,
      calculatedPrice: effectiveCalculated,
      finalPrice,
      discountAmount: Math.max(0, effectiveCalculated - finalPrice),
      paymentMode,
      note: note.trim(),
    };

    await submitDraft(draft, 'Saved');
  };

  return (
    <div className="glass-card rounded-2xl p-3.5 sm:p-6 shadow-card space-y-3 sm:space-y-4">
      {/* Header + Voice Button + Express Mode Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-cream flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-gold shrink-0" />
            <span className="truncate">Quick Sale Entry</span>
          </h2>
          <p className="text-[11px] text-dim hidden sm:block">
            Voice ya typing se entry karein · <span className="font-mono text-cream/80">Enter</span> to save · <span className="font-mono text-cream/80">/</span> to search
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {speechSupported && !isListening && (
            <button
              type="button"
              onClick={() => startVoiceEntry()}
              className="px-2.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center gap-1.5 transition active:scale-95"
            >
              <Mic className="w-3.5 h-3.5 text-sky-300" />
              <span>Voice</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleExpressMode}
            title="On karne par Frequent Service tap karte hi 1-tap mein save ho jati hai"
            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition ${
              expressMode
                ? 'bg-gold/20 border-gold text-gold2 shadow-glow'
                : 'bg-[#040d1a] border-white/15 text-dim hover:text-cream'
            }`}
          >
            <Zap className={`w-3.5 h-3.5 ${expressMode ? 'text-gold fill-gold' : ''}`} />
            <span>1-Tap</span>
          </button>

          {serviceInput && (
            <button
              type="button"
              onClick={resetForm}
              aria-label="Clear form"
              className="text-xs text-dim hover:text-cream flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white/5 border border-white/10"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Live Voice Listening Panel */}
      {isListening && (
        <div className="rounded-xl bg-sky-950/50 border border-sky-400/40 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
              <span className="text-xs font-bold text-sky-200">
                Listening ({voiceLang === 'ur-PK' ? 'Urdu + EN' : 'EN Only'})...
              </span>
            </div>

            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#040d1a] border border-white/10">
              <button
                type="button"
                onClick={() => handleVoiceLangChange('ur-PK')}
                className={`px-2 py-1 rounded-md text-[10px] font-bold transition ${
                  voiceLang === 'ur-PK'
                    ? 'bg-gold text-navy'
                    : 'text-dim hover:text-cream'
                }`}
              >
                Urdu + EN
              </button>
              <button
                type="button"
                onClick={() => handleVoiceLangChange('en-PK')}
                className={`px-2 py-1 rounded-md text-[10px] font-bold transition ${
                  voiceLang === 'en-PK'
                    ? 'bg-sky-400 text-navy'
                    : 'text-dim hover:text-cream'
                }`}
              >
                EN Only
              </button>
            </div>
          </div>

          <div className="rounded-lg bg-[#040d1a]/90 border border-white/10 px-3 py-2 min-h-[38px] text-sm text-cream font-medium">
            {liveTranscript || (
              <span className="text-dim/70 text-xs">
                Urdu ya English mein bolein: &quot;color print quantity 5 discounted price 200&quot;...
              </span>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={cancelVoiceEntry}
              className="px-3 py-2 rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-dim hover:text-cream"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={finishVoiceEntry}
              className="px-4 py-2 rounded-xl bg-gold hover:bg-gold2 text-navy text-xs font-bold shadow-glow flex items-center gap-1.5"
            >
              <Square className="w-3.5 h-3.5 fill-navy" />
              <span>Done &amp; Fill</span>
            </button>
          </div>
        </div>
      )}

      {/* Voice Filled Transcript Pill */}
      {voiceFilledFrom && !isListening && (
        <div className="rounded-lg bg-sky-500/10 border border-sky-500/25 px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] text-sky-200">
          <span className="truncate">
            <strong className="text-sky-300">🎤 Heard:</strong> &quot;{voiceFilledFrom}&quot;
          </span>
          <button
            type="button"
            onClick={() => setVoiceFilledFrom(null)}
            className="text-sky-300/70 hover:text-sky-100 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 1-Tap Repeat Last Entry */}
      {repeatCandidate && !serviceInput && !isListening && (
        <button
          type="button"
          disabled={submitting}
          onClick={handleRepeatLast}
          className="w-full rounded-xl bg-gold/10 hover:bg-gold/20 active:scale-[0.99] disabled:opacity-60 border border-gold/30 px-3 py-1.5 flex items-center justify-between gap-2 text-left transition"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Repeat className="w-3.5 h-3.5 text-gold shrink-0" />
            <span className="text-xs text-cream truncate">
              Repeat: <strong className="text-gold2">{repeatCandidate.serviceName}</strong>{' '}
              <span className="font-mono">×{repeatCandidate.qty}</span>
            </span>
          </div>
          <span className="text-xs font-mono font-bold text-gold shrink-0">
            {formatPKR(repeatCandidate.finalPrice)}
          </span>
        </button>
      )}

      {/* Compact Single-Row Horizontal Scroll Frequent Services (saves vertical space) */}
      {popularServices.length > 0 && !selectedService && !serviceInput && !isListening && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <span className="text-[10px] uppercase tracking-wider text-dim font-semibold shrink-0 pr-0.5">
            {expressMode ? '⚡' : 'Quick:'}
          </span>
          {popularServices.map((srv) => (
            <button
              key={srv.id}
              type="button"
              disabled={submitting}
              onClick={() => handlePopularTap(srv)}
              className={`shrink-0 h-8 text-xs px-2.5 rounded-lg active:scale-95 border transition flex items-center gap-1.5 ${
                expressMode && !srv.isVariablePrice && srv.unitPrice > 0
                  ? 'bg-gold/10 hover:bg-gold/20 border-gold/35 text-cream'
                  : 'bg-[#040d1a] hover:bg-gold/15 border-white/10 hover:border-gold/40 text-cream/90'
              }`}
            >
              {expressMode && !srv.isVariablePrice && srv.unitPrice > 0 && (
                <Zap className="w-3 h-3 text-gold shrink-0" />
              )}
              <span className="whitespace-nowrap">{srv.name}</span>
              <span className="text-[11px] font-mono text-gold">
                {srv.isVariablePrice ? 'Manual' : `${srv.unitPrice}${srv.isEditableDefault ? '+' : ''}`}
              </span>
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleDirectSave} className="space-y-3">
        {/* Service Search / Custom Input + Inline Mic Trigger */}
        <div className="relative">
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-dim">
              1. Kaam / Service Name *
            </label>
            {serviceInput.trim() && (
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                  selectedService
                    ? 'bg-gold/15 text-gold2 border border-gold/30'
                    : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                }`}
              >
                {selectedService ? selectedService.category : 'Custom Work'}
              </span>
            )}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={serviceInputRef}
              type="text"
              value={serviceInput}
              onFocus={() => setDropdownOpen(true)}
              onBlur={() => setTimeout(() => setDropdownOpen(false), 180)}
              onChange={(e) => handleServiceTextChange(e.target.value)}
              onKeyDown={handleServiceKeyDown}
              placeholder="Type: photocopy, pvc, affidavit, ya mic tap karein..."
              className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl pl-10 pr-20 py-3 text-base text-cream placeholder:text-dim/50 outline-none transition"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {serviceInput && (
                <button
                  type="button"
                  onClick={() => {
                    setServiceInput('');
                    setSelectedService(null);
                    setUnitPriceInput('');
                    setDiscountedPriceInput('');
                    setVoiceFilledFrom(null);
                    serviceInputRef.current?.focus();
                  }}
                  aria-label="Clear service input"
                  className="text-dim hover:text-cream p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              {speechSupported && (
                <button
                  type="button"
                  onClick={isListening ? finishVoiceEntry : () => startVoiceEntry()}
                  aria-label={isListening ? 'Stop and fill voice' : 'Start voice entry'}
                  className={`p-1.5 rounded-lg transition ${
                    isListening
                      ? 'bg-red-500/25 text-red-300 animate-pulse'
                      : 'text-sky-300 hover:bg-sky-500/15'
                  }`}
                >
                  <Mic className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Autocomplete Dropdown */}
          {dropdownOpen && (
            <div className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl bg-[#071628] border border-white/15 shadow-card max-h-60 overflow-y-auto divide-y divide-white/5">
              {suggestions.length > 0 ? (
                suggestions.map((srv, idx) => (
                  <button
                    key={srv.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectCatalogService(srv);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition ${
                      idx === highlightIndex
                        ? 'bg-gold/15 text-cream'
                        : 'hover:bg-white/5 text-cream/90'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{srv.name}</p>
                      <p className="text-[11px] text-dim flex items-center gap-1">
                        <Tag className="w-3 h-3 text-gold/70" />
                        {srv.category}
                        {srv.unitLabel ? ` · per ${srv.unitLabel}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#040d1a] border border-white/10 text-gold">
                      {srv.isVariablePrice
                        ? 'Manual'
                        : `Rs. ${srv.unitPrice.toLocaleString('en-PK')}${srv.isEditableDefault ? '+' : ''}`}
                    </span>
                  </button>
                ))
              ) : (
                <div className="px-4 py-3 text-xs text-sky-300">
                  No preset match —{' '}
                  <strong className="text-cream">&quot;{serviceInput.trim()}&quot;</strong> custom kaam ke taur par save hoga.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Compact 2-Column Row on Mobile & Desktop: Qty + Editable Rate */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          {/* Qty + Quick Presets */}
          <div>
            <label className="block text-xs font-medium text-dim mb-1">
              2. Quantity
            </label>
            <div className="flex items-center bg-[#040d1a] border border-white/15 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="px-3 py-2.5 text-dim hover:text-cream hover:bg-white/5 transition"
                aria-label="Decrease quantity"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="number"
                min={1}
                inputMode="numeric"
                value={qty}
                onChange={(e) => setQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-full bg-transparent text-center font-mono text-base font-bold text-cream py-2.5 outline-none"
              />
              <button
                type="button"
                onClick={() => setQty((q) => q + 1)}
                className="px-3 py-2.5 text-dim hover:text-cream hover:bg-white/5 transition"
                aria-label="Increase quantity"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-1 mt-1.5 overflow-x-auto no-scrollbar">
              {QUICK_QTY_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setQty(preset)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold border transition shrink-0 ${
                    qty === preset
                      ? 'bg-gold/20 border-gold text-gold2'
                      : 'bg-[#040d1a] border-white/10 text-dim hover:text-cream'
                  }`}
                >
                  ×{preset}
                </button>
              ))}
            </div>
          </div>

          {/* Editable Unit Rate */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-dim">
                3. Rate (Editable)
              </label>
              {calculatedPrice > 0 && (
                <span className="text-[10px] font-mono text-emerald-300">
                  ={formatPKR(calculatedPrice)}
                </span>
              )}
            </div>
            <input
              ref={rateInputRef}
              type="number"
              min={0}
              inputMode="numeric"
              value={unitPriceInput}
              onChange={(e) => setUnitPriceInput(e.target.value)}
              placeholder={selectedService?.isVariablePrice ? 'Enter rate' : '0'}
              className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 font-mono text-base font-semibold text-gold outline-none transition"
            />
            <p className="text-[10px] text-dim mt-1.5 truncate">
              Per unit rate (editable)
            </p>
          </div>
        </div>

        {/* Compact Payment Toggle + Collapsible Discount/Note */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="grid grid-cols-2 gap-1.5 flex-1 min-w-[190px]">
            <button
              type="button"
              onClick={() => setPaymentMode('cash')}
              className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
                paymentMode === 'cash'
                  ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                  : 'bg-[#040d1a] border-white/10 text-dim hover:text-cream'
              }`}
            >
              <Banknote className="w-4 h-4" /> Cash
            </button>
            <button
              type="button"
              onClick={() => setPaymentMode('online')}
              className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
                paymentMode === 'online'
                  ? 'bg-sky-500/15 border-sky-500/60 text-sky-300'
                  : 'bg-[#040d1a] border-white/10 text-dim hover:text-cream'
              }`}
            >
              <CreditCard className="w-4 h-4" /> Online
            </button>
          </div>

          <button
            type="button"
            onClick={() => setExtrasOpen((o) => !o)}
            className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
              extrasOpen || discountAmount > 0 || note.trim()
                ? 'bg-gold/15 border-gold/40 text-gold2'
                : 'bg-[#040d1a] border-white/10 text-dim hover:text-cream'
            }`}
          >
            <span>+ Discount / Note</span>
            {extrasOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {/* Collapsible Discount & Note */}
        {extrasOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-dim">
                  Discounted Price (Optional)
                </label>
                {discountAmount > 0 && (
                  <span className="text-[11px] font-mono text-gold">
                    -{formatPKR(discountAmount)}
                  </span>
                )}
              </div>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={discountedPriceInput}
                onChange={(e) => setDiscountedPriceInput(e.target.value)}
                placeholder={
                  calculatedPrice > 0
                    ? `Default ${formatPKR(calculatedPrice)}`
                    : 'Final discounted price'
                }
                className={`w-full bg-[#040d1a] border rounded-xl px-3.5 py-2.5 font-mono text-base text-cream placeholder:text-dim/50 outline-none transition ${
                  isDiscountHigherThanTotal
                    ? 'border-red-500/60 focus:border-red-400'
                    : 'border-white/15 focus:border-gold'
                }`}
              />
              {isDiscountHigherThanTotal && (
                <p className="text-[11px] text-red-300 mt-1">
                  Calculated amount se kam honi chahiye.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-dim mb-1">
                Note (Optional)
              </label>
              <input
                type="text"
                maxLength={140}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Customer name, size, reference..."
                className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-cream placeholder:text-dim/50 outline-none transition"
              />
            </div>
          </div>
        )}

        {/* Final Payable Bar & Direct Save */}
        <div className="pt-2.5 flex items-center justify-between gap-3 border-t border-white/10">
          <div>
            <span className="text-[11px] text-dim block">Final Amount</span>
            <div className="flex items-baseline gap-2">
              <span className="text-xl sm:text-2xl font-mono font-bold text-gold">
                {formatPKR(finalPrice)}
              </span>
              {discountAmount > 0 && (
                <span className="text-xs font-mono line-through text-dim">
                  {formatPKR(calculatedPrice)}
                </span>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="py-3 px-5 sm:px-7 rounded-xl bg-gold hover:bg-gold2 active:scale-[0.98] disabled:opacity-60 text-navy font-bold text-sm shadow-glow transition flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? 'Saving...' : 'Save Sale'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
