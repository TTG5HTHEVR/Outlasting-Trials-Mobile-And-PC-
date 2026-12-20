import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  Play,
  ShieldAlert,
  User,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  DIFFICULTY_OPTIONS,
  HudState,
  TRIAL_OPTIONS,
  ThreatDifficulty,
  TrialDefinition,
  TrialId,
} from '../game/types';

interface TrialLobbyProps {
  hud: HudState;
  isFullscreen: boolean;
  muted: boolean;
  partyCount?: number;
  isPartyLeader?: boolean;
  leaderName?: string | null;
  onOpenParty?: () => void;
  onSelectTrial: (id: TrialId) => void;
  onSelectDifficulty: (diff: ThreatDifficulty) => void;
  onDeploy: () => void;
  onCustomize: () => void;
  onBack: () => void;
  onToggleFullscreen: () => void;
  onToggleMute: () => void;
}

function formatClock(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function getTrialTags(trial: TrialDefinition): string[] {
  const tags: string[] = [`${trial.requiredBreakers} Breakers`];
  if (trial.lightMultiplier < 0.6) tags.push('Near Blackout');
  else if (trial.lightMultiplier > 1.1) tags.push('Dim Emergency Lights');
  if (trial.drainMultiplier > 1.2) tags.push('Fast Drain');
  else if (trial.drainMultiplier < 0.85) tags.push('Extended Battery');
  if (trial.entitySpeedMultiplier > 1.1) tags.push('Aggressive Stalker');
  return tags;
}

export function TrialLobby({
  hud,
  isFullscreen,
  muted,
  partyCount = 0,
  isPartyLeader = true,
  leaderName = null,
  onOpenParty,
  onSelectTrial,
  onSelectDifficulty,
  onDeploy,
  onCustomize,
  onBack,
  onToggleFullscreen,
  onToggleMute,
}: TrialLobbyProps) {
  const activeTrial =
    TRIAL_OPTIONS.find((t) => t.id === hud.activeTrialId) ?? TRIAL_OPTIONS[1];
  const activeDifficulty =
    DIFFICULTY_OPTIONS.find((d) => d.id === hud.activeDifficulty) ??
    DIFFICULTY_OPTIONS[0];

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between md:flex-row md:items-stretch">
      {/* Left open stage framing the live 3D Reagent standing in the Sleep Room */}
      <div className="relative flex min-h-[28dvh] flex-1 flex-col justify-between bg-gradient-to-t from-[#050709]/85 via-transparent to-[#050709]/65 md:min-h-0 md:bg-gradient-to-r md:from-[#050709]/40 md:via-transparent md:to-[#050709]/82">
        <div
          style={{
            paddingTop: 'max(1rem, env(safe-area-inset-top))',
            paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
            paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
          }}
          className="relative z-30 flex items-center justify-between gap-3 md:pt-8 md:pl-10"
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="flex h-10 cursor-pointer touch-manipulation items-center gap-2 border border-white/20 bg-black/55 px-3 text-xs text-[#d8d4c8] transition-colors hover:border-white/45 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Room</span>
            </button>
            <div className="hidden sm:block">
              <p className="font-mono-tech text-[10px] tracking-[0.2em] text-[#b4b0a4] uppercase">
                Sleep Room 04 · Terminal
              </p>
              <h1 className="font-display text-2xl leading-none font-semibold tracking-tight text-[#ebe7dc]">
                Trial Select
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="flex h-10 w-10 cursor-pointer touch-manipulation items-center justify-center border border-white/20 bg-black/55 text-[#d8d4c8] transition-colors hover:border-white/45 hover:text-white"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-10 w-10 cursor-pointer touch-manipulation items-center justify-center border border-white/20 bg-black/55 text-[#d8d4c8] transition-colors hover:border-white/45 hover:text-white"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Bottom staging label on desktop showing active assignment summary */}
        <div
          style={{
            paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
          }}
          className="pointer-events-none hidden flex-col gap-1.5 md:flex md:pb-9 md:pl-10"
        >
          <span className="font-mono-tech text-[11px] tracking-[0.2em] text-[#a6a296] uppercase">
            Selected Assignment · {activeTrial.code}
          </span>
          <h2 className="font-display text-5xl leading-[0.9] font-semibold tracking-tight text-[#ebe7dc]">
            {activeTrial.title}
          </h2>
          <p className="font-mono-tech text-xs text-[#9c998f]">
            {activeTrial.sector} · {activeDifficulty.label} Threat
          </p>
        </div>
      </div>

      {/* Right Trial Terminal drawer (desktop) / Bottom scrollable sheet (mobile) */}
      <aside
        style={{
          paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
          paddingRight: 'max(1rem, env(safe-area-inset-right))',
        }}
        className="relative z-30 flex max-h-[68dvh] w-full flex-col border-t border-white/15 bg-[#090c10]/94 p-4 md:max-h-full md:w-[440px] md:border-t-0 md:border-l md:p-6"
      >
        {/* Top bar inside terminal on desktop */}
        <div className="mb-4 hidden items-center justify-between border-b border-white/10 pb-4 md:flex">
          <div>
            <p className="font-mono-tech text-[10px] tracking-[0.2em] text-[#9e9b92] uppercase">
              Trial Terminal
            </p>
            <h2 className="font-display mt-0.5 text-2xl leading-none font-semibold text-[#ebe7dc]">
              Select Operation
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {onOpenParty && (
              <button
                type="button"
                onClick={onOpenParty}
                className="flex h-9 cursor-pointer touch-manipulation items-center gap-1.5 border border-white/15 bg-black/45 px-2.5 text-xs text-[#d4d0c4] transition-colors hover:border-white/40 hover:text-white"
              >
                <Users className="h-3.5 w-3.5" />
                <span>{partyCount > 0 ? `${partyCount}/4` : 'Party'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="flex h-9 w-9 cursor-pointer touch-manipulation items-center justify-center border border-white/15 bg-black/45 text-[#d4d0c4] transition-colors hover:border-white/40 hover:text-white"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-9 w-9 cursor-pointer touch-manipulation items-center justify-center border border-white/15 bg-black/45 text-[#d4d0c4] transition-colors hover:border-white/40 hover:text-white"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-5 overflow-y-auto pr-1">
          {/* Trial cards */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[10px] tracking-[0.18em] text-[#9e9b92] uppercase">
                Trials
              </span>
              <span className="font-mono-tech text-[10px] text-[#848178]">
                {TRIAL_OPTIONS.length} Available
              </span>
            </div>

            <div className="space-y-2">
              {TRIAL_OPTIONS.map((trial) => {
                const selected = trial.id === hud.activeTrialId;
                const tags = getTrialTags(trial);
                return (
                  <button
                    key={trial.id}
                    type="button"
                    onClick={() => onSelectTrial(trial.id)}
                    className={`w-full cursor-pointer touch-manipulation border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-[#e6e1d4] bg-[#161b21]'
                        : 'border-white/12 bg-black/40 hover:border-white/30 hover:bg-[#101419]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`font-mono-tech text-[10px] tracking-[0.18em] ${
                            selected ? 'text-[#e6e1d4]' : 'text-[#8c8980]'
                          }`}
                        >
                          {trial.code} · {trial.sector}
                        </span>
                        <h3 className="font-display mt-0.5 text-xl leading-tight font-semibold text-[#ebe7dc]">
                          {trial.title}
                        </h3>
                      </div>
                      <span
                        className={`font-mono-tech shrink-0 border px-2 py-0.5 text-[10px] uppercase ${
                          selected
                            ? 'border-[#e6e1d4] bg-[#e6e1d4] font-semibold text-[#0b0d10]'
                            : 'border-white/20 text-[#9c988f]'
                        }`}
                      >
                        {selected ? 'Active' : `${trial.requiredBreakers} PWR`}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs leading-relaxed text-[#a8a499]">
                      {trial.summary}
                    </p>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="font-mono-tech border border-white/10 bg-white/4 px-1.5 py-0.5 text-[10px] text-[#c2beb3]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Threat Level selector */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 text-[#a87e51]" />
              <span className="font-mono-tech text-[10px] tracking-[0.18em] text-[#9e9b92] uppercase">
                Threat Level
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {DIFFICULTY_OPTIONS.map((opt) => {
                const active = opt.id === hud.activeDifficulty;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectDifficulty(opt.id)}
                    className={`cursor-pointer touch-manipulation border px-2 py-2 text-left transition-colors ${
                      active
                        ? opt.id === 'psychosis'
                          ? 'border-[#c95b4e] bg-[#2a1210] text-[#f2dad6]'
                          : 'border-[#e6e1d4] bg-[#e6e1d4] text-[#0b0d10]'
                        : 'border-white/15 bg-black/45 text-[#c8c4b8] hover:border-white/40 hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-semibold leading-none">{opt.label}</div>
                    <div
                      className={`mt-1 text-[10px] leading-tight ${
                        active
                          ? opt.id === 'psychosis'
                            ? 'text-[#dfb0aa]'
                            : 'text-[#31343a]'
                          : 'text-[#8e8a81]'
                      }`}
                    >
                      {opt.detail}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Local Reagent Records */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 text-[#8f9aa4]" />
              <span className="font-mono-tech text-[10px] tracking-[0.18em] text-[#9e9b92] uppercase">
                Reagent Records
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 border border-white/10 bg-black/40 p-3">
              <div>
                <div className="font-mono-tech text-[9px] tracking-wider text-[#8c8980] uppercase">
                  Best Escape
                </div>
                <div className="font-mono-tech mt-1 text-sm font-medium text-[#ebe7dc]">
                  {hud.bestEscapeSeconds !== null
                    ? formatClock(hud.bestEscapeSeconds)
                    : '--:--'}
                </div>
              </div>
              <div>
                <div className="font-mono-tech text-[9px] tracking-wider text-[#8c8980] uppercase">
                  Notes Found
                </div>
                <div className="font-mono-tech mt-1 text-sm font-medium text-[#ebe7dc]">
                  {hud.notesRead} / {hud.totalNotes}
                </div>
              </div>
              <div>
                <div className="font-mono-tech text-[9px] tracking-wider text-[#8c8980] uppercase">
                  Caught
                </div>
                <div className="font-mono-tech mt-1 text-sm font-medium text-[#ebe7dc]">
                  {hud.caughtCount}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="mt-4 flex flex-col gap-2 border-t border-white/10 pt-4">
          {isPartyLeader ? (
            <button
              type="button"
              onClick={onDeploy}
              className="flex h-12 w-full cursor-pointer touch-manipulation items-center justify-center gap-2 bg-[#e6e1d4] px-5 text-sm font-semibold tracking-wide text-[#0b0d10] transition-colors hover:bg-white active:scale-[0.99]"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{partyCount > 1 ? `Deploy Party (${partyCount})` : 'Deploy Trial'}</span>
            </button>
          ) : (
            <div className="flex h-12 w-full items-center justify-center border border-white/15 bg-black/50 px-4 text-xs tracking-wide text-[#c8c4b8]">
              Waiting for {leaderName ?? 'leader'} to deploy…
            </div>
          )}
          <button
            type="button"
            onClick={onCustomize}
            className="flex h-10 w-full cursor-pointer touch-manipulation items-center justify-center gap-2 border border-white/20 bg-black/45 px-4 text-xs font-medium text-[#e0dcd0] transition-colors hover:border-white/45 hover:text-white"
          >
            <User className="h-3.5 w-3.5" />
            <span>Customize Reagent</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
