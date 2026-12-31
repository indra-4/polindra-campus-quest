import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useGameStore } from '../store/gameStore';
import { askSara } from '../utils/api';
import { playClickSound } from '../utils/sound';
import { IconChat, IconCompass, IconMinus } from './GameIcons';

interface ChatMessage {
  id: string;
  sender: 'sara' | 'user';
  text: string;
  recommendedBuildingId?: string | null;
  recommendedBuildingName?: string | null;
  isError?: boolean;
}

const QUICK_CHIPS = [
  'Cara urus surat aktif kuliah?',
  'Lokasi Lab TI dimana?',
  'Fasilitas Student Center?',
];

const INITIAL_GREETING: ChatMessage = {
  id: 'welcome',
  sender: 'sara',
  text: 'Halo! Aku SARA, pemandu AI kampus Polindra. Tanya saja seputar layanan BAAK, laboratorium, ormawa, atau lokasi gedung — nanti aku bantu arahkan rute A* juga!',
};

export function SaraChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_GREETING]);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const playerName = useGameStore((state) => state.playerName);
  const setDestinationBuildingId = useGameStore((state) => state.setDestinationBuildingId);

  useEffect(() => {
    if (isOpen) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen]);

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || isLoading) return;

    playClickSound();
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: question,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const data = await askSara(question, playerName);
      setMessages((prev) => [
        ...prev,
        {
          id: `s-${Date.now()}`,
          sender: 'sara',
          text: data.answer,
          recommendedBuildingId: data.recommended_building_id,
          recommendedBuildingName: data.recommended_building_name,
        },
      ]);
    } catch (err) {
      const isHttpError = err instanceof Error && err.message.startsWith('HTTP ');
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          sender: 'sara',
          text: isHttpError
            ? `Server FastAPI terhubung, tetapi terjadi error (${err.message}). Cek terminal backend untuk detail (misal API key Supabase atau nama model Gemini).`
            : 'Maaf, server AI SARA belum terhubung (pastikan backend FastAPI berjalan di localhost:8000). Kamu tetap bisa menjelajah kampus & pakai Navigasi Cerdas A* seperti biasa!',
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  const handleGuideToBuilding = (buildingId: string) => {
    playClickSound();
    setDestinationBuildingId(buildingId);
    if (window.innerWidth < 1024) {
      setIsOpen(false);
    }
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => {
          playClickSound();
          setIsOpen(true);
        }}
        aria-label="Buka Chat AI Guide SARA"
        className="no-print animate-panel-in fixed top-[106px] right-3 z-20 flex items-center gap-1.5 rounded-lg border-2 border-[#9d6f2a] bg-[#d49a3a] px-2.5 py-1.5 text-[11px] font-bold tracking-wide whitespace-nowrap text-[#2c1b0e] shadow-[0_3px_0_#7d561f,0_6px_12px_rgba(0,0,0,0.16)] transition-transform hover:bg-[#c68d2f] active:translate-y-px lg:top-auto lg:right-[172px] lg:bottom-4"
      >
        <IconChat className="h-3.5 w-3.5" />
        <span>SARA</span>
      </button>
    );
  }

  return (
    <section
      aria-label="Chat AI Guide SARA"
      className="no-print rpg-paper animate-modal-pop fixed right-3 bottom-20 left-3 z-30 flex max-h-[68vh] flex-col overflow-hidden rounded-xl sm:left-auto sm:w-80 lg:right-4 lg:bottom-[168px] lg:max-h-[430px]"
    >
      <div className="flex shrink-0 items-center justify-between border-b-2 border-[#6b4b33] bg-[#3d2a1e] px-3 py-2 text-[#f4e8cf]">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#c89d54] bg-[#523827] text-[#e6c278]">
            <IconChat className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <p className="text-xs font-bold tracking-wide">SARA</p>
            <p className="text-[10px] text-[#dfcba3]">Pemandu Kampus Polindra</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            playClickSound();
            setIsOpen(false);
          }}
          aria-label="Tutup chat SARA"
          className="rpg-btn-icon p-1"
        >
          <IconMinus className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex shrink-0 flex-wrap gap-1.5 border-b border-[#d6c09d] bg-[#ede1c8] px-2.5 py-2">
        {QUICK_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={isLoading}
            onClick={() => void sendQuestion(chip)}
            className="shrink-0 rounded-md border border-[#b79a72] bg-[#fbf6ea] px-2 py-1 text-[10px] leading-tight font-semibold text-[#3b281c] transition-colors hover:bg-[#f4e4bc] disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Daftar Pesan */}
      <div className="flex-1 space-y-2.5 overflow-y-auto px-3 py-2.5">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed shadow-sm ${
                msg.sender === 'user'
                  ? 'rounded-br-sm border border-[#1e3a8a] bg-[#1d4ed8] font-medium text-white'
                  : msg.isError
                    ? 'rounded-bl-sm border border-amber-300 bg-amber-50 text-amber-900'
                    : 'rounded-bl-sm border border-[#d97706]/50 bg-white text-[#3b2416]'
              }`}
            >
              <p>{msg.text}</p>

              {msg.recommendedBuildingId && (
                <button
                  type="button"
                  onClick={() => handleGuideToBuilding(msg.recommendedBuildingId!)}
                  className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#1e3859] bg-[#2c4f7c] px-2.5 py-1.5 text-[11px] font-bold text-[#f7efde] transition-colors hover:bg-[#234066]"
                >
                  <IconCompass className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    Rute A* ke {msg.recommendedBuildingName || msg.recommendedBuildingId}
                  </span>
                </button>
              )}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex items-start">
            <div className="rounded-2xl rounded-bl-sm border border-[#d97706]/40 bg-white px-3 py-2 text-xs font-semibold text-[#78350f]">
              <span className="inline-flex items-center gap-1">
                SARA sedang mengetik
                <span className="animate-bounce">.</span>
                <span className="animate-bounce [animation-delay:0.15s]">.</span>
                <span className="animate-bounce [animation-delay:0.3s]">.</span>
              </span>
            </div>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* Form Input */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1.5 border-t-2 border-[#fde68a] bg-[#fef3c7]/80 p-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tanya SARA..."
          maxLength={400}
          className="min-w-0 flex-1 rounded-xl border-2 border-[#d97706]/60 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#4a2c1d] outline-none focus:border-[#d97706]"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="shrink-0 rounded-xl border-b-4 border-[#2b180f] bg-[#4a2c1d] px-3 py-1.5 text-xs font-extrabold text-[#fef3c7] transition-all hover:bg-[#5c3724] active:translate-y-0.5 active:border-b-2 disabled:opacity-50"
        >
          Kirim
        </button>
      </form>
    </section>
  );
}
