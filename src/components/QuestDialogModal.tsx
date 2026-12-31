import { useEffect, useState } from 'react';
import { getQuestById } from '../data/quests';
import { useGameStore } from '../store/gameStore';
import {
  playClickSound,
  playCorrectSound,
  playQuestCompleteSound,
  playWrongSound,
} from '../utils/sound';

type DialogStage = 'dialogue' | 'quiz' | 'reward';

export function QuestDialogModal() {
  const activeQuestModalId = useGameStore((state) => state.activeQuestModalId);
  const completedQuestIds = useGameStore((state) => state.completedQuestIds);
  const completeQuest = useGameStore((state) => state.completeQuest);
  const closeQuestModal = useGameStore((state) => state.closeQuestModal);

  const quest = getQuestById(activeQuestModalId);

  const [stage, setStage] = useState<DialogStage>('dialogue');
  const [dialogueIndex, setDialogueIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);

  useEffect(() => {
    setStage('dialogue');
    setDialogueIndex(0);
    setSelectedOption(null);
    setFeedback(null);
  }, [activeQuestModalId]);

  if (!quest) return null;

  const isAlreadyDone = completedQuestIds.includes(quest.id);
  const isLastDialogue = dialogueIndex >= quest.dialogues.length - 1;

  const handleNextDialogue = () => {
    playClickSound();
    if (isLastDialogue) {
      if (isAlreadyDone) {
        closeQuestModal();
      } else {
        setStage('quiz');
      }
    } else {
      setDialogueIndex((i) => i + 1);
    }
  };

  const handleCheckAnswer = (optionIdx: number) => {
    setSelectedOption(optionIdx);
    if (optionIdx === quest.quiz.correctIndex) {
      setFeedback('correct');
      playCorrectSound();
      completeQuest(quest.id);
    } else {
      setFeedback('wrong');
      playWrongSound();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Misi ${quest.order}: ${quest.title}`}
      className="no-print animate-fade-in fixed inset-0 z-30 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
    >
      <div className="animate-modal-pop w-full max-w-lg overflow-hidden rounded-2xl border-2 border-[#854d0e] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-sky-50 to-amber-50 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white bg-white text-2xl shadow-sm">
              {quest.npcAvatarEmoji}
            </div>
            <div>
              <p className="text-[10px] font-bold tracking-wider text-amber-700 uppercase">
                Misi {quest.order} • {quest.npcRole}
              </p>
              <h2 className="text-sm font-bold text-slate-900">
                {quest.npcName} — {quest.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={closeQuestModal}
            aria-label="Tutup dialog"
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/80 hover:text-slate-700"
          >
            ✕
          </button>
        </div>

        <div className="p-5">
          {stage === 'dialogue' && (
            <>
              <div className="min-h-[84px] rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">
                “{quest.dialogues[dialogueIndex]}”
              </div>

              <div className="mt-4 flex items-center justify-between">
                <div className="flex gap-1">
                  {quest.dialogues.map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === dialogueIndex ? 'w-5 bg-sky-500' : 'w-1.5 bg-slate-300'
                      }`}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleNextDialogue}
                  className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-700"
                >
                  {isLastDialogue ? (isAlreadyDone ? 'Tutup' : 'Mulai Mini-Kuis →') : 'Lanjut →'}
                </button>
              </div>
            </>
          )}

          {stage === 'quiz' && (
            <>
              <p className="text-sm font-bold text-slate-900">{quest.quiz.question}</p>

              <div className="mt-3 space-y-2">
                {quest.quiz.options.map((option, idx) => {
                  const isPicked = selectedOption === idx;
                  const isCorrectOpt = idx === quest.quiz.correctIndex;
                  let style =
                    'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50';

                  if (feedback === 'correct' && isCorrectOpt) {
                    style = 'border-emerald-400 bg-emerald-50 font-semibold text-emerald-900';
                  } else if (feedback === 'wrong' && isPicked) {
                    style = 'border-red-300 bg-red-50 text-red-800';
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={feedback === 'correct'}
                      onClick={() => handleCheckAnswer(idx)}
                      className={`flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors ${style}`}
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-700">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="leading-snug">{option}</span>
                    </button>
                  );
                })}
              </div>

              {feedback === 'wrong' && (
                <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Belum tepat nih! Coba ingat kembali penjelasan {quest.npcName} tadi, lalu pilih
                  jawaban lain.
                </p>
              )}

              {feedback === 'correct' && (
                <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <p className="text-xs font-bold text-emerald-800">Jawaban Benar!</p>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-700">
                    {quest.quiz.explanation}
                  </p>
                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        playQuestCompleteSound();
                        setStage('reward');
                      }}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
                    >
                      Klaim Reward →
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {stage === 'reward' && (
            <div className="text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-3xl shadow-inner">
                🏅
              </div>
              <h3 className="mt-3 text-base font-extrabold text-slate-900">
                Misi {quest.order} Selesai!
              </h3>
              <p className="mt-1 text-xs text-slate-600">Kamu mendapatkan lencana baru:</p>
              <span className="mt-2 inline-block rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1 text-xs font-bold text-amber-900">
                {quest.badgeName}
              </span>

              <div className="mt-4 flex justify-center gap-3">
                <div className="rounded-xl bg-sky-50 px-4 py-2">
                  <p className="text-[10px] font-semibold text-sky-600">XP</p>
                  <p className="text-sm font-extrabold text-sky-900">+{quest.xpReward}</p>
                </div>
                <div className="rounded-xl bg-amber-50 px-4 py-2">
                  <p className="text-[10px] font-semibold text-amber-600">Poin</p>
                  <p className="text-sm font-extrabold text-amber-900">+{quest.pointReward}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeQuestModal}
                className="mt-5 w-full rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-slate-800"
              >
                Lanjut Jelajah Kampus
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
