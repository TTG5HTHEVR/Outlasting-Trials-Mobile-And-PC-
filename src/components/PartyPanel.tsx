import { useState } from 'react';
import { Check, Copy, Crown, LogOut, RefreshCw, Users, X } from 'lucide-react';
import { PartySnapshot, PublicPartySummary, TRIAL_OPTIONS } from '../game/types';

interface PartyPanelProps {
  connected: boolean;
  username: string;
  party: PartySnapshot | null;
  localPlayerId: string | null;
  openParties: PublicPartySummary[];
  error: string | null;
  onUpdateUsername: (name: string) => void;
  onCreateParty: () => void;
  onJoinParty: (code: string) => void;
  onLeaveParty: () => void;
  onRefreshParties: () => void;
  onPullPartyToRoom: () => void;
  onClose: () => void;
}

export function PartyPanel({
  connected,
  username,
  party,
  localPlayerId,
  openParties,
  error,
  onUpdateUsername,
  onCreateParty,
  onJoinParty,
  onLeaveParty,
  onRefreshParties,
  onPullPartyToRoom,
  onClose,
}: PartyPanelProps) {
  const [nameDraft, setNameDraft] = useState(username);
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  const isLeader = party ? party.leaderId === localPlayerId : false;

  const commitName = () => {
    const cleaned = nameDraft.trim();
    if (cleaned.length >= 2) {
      onUpdateUsername(cleaned);
    }
  };

  const handleCopy = async (mode: 'code' | 'link') => {
    if (!party) return;
    const text =
      mode === 'code'
        ? party.code
        : `${window.location.origin}${window.location.pathname}?room=${party.code}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(mode);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCode.trim().length < 2) return;
    commitName();
    onJoinParty(joinCode.trim().toUpperCase());
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#050709]/88 p-4">
      <div className="w-full max-w-md border border-white/15 bg-[#0b0e12] p-5 text-[#ebe7dc] md:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3.5">
          <div>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#c8c4b8]" />
              <h2 className="font-display text-2xl leading-none font-semibold tracking-tight">
                Party & Co-op
              </h2>
            </div>
            <p className="font-mono-tech mt-1 text-[10px] tracking-[0.16em] text-[#9c988f] uppercase">
              {connected ? 'Connected to Facility Relay' : 'Connecting…'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close party menu"
            className="flex h-9 w-9 cursor-pointer touch-manipulation items-center justify-center border border-white/15 bg-black/40 text-[#c8c4b8] transition-colors hover:border-white/40 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Editable username */}
        <div className="mt-4 space-y-1.5">
          <label
            htmlFor="party-username"
            className="font-mono-tech text-[10px] tracking-[0.18em] text-[#9e9b92] uppercase"
          >
            Your Username
          </label>
          <div className="flex gap-2">
            <input
              id="party-username"
              type="text"
              maxLength={16}
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitName();
              }}
              placeholder="Reagent name"
              className="h-10 flex-1 border border-white/15 bg-black/55 px-3 text-sm text-[#ebe7dc] outline-none focus:border-[#e6e1d4]"
            />
            <button
              type="button"
              onClick={commitName}
              className="h-10 cursor-pointer touch-manipulation border border-white/20 px-3.5 text-xs text-[#d8d4c8] transition-colors hover:border-white/45 hover:text-white"
            >
              Save
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-3 border border-[#8c362e] bg-[#2a110f] px-3 py-2 text-xs text-[#f0c7c2]">
            {error}
          </div>
        )}

        {/* Active Party View */}
        {party ? (
          <div className="mt-5 space-y-4">
            <div className="border border-white/15 bg-black/45 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-mono-tech text-[10px] tracking-[0.18em] text-[#9c988f] uppercase">
                    Room Code
                  </div>
                  <div className="font-mono-tech mt-0.5 text-2xl font-bold tracking-[0.22em] text-[#ebe7dc]">
                    {party.code}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopy('code')}
                    className="flex h-9 cursor-pointer touch-manipulation items-center gap-1.5 border border-white/20 px-2.5 text-xs text-[#d8d4c8] hover:border-white/45 hover:text-white"
                  >
                    {copied === 'code' ? (
                      <Check className="h-3.5 w-3.5 text-[#6cf0a8]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copied === 'code' ? 'Copied' : 'Code'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy('link')}
                    className="flex h-9 cursor-pointer touch-manipulation items-center gap-1.5 border border-white/20 px-2.5 text-xs text-[#d8d4c8] hover:border-white/45 hover:text-white"
                  >
                    {copied === 'link' ? (
                      <Check className="h-3.5 w-3.5 text-[#6cf0a8]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copied === 'link' ? 'Copied' : 'Invite'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[10px] tracking-[0.18em] text-[#9e9b92] uppercase">
                  Members ({party.members.length}/4)
                </span>
                <span className="font-mono-tech text-[10px] text-[#8d8a81] uppercase">
                  {party.phase === 'playing' ? 'In Trial' : "In Leader's Room"}
                </span>
              </div>

              <div className="divide-y divide-white/8 border border-white/12 bg-black/40">
                {party.members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 border border-white/30"
                        style={{ backgroundColor: m.customization.accentColor }}
                      />
                      <span className="text-[#ebe7dc]">{m.username}</span>
                      {m.id === localPlayerId && (
                        <span className="font-mono-tech text-[10px] text-[#9c988f]">(You)</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {m.isLeader && (
                        <span className="flex items-center gap-1 font-mono-tech text-[10px] text-[#e8c16c] uppercase">
                          <Crown className="h-3 w-3" />
                          Leader
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              {isLeader && party.phase === 'playing' && (
                <button
                  type="button"
                  onClick={() => {
                    onPullPartyToRoom();
                    onClose();
                  }}
                  className="h-10 flex-1 cursor-pointer touch-manipulation bg-[#e6e1d4] text-xs font-semibold text-[#0b0d10] transition-colors hover:bg-white"
                >
                  Pull Party to Room
                </button>
              )}
              <button
                type="button"
                onClick={onLeaveParty}
                className="flex h-10 flex-1 cursor-pointer touch-manipulation items-center justify-center gap-2 border border-[#7a352e] bg-[#210e0d] text-xs text-[#e8beb9] transition-colors hover:border-[#a84a40] hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Leave Party</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {/* Create / Host */}
            <button
              type="button"
              disabled={!connected}
              onClick={() => {
                commitName();
                onCreateParty();
              }}
              className="h-11 w-full cursor-pointer touch-manipulation bg-[#e6e1d4] text-sm font-semibold text-[#0b0d10] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Create Party (Host Room)
            </button>

            {/* Join by Code */}
            <form onSubmit={handleJoinSubmit} className="space-y-1.5">
              <label
                htmlFor="join-code"
                className="font-mono-tech text-[10px] tracking-[0.18em] text-[#9e9b92] uppercase"
              >
                Join by Code
              </label>
              <div className="flex gap-2">
                <input
                  id="join-code"
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="W4K9"
                  className="font-mono-tech h-10 flex-1 border border-white/15 bg-black/55 px-3 text-sm tracking-[0.18em] text-[#ebe7dc] uppercase outline-none focus:border-[#e6e1d4]"
                />
                <button
                  type="submit"
                  disabled={!connected || joinCode.trim().length < 2}
                  className="h-10 cursor-pointer touch-manipulation border border-white/25 px-5 text-xs font-medium text-[#ebe7dc] transition-colors hover:border-white/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Join
                </button>
              </div>
            </form>

            {/* Live open parties browser */}
            <div className="space-y-2 border-t border-white/10 pt-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[10px] tracking-[0.18em] text-[#9e9b92] uppercase">
                  Open Parties ({openParties.length})
                </span>
                <button
                  type="button"
                  onClick={onRefreshParties}
                  className="flex cursor-pointer touch-manipulation items-center gap-1 font-mono-tech text-[10px] text-[#b4b0a4] hover:text-white"
                >
                  <RefreshCw className="h-3 w-3" />
                  Refresh
                </button>
              </div>

              {openParties.length === 0 ? (
                <div className="border border-white/10 bg-black/35 px-3 py-4 text-center text-xs text-[#8f8c83]">
                  No open parties right now — create one and share the code.
                </div>
              ) : (
                <div className="max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
                  {openParties.map((p) => {
                    const trial = TRIAL_OPTIONS.find((t) => t.id === p.trialId);
                    const full = p.memberCount >= p.maxMembers;
                    return (
                      <div
                        key={p.code}
                        className="flex items-center justify-between gap-2 border border-white/12 bg-black/45 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-[#ebe7dc]">
                            {p.leaderUsername}&apos;s Room
                          </div>
                          <div className="font-mono-tech text-[10px] text-[#918e85]">
                            {p.code} · {p.memberCount}/{p.maxMembers} ·{' '}
                            {trial?.code ?? p.trialId}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={full || !connected}
                          onClick={() => {
                            commitName();
                            onJoinParty(p.code);
                          }}
                          className="h-8 shrink-0 cursor-pointer touch-manipulation border border-white/25 px-3 text-xs text-[#ebe7dc] transition-colors hover:border-[#e6e1d4] hover:bg-[#e6e1d4] hover:text-[#0b0d10] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {full ? 'Full' : 'Join'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
