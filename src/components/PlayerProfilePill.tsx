import { useState, type FormEvent } from 'react';
import { ORIENTATION_QUESTS } from '../data/quests';
import { LEVEL_XP_STEP, useGameStore } from '../store/gameStore';
import { IconAward } from './GameIcons';

export function PlayerProfilePill() {
  const playerName = useGameStore((state) => state.playerName);
  const playerAvatar = useGameStore((state) => state.playerAvatar);
  const level = useGameStore((state) => state.level);
  const xp = useGameStore((state) => state.xp);
  const points = useGameStore((state) => state.points);
  const earnedBadges = useGameStore((state) => state.earnedBadges);
  const setPlayerName = useGameStore((state) => state.setPlayerName);

  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(playerName);

  const currentLevelXp = xp % LEVEL_XP_STEP;
  const xpPercent = Math.min(100, Math.round((currentLevelXp / LEVEL_XP_STEP) * 100));

  const startEdit = () => {
    setDraftName(playerName);
    setIsEditing(true);
  };

  const commitEdit = (e?: FormEvent) => {
    e?.preventDefault();
    setPlayerName(draftName);
    setIsEditing(false);
  };

  return (
    <div
      aria-label="Profil pemain"
      className="no-print rpg-wood animate-panel-in fixed top-2.5 left-1/2 z-20 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-2.5 rounded-xl py-1.5 pr-3.5 pl-2 sm:top-3.5"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#c89d54] bg-[#f4e8cf] text-base shadow-inner sm:h-9 sm:w-9 sm:text-lg">
        {playerAvatar}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {isEditing ? (
            <form onSubmit={commitEdit} className="flex items-center">
              <input
                type="text"
                autoFocus
                maxLength={24}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={() => commitEdit()}
                aria-label="Ubah nama pemain"
                className="w-24 rounded border border-[#c89d54] bg-[#f7efde] px-1.5 py-0.5 text-xs font-bold text-[#3b281c] outline-none sm:w-28"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={startEdit}
              title="Klik untuk ubah nama"
              className="max-w-[96px] truncate whitespace-nowrap text-xs font-bold tracking-tight text-[#f8efda] hover:text-[#e6c278] sm:max-w-[140px]"
            >
              {playerName}
            </button>
          )}
          <span className="shrink-0 whitespace-nowrap rounded border border-[#9d6f2a] bg-[#d49a3a] px-1.5 py-px text-[10px] font-bold tracking-wide text-[#2c1b0e] tabular-nums">
            LV {level}
          </span>
          <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded border border-[#6b4b33] bg-[#523827] px-1.5 py-px text-[10px] font-semibold text-[#ecdcb9] tabular-nums">
            <IconAward className="h-3 w-3 text-[#d49a3a]" />
            {earnedBadges.length}/{ORIENTATION_QUESTS.length}
          </span>
        </div>

        <div className="mt-1 flex items-center gap-2">
          <div className="h-1.5 w-16 shrink-0 overflow-hidden rounded-sm border border-[#6b4b33] bg-[#24170f] sm:w-22">
            <div
              className="xp-bar-shimmer h-full bg-[#73a95f] transition-all duration-500"
              style={{ width: `${xpPercent}%` }}
            />
          </div>
          <span className="shrink-0 whitespace-nowrap text-[10px] font-semibold text-[#dfcba3] tabular-nums">
            {xp} XP
          </span>
          <span className="shrink-0 whitespace-nowrap text-[10px] font-semibold text-[#e6c278] tabular-nums">
            {points} PTS
          </span>
        </div>
      </div>
    </div>
  );
}
