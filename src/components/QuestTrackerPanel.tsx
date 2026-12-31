import { useEffect, useState } from 'react';
import { CAMPUS_COLLECTIBLES } from '../data/collectibles';
import { getQuestById, ORIENTATION_QUESTS } from '../data/quests';
import { useGameStore } from '../store/gameStore';
import { IconAward, IconCheck, IconClock, IconGift, IconMinus, IconScroll } from './GameIcons';

interface QuestTrackerPanelProps {
  isOpen: boolean;
  onToggle: () => void;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function QuestTrackerPanel({ isOpen, onToggle }: QuestTrackerPanelProps) {
  const completedQuestIds = useGameStore((state) => state.completedQuestIds);
  const collectedItemIds = useGameStore((state) => state.collectedItemIds);
  const activeQuestId = useGameStore((state) => state.activeQuestId);
  const runStartedAt = useGameStore((state) => state.runStartedAt);
  const runDurationSeconds = useGameStore((state) => state.runDurationSeconds);
  const setDestinationBuildingId = useGameStore((state) => state.setDestinationBuildingId);
  const openCertificateModal = useGameStore((state) => state.openCertificateModal);
  const openQuestModal = useGameStore((state) => state.openQuestModal);

  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!runStartedAt || !activeQuestId) return;
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - runStartedAt) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [runStartedAt, activeQuestId]);

  const totalQuests = ORIENTATION_QUESTS.length;
  const completedCount = completedQuestIds.length;
  const allCompleted = completedCount >= totalQuests;
  const activeQuest = getQuestById(activeQuestId);

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-label="Buka Daftar Quest Maba"
        className="no-print rpg-paper fixed top-[66px] right-3 z-10 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition-transform active:translate-y-px lg:top-[68px] lg:right-4"
      >
        <IconScroll className="h-3.5 w-3.5 text-[#5a3e26]" />
        <span className="hidden sm:inline">Quest</span>
        <span className="rounded bg-[#4e7d4b] px-1.5 py-px text-[10px] font-bold text-[#f7efde] tabular-nums">
          {completedCount}/{totalQuests}
        </span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Daftar Quest Maba"
      className="no-print rpg-paper animate-panel-in fixed top-[66px] right-3 z-20 w-[min(17rem,calc(100vw-1.5rem))] rounded-xl lg:top-[68px] lg:right-4 lg:w-64"
    >
      <div className="flex items-center justify-between border-b border-[#d6c09d] px-3 py-2">
        <div className="flex items-center gap-1.5">
          <IconScroll className="h-4 w-4 text-[#5a3e26]" />
          <span className="text-xs font-bold tracking-wide text-[#3b281c] uppercase">
            Quest Log
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="rounded bg-[#4e7d4b] px-1.5 py-px text-[10px] font-bold text-[#f7efde] tabular-nums">
            {completedCount}/{totalQuests}
          </span>
          <button
            type="button"
            onClick={onToggle}
            aria-label="Tutup panel quest"
            className="rounded border border-[#c9ae86] bg-[#ede1c8] p-1 text-[#5a3e26] hover:bg-[#e2d2b2]"
          >
            <IconMinus className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="max-h-[56vh] overflow-y-auto px-3 pt-2.5 pb-3">
        {allCompleted ? (
          <div className="rounded-lg border border-[#4e7d4b]/45 bg-[#e6efe3] p-2.5 text-center">
            <p className="text-xs font-bold text-[#2f522d]">Orientasi Tuntas</p>
            <p className="mt-0.5 text-[11px] text-[#3f643c]">
              Seluruh pos pengenalan kampus telah diselesaikan.
            </p>
            <button
              type="button"
              onClick={openCertificateModal}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#335732] bg-[#4e7d4b] px-3 py-1.5 text-xs font-bold text-[#f7efde] hover:bg-[#416b3f]"
            >
              <IconAward className="h-3.5 w-3.5" />
              Lihat Sertifikat
            </button>
          </div>
        ) : (
          activeQuest && (
            <div className="rounded-lg border border-[#c89d54] bg-[#f4e4bc] p-2.5">
              <div className="flex items-start gap-2">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm bg-[#d49a3a] text-[10px] font-black text-[#2c1b0e]">
                  !
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-bold text-[#3b281c]">
                    {activeQuest.order}. {activeQuest.title}
                  </p>
                  <p className="text-[10px] font-medium text-[#6e5034]">
                    Temui {activeQuest.npcName}
                  </p>
                </div>
              </div>
              <div className="mt-2 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setDestinationBuildingId(activeQuest.targetBuildingId)}
                  className="flex-1 rounded-lg border border-[#1e3859] bg-[#2c4f7c] px-2 py-1 text-[11px] font-bold text-[#f7efde] hover:bg-[#234066]"
                >
                  Arahkan Rute
                </button>
                <button
                  type="button"
                  onClick={() => openQuestModal(activeQuest.id)}
                  className="rounded-lg border border-[#9d6f2a] bg-[#d49a3a] px-2.5 py-1 text-[11px] font-bold text-[#2c1b0e] hover:bg-[#c68d2f]"
                >
                  Dialog
                </button>
              </div>
            </div>
          )
        )}

        <ul className="mt-2.5 space-y-1">
          {ORIENTATION_QUESTS.map((quest) => {
            const done = completedQuestIds.includes(quest.id);
            const isCurrent = activeQuestId === quest.id;
            return (
              <li
                key={quest.id}
                className={`flex items-center gap-2 rounded-md px-2 py-1 text-[11px] ${
                  done
                    ? 'bg-[#e6efe3] text-[#3c6a39] line-through'
                    : isCurrent
                      ? 'bg-[#f4e4bc]/75 font-semibold text-[#3b281c]'
                      : 'text-[#8c7456]'
                }`}
              >
                <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center font-bold">
                  {done ? <IconCheck className="h-3.5 w-3.5" /> : quest.order}
                </span>
                <span className="truncate">{quest.title}</span>
              </li>
            );
          })}
        </ul>

        <div className="rpg-inset mt-2.5 flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[10px] font-semibold text-[#5a3e26] tabular-nums">
          <span className="inline-flex items-center gap-1">
            <IconGift className="h-3.5 w-3.5 text-[#9d6f2a]" />
            Item {collectedItemIds.length}/{CAMPUS_COLLECTIBLES.length}
          </span>
          <span className="inline-flex items-center gap-1">
            <IconClock className="h-3.5 w-3.5 text-[#5a3e26]" />
            {formatTimer(activeQuestId ? elapsedSec : (runDurationSeconds ?? elapsedSec))}
          </span>
        </div>
      </div>
    </aside>
  );
}
