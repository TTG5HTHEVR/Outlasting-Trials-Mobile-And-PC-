import { Crown } from 'lucide-react';
import { PartySnapshot } from '../game/types';

interface PartyHudProps {
  party: PartySnapshot;
  localPlayerId: string | null;
  isTouch: boolean;
  inTrial: boolean;
}

/**
 * Displays every player currently in your party with their username in the bottom-left corner.
 * Positioned above the virtual joystick on mobile and above battery bars on desktop.
 */
export function PartyHud({ party, localPlayerId, isTouch, inTrial }: PartyHudProps) {
  const leader = party.members.find((m) => m.id === party.leaderId);

  const posStyle = isTouch
    ? {
        bottom: 'max(11.4rem, calc(env(safe-area-inset-bottom) + 10.6rem))',
        left: 'max(1rem, env(safe-area-inset-left))',
      }
    : inTrial
      ? {
          bottom: 'max(4.9rem, calc(env(safe-area-inset-bottom) + 4.4rem))',
          left: 'max(1.5rem, env(safe-area-inset-left))',
        }
      : {
          bottom: 'max(1.25rem, env(safe-area-inset-bottom))',
          left: 'max(1.25rem, env(safe-area-inset-left))',
        };

  return (
    <div
      style={posStyle}
      className="pointer-events-none fixed z-20 min-w-[170px] max-w-[240px] border border-white/15 bg-[#070a0e]/82 px-3 py-2"
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-1">
        <span className="font-mono-tech text-[10px] tracking-[0.16em] text-[#c8c4b8] uppercase">
          Party · {party.code}
        </span>
        <span className="font-mono-tech text-[10px] text-[#8e8b82]">
          {party.members.length}/4
        </span>
      </div>

      {!inTrial && leader && (
        <div className="mt-1 font-mono-tech text-[9px] tracking-wider text-[#9c988f] uppercase">
          {leader.id === localPlayerId ? "Your Room" : `${leader.username}'s Room`}
        </div>
      )}

      <ul className="mt-1.5 space-y-1">
        {party.members.map((m) => {
          const isYou = localPlayerId !== null && m.id === localPlayerId;
          return (
            <li key={m.id} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2 w-2 shrink-0 border border-white/25"
                  style={{ backgroundColor: m.customization.accentColor }}
                />
                <span
                  className={`truncate ${
                    isYou ? 'font-medium text-[#f2eee4]' : 'text-[#d4d0c4]'
                  }`}
                >
                  {m.username}
                </span>
                {m.isLeader && (
                  <Crown className="h-3 w-3 shrink-0 text-[#e8c16c]" aria-label="Party leader" />
                )}
              </div>
              <span className="font-mono-tech shrink-0 text-[9px] tracking-wider text-[#8e8a81] uppercase">
                {m.escaped
                  ? 'Out'
                  : m.caught
                    ? 'Down'
                    : isYou
                      ? 'You'
                      : m.isLeader
                        ? 'Lead'
                        : ''}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
