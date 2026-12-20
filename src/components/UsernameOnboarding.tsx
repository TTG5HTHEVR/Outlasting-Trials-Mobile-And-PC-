import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { USERNAME_PRESETS } from '../game/types';

interface UsernameOnboardingProps {
  initialUsername: string;
  onConfirm: (username: string) => void;
}

export function UsernameOnboarding({ initialUsername, onConfirm }: UsernameOnboardingProps) {
  const [selected, setSelected] = useState<string>(initialUsername);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = selected.trim();
    if (trimmed.length < 2) return;
    onConfirm(trimmed);
  };

  return (
    <div
      style={{
        paddingTop: 'max(1.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
        paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
      }}
      className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-[#050709]/84"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg border border-white/15 bg-[#0a0d11]/96 p-5 text-[#ebe7dc] shadow-2xl md:p-8"
      >
        <p className="font-mono-tech text-[10px] tracking-[0.22em] text-[#a6a296] uppercase">
          St. Jude Intake · Subject Registration
        </p>
        <h1 className="font-display mt-1 text-4xl leading-[0.95] font-semibold tracking-tight md:text-5xl">
          Choose Your Username
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[#a8a499] md:text-sm">
          Pick a name from the list below or type your own. You&apos;ll start with a quick
          orientation tutorial before entering the game.
        </p>

        {/* Curated selectable list of usernames */}
        <div className="mt-5 space-y-2">
          <span className="font-mono-tech text-[10px] tracking-[0.18em] text-[#9e9b92] uppercase">
            Suggested Names
          </span>
          <div className="grid max-h-[34dvh] grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
            {USERNAME_PRESETS.map((name) => {
              const active = selected.trim() === name;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => setSelected(name)}
                  className={`flex h-10 cursor-pointer touch-manipulation items-center justify-between gap-1.5 border px-2.5 text-left text-xs transition-colors ${
                    active
                      ? 'border-[#e6e1d4] bg-[#e6e1d4] font-semibold text-[#0b0d10]'
                      : 'border-white/15 bg-black/50 text-[#d4d0c4] hover:border-white/40 hover:text-white'
                  }`}
                >
                  <span className="truncate">{name}</span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom username input */}
        <div className="mt-5 space-y-1.5">
          <label
            htmlFor="onboarding-username"
            className="font-mono-tech text-[10px] tracking-[0.18em] text-[#9e9b92] uppercase"
          >
            Or Type Your Own
          </label>
          <input
            id="onboarding-username"
            type="text"
            maxLength={16}
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            placeholder="Enter username (2–16 chars)"
            className="h-11 w-full border border-white/20 bg-black/60 px-3.5 text-sm text-[#ebe7dc] outline-none transition-colors focus:border-[#e6e1d4]"
          />
        </div>

        <button
          type="submit"
          disabled={selected.trim().length < 2}
          className="mt-6 flex h-12 w-full cursor-pointer touch-manipulation items-center justify-center gap-2 bg-[#e6e1d4] px-6 text-sm font-semibold tracking-wide text-[#0b0d10] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span>Continue to Tutorial</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
