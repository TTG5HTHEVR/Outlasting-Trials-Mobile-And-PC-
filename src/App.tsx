import { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, User, Users, Volume2, VolumeX } from 'lucide-react';
import { WardFourEngine } from './game/engine';
import {
  CameraMode,
  DEFAULT_CUSTOMIZATION,
  GameSettings,
  GraphicsQuality,
  HudState,
  INITIAL_HUD_STATE,
  PartySnapshot,
  PlayerCustomization,
  PublicPartySummary,
  ThreatDifficulty,
  TrialId,
} from './game/types';
import { loadSavedUsername, MultiplayerClient, saveUsername } from './game/multiplayer';
import { MobileControls } from './components/MobileControls';
import { CustomizePanel } from './components/CustomizePanel';
import { TrialLobby } from './components/TrialLobby';
import { PartyHud } from './components/PartyHud';
import { PartyPanel } from './components/PartyPanel';
import { UsernameOnboarding } from './components/UsernameOnboarding';

function formatClock(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

interface WebkitDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

function getIsFullscreen(): boolean {
  const doc = document as WebkitDocument;
  return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

export default function App() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WardFourEngine | null>(null);

  const [hud, setHud] = useState<HudState>(INITIAL_HUD_STATE);
  const [settings, setSettings] = useState<GameSettings>({
    cameraMode: 'bodycam',
    graphics: 'auto',
    sensitivity: 1.0,
    volume: 0.78,
    muted: false,
  });
  const [customization, setCustomization] = useState<PlayerCustomization>(() => {
    try {
      const saved = localStorage.getItem('ward_four_player_custom');
      if (saved) return { ...DEFAULT_CUSTOMIZATION, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return { ...DEFAULT_CUSTOMIZATION };
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const [fsNotice, setFsNotice] = useState<string | null>(null);

  // Multiplayer party state
  const mpRef = useRef<MultiplayerClient | null>(null);
  const autoJoinedRef = useRef(false);
  const pendingInviteRef = useRef<string | null>(null);
  const [mpConnected, setMpConnected] = useState(false);
  const [localPlayerId, setLocalPlayerId] = useState<string | null>(null);
  const [username, setUsername] = useState<string>(() => loadSavedUsername());
  const [party, setParty] = useState<PartySnapshot | null>(null);
  const [openParties, setOpenParties] = useState<PublicPartySummary[]>([]);
  const [partyOpen, setPartyOpen] = useState(false);
  const [partyError, setPartyError] = useState<string | null>(null);

  useEffect(() => {
    setIsTouch(detectTouchDevice());
    const container = mountRef.current;
    if (!container) return;
    const engine = new WardFourEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    const alreadyOnboarded = (() => {
      try {
        return localStorage.getItem('ward_four_onboarded') === '1';
      } catch {
        return false;
      }
    })();

    const inviteCode = new URLSearchParams(window.location.search).get('room');
    if (inviteCode && inviteCode.trim().length >= 2) {
      pendingInviteRef.current = inviteCode.trim().toUpperCase();
    }

    const initialName = loadSavedUsername();
    const mp = new MultiplayerClient(initialName, customization, {
      onConnectedChange: (ok) => {
        setMpConnected(ok);
        if (ok && alreadyOnboarded && !autoJoinedRef.current && pendingInviteRef.current) {
          autoJoinedRef.current = true;
          const code = pendingInviteRef.current;
          pendingInviteRef.current = null;
          mp.joinParty(code);
        }
      },
      onWelcome: (id) => setLocalPlayerId(id),
      onPartyState: (snapshot, joinedAsGuest) => {
        setParty(snapshot);
        setPartyError(null);
        const eng = engineRef.current;
        if (!eng) return;
        if (!snapshot) {
          eng.syncPartyMembers([], null);
          return;
        }
        eng.syncPartyMembers(snapshot.members, mp.getPlayerId());
        if (snapshot.leaderId !== mp.getPlayerId()) {
          eng.setTrial(snapshot.trialId);
          eng.setDifficulty(snapshot.difficulty);
        }
        if (joinedAsGuest && snapshot.phase === 'room') {
          const leader = snapshot.members.find((m) => m.id === snapshot.leaderId);
          eng.joinLeaderRoom(leader?.username);
          setPartyOpen(false);
        }
      },
      onPartyList: (list) => setOpenParties(list),
      onMemberState: (delta) => engineRef.current?.applyRemoteMemberDelta(delta),
      onMemberJoined: (_id, name) => showNotice(`${name} joined your room`),
      onMemberLeft: (_id, name) => showNotice(`${name} left the party`),
      onTrialStarted: (trialId, difficulty, breakers) => {
        engineRef.current?.startSyncedTrial(trialId, difficulty, breakers);
      },
      onReturnToRoom: (_leaderId, leaderName) => {
        engineRef.current?.joinLeaderRoom(leaderName);
      },
      onBreakerUpdated: (breakerId, _breakers, unlocked, by) => {
        engineRef.current?.applyRemoteBreaker(breakerId, unlocked, by);
      },
      onError: (msg) => {
        setPartyError(msg);
        showNotice(msg);
      },
    });
    mpRef.current = mp;

    engine.onTutorialCompleted = () => {
      if (pendingInviteRef.current && mpRef.current?.isConnected()) {
        autoJoinedRef.current = true;
        const code = pendingInviteRef.current;
        pendingInviteRef.current = null;
        mpRef.current.joinParty(code);
      } else {
        engine.enterRoom();
      }
    };
    engine.onLocalStateTick = (state) => {
      mpRef.current?.sendPlayerState(state);
    };
    engine.onBreakerActivatedLocal = (breakerId) => {
      mpRef.current?.sendBreakerActivated(breakerId);
    };
    engine.onEscapedLocal = (secs) => {
      mpRef.current?.sendEscaped(secs);
    };
    engine.onCaughtLocal = () => {
      mpRef.current?.sendCaught();
    };

    const handleFsChange = () => {
      setIsFullscreen(getIsFullscreen());
      engineRef.current?.forceResize();
    };
    const handlePointerMedia = () => setIsTouch(detectTouchDevice());

    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    window.addEventListener('resize', handlePointerMedia);

    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
      window.removeEventListener('resize', handlePointerMedia);
      mp.dispose();
      mpRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showNotice = (msg: string) => {
    setFsNotice(msg);
    window.setTimeout(() => setFsNotice(null), 3200);
  };

  const toggleFullscreen = async () => {
    const doc = document as WebkitDocument;
    const el = (rootRef.current || document.documentElement) as WebkitElement;

    try {
      if (getIsFullscreen()) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
        try {
          (screen.orientation as unknown as { unlock?: () => void })?.unlock?.();
        } catch {
          // ignore
        }
        return;
      }

      if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      } else {
        // iOS Safari fallback — scroll away browser chrome and guide Home Screen mode
        window.scrollTo(0, 1);
        showNotice('On iPhone Safari, tap Share → Add to Home Screen for true fullscreen');
        return;
      }

      // Gently lock landscape on mobile once fullscreen succeeds
      try {
        await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> })?.lock?.(
          'landscape',
        );
      } catch {
        // optional enhancement; ignore on desktop or unsupported browsers
      }
      engineRef.current?.forceResize();
    } catch {
      window.scrollTo(0, 1);
      showNotice('Fullscreen blocked by browser — try Add to Home Screen');
    }
  };

  const requestMobileFullscreen = () => {
    // On mobile phones, gently attempt fullscreen right on the user's tap gesture
    if (isTouch && !getIsFullscreen()) {
      const el = (rootRef.current || document.documentElement) as WebkitElement;
      if (el.requestFullscreen) {
        el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions)
          .then(() => {
            setIsFullscreen(true);
            engineRef.current?.forceResize();
            return (screen.orientation as unknown as { lock?: (o: string) => Promise<void> })?.lock?.(
              'landscape',
            );
          })
          .catch(() => {
            // Gracefully stay in full dvh viewport
          });
      } else if (el.webkitRequestFullscreen) {
        try {
          void el.webkitRequestFullscreen();
        } catch {
          // ignore
        }
      }
    }
  };

  const enterYourRoom = () => {
    engineRef.current?.enterRoom();
    requestMobileFullscreen();
  };

  const enterFacility = () => {
    engineRef.current?.startGame();
    requestMobileFullscreen();
  };

  const deployTrial = () => {
    if (party && mpRef.current && mpRef.current.isLeader()) {
      mpRef.current.startTrial(hud.activeTrialId, hud.activeDifficulty);
    } else if (!party) {
      engineRef.current?.startTrial();
    }
    requestMobileFullscreen();
  };

  const handleSelectTrial = (id: TrialId) => {
    if (party && !mpRef.current?.isLeader()) return;
    engineRef.current?.setTrial(id);
    if (party && mpRef.current?.isLeader()) {
      mpRef.current.setTrial(id, hud.activeDifficulty);
    }
  };

  const handleSelectDifficulty = (diff: ThreatDifficulty) => {
    if (party && !mpRef.current?.isLeader()) return;
    engineRef.current?.setDifficulty(diff);
    if (party && mpRef.current?.isLeader()) {
      mpRef.current.setTrial(hud.activeTrialId, diff);
    }
  };

  const handleReturnToRoom = () => {
    if (party && mpRef.current?.isLeader()) {
      mpRef.current.returnPartyToRoom();
    } else {
      engineRef.current?.returnToRoom();
    }
  };

  const handleUpdateUsername = (raw: string) => {
    const saved = saveUsername(raw);
    setUsername(saved);
    mpRef.current?.updateProfile(saved, customization);
  };

  const openPartyMenu = () => {
    setPartyError(null);
    mpRef.current?.requestPartyList();
    setPartyOpen(true);
  };

  const updateSetting = (partial: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.updateSettings(next);
      return next;
    });
  };

  const toggleMute = () => {
    setSettings((prev) => {
      const next = { ...prev, muted: !prev.muted };
      engineRef.current?.updateSettings(next);
      return next;
    });
  };

  const effectiveCameraMode: CameraMode = hud.nightVisionOn ? 'nightvision' : settings.cameraMode;
  const showBodycamFrame = effectiveCameraMode === 'bodycam' || effectiveCameraMode === 'nightvision';

  return (
    <div
      ref={rootRef}
      className="relative h-[100dvh] w-screen touch-none overflow-hidden bg-[#050709] text-[#e5e2d8] select-none"
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full touch-none" />

      {/* Lightweight CSS Night Vision / vignette fallback when mobile Performance Mode skips WebGL post-processing */}
      {hud.performanceMode && hud.phase === 'playing' && hud.nightVisionOn && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle at center, rgba(46, 200, 95, 0.08) 0%, rgba(16, 84, 38, 0.34) 100%)',
            mixBlendMode: 'screen',
          }}
        />
      )}
      {hud.performanceMode && hud.phase === 'playing' && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle at center, transparent 52%, rgba(4, 6, 8, 0.62) 100%)',
          }}
        />
      )}

      {/* Subtle camcorder corner brackets (no backdrop-blur over WebGL!) */}
      {(hud.phase === 'playing' || hud.phase === 'note') && showBodycamFrame && (
        <div className="pointer-events-none fixed inset-0 z-10">
          <div
            style={{ top: 'max(1rem, env(safe-area-inset-top))', left: 'max(1rem, env(safe-area-inset-left))' }}
            className="absolute h-4 w-4 border-t border-l border-white/30 md:h-5 md:w-5"
          />
          <div
            style={{ top: 'max(1rem, env(safe-area-inset-top))', right: 'max(1rem, env(safe-area-inset-right))' }}
            className="absolute h-4 w-4 border-t border-r border-white/30 md:h-5 md:w-5"
          />
          <div
            style={{ bottom: 'max(1rem, env(safe-area-inset-bottom))', left: 'max(1rem, env(safe-area-inset-left))' }}
            className="absolute h-4 w-4 border-b border-l border-white/30 md:h-5 md:w-5"
          />
          <div
            style={{ bottom: 'max(1rem, env(safe-area-inset-bottom))', right: 'max(1rem, env(safe-area-inset-right))' }}
            className="absolute h-4 w-4 border-b border-r border-white/30 md:h-5 md:w-5"
          />
        </div>
      )}

      {/* Brief jumpscare visual flash */}
      {hud.phase === 'jumpscare' && (
        <div className="flash-damage pointer-events-none fixed inset-0 z-30 bg-[#3a0706]" />
      )}

      {/* Transient fullscreen notice (e.g. iOS Safari) */}
      {fsNotice && (
        <div
          style={{ top: 'max(4rem, env(safe-area-inset-top))' }}
          className="pointer-events-none fixed left-1/2 z-40 w-[90vw] max-w-sm -translate-x-1/2 border border-white/15 bg-black/85 px-4 py-2.5 text-center text-xs text-[#e5e0d4]"
        >
          {fsNotice}
        </div>
      )}

      {/* FIRST-TIME USERNAME PICKER — shown once before the Orientation Tutorial */}
      {hud.phase === 'onboarding' && (
        <UsernameOnboarding
          initialUsername={username}
          onConfirm={(chosen) => {
            const saved = saveUsername(chosen);
            setUsername(saved);
            mpRef.current?.updateProfile(saved, customization);
            engineRef.current?.startTutorial();
            requestMobileFullscreen();
          }}
        />
      )}

      {/* PLAYABLE 3D ORIENTATION TUTORIAL */}
      {hud.phase === 'tutorial' && (
        <>
          <div
            style={{
              top: 'max(1.25rem, env(safe-area-inset-top))',
              left: 'max(1.25rem, env(safe-area-inset-left))',
            }}
            className="pointer-events-none fixed z-20 max-w-[260px] border border-white/15 bg-[#080b0f]/86 px-3.5 py-2.5 sm:max-w-xs"
          >
            <div className="flex items-center justify-between gap-4">
              <span className="font-mono-tech text-[10px] tracking-[0.18em] text-[#e8c16c] uppercase">
                Orientation Tutorial
              </span>
              <span className="font-mono-tech text-[10px] text-[#9e9b92]">
                {Math.min(hud.tutorialStep + 1, hud.tutorialTotal)}/{hud.tutorialTotal}
              </span>
            </div>
            <p className="mt-1 text-xs font-medium leading-snug text-[#f0ece0] sm:text-sm">
              {hud.tutorialLabel ?? 'Walk down the hall'}
            </p>
            <div className="mt-2 h-[3px] w-full bg-white/12">
              <div
                className="h-full bg-[#e6e1d4] transition-all duration-200"
                style={{
                  width: `${Math.round(((hud.tutorialStep + 0.5) / hud.tutorialTotal) * 100)}%`,
                }}
              />
            </div>
          </div>

          <div
            style={{
              top: 'max(1.1rem, env(safe-area-inset-top))',
              right: 'max(1.1rem, env(safe-area-inset-right))',
            }}
            className="fixed z-30 flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="flex h-10 w-10 cursor-pointer touch-manipulation items-center justify-center border border-white/15 bg-black/55 text-[#d4d0c4] transition-colors hover:border-white/40 hover:text-white"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.skipTutorial()}
              className="h-10 cursor-pointer touch-manipulation border border-white/20 bg-black/55 px-3.5 text-xs text-[#d4d0c4] transition-colors hover:border-white/45 hover:text-white"
            >
              Skip
            </button>
          </div>

          <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center">
            <div
              className={`rounded-full transition-all duration-150 ${
                hud.promptLabel
                  ? 'h-2.5 w-2.5 border border-[#e6e1d4]/90 bg-transparent'
                  : 'h-1 w-1 bg-white/40'
              }`}
            />
            {hud.promptLabel && (
              <div className="mt-4 flex items-center gap-2.5 bg-black/75 px-3.5 py-1.5 text-xs tracking-wide text-[#ebe7dc]">
                {!isTouch && (
                  <span className="font-mono-tech border border-white/35 px-1.5 py-0.5 text-[10px]">
                    {hud.promptKey}
                  </span>
                )}
                <span>{hud.promptLabel}</span>
              </div>
            )}
          </div>

          {hud.statusMessage && (
            <div
              style={{
                top: isTouch ? 'max(6.2rem, env(safe-area-inset-top))' : undefined,
                bottom: isTouch ? undefined : '5rem',
              }}
              className="pointer-events-none fixed left-1/2 z-20 -translate-x-1/2 bg-black/75 px-4 py-2 text-center text-xs tracking-wide text-[#e5e0d4]"
            >
              {hud.statusMessage}
            </div>
          )}

          {isTouch && (
            <MobileControls
              hud={hud}
              onMove={(x, y) => engineRef.current?.setVirtualMove(x, y)}
              onLook={(dx, dy) => engineRef.current?.addVirtualLook(dx, dy)}
              onSprint={(active) => engineRef.current?.setVirtualSprint(active)}
              onInteract={() => engineRef.current?.triggerInteract()}
              onFlashlight={() => engineRef.current?.triggerFlashlight()}
              onCrouch={() => engineRef.current?.triggerCrouch()}
              onNightVision={() => engineRef.current?.triggerNightVision()}
              onUnlockAudio={() => engineRef.current?.unlockAudio()}
            />
          )}

          {!isTouch && !hud.pointerLocked && (
            <div className="pointer-events-none fixed right-8 bottom-8 z-20 text-[11px] text-[#b8b4a8]/75">
              Click to look · WASD Move · F Light · C Crouch · E Use
            </div>
          )}
        </>
      )}

      {/* TITLE SCREEN — full-screen live animated corridor */}
      {hud.phase === 'title' && (
        <div
          style={{
            paddingTop: 'max(1.5rem, env(safe-area-inset-top))',
            paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(1.5rem, env(safe-area-inset-left))',
            paddingRight: 'max(1.5rem, env(safe-area-inset-right))',
          }}
          className="fixed inset-0 z-20 flex flex-col justify-between bg-gradient-to-t from-[#050709]/88 via-transparent to-[#050709]/65 md:p-14"
        >
          <div className="flex items-center justify-between gap-4">
            <span className="font-mono-tech text-[11px] tracking-[0.18em] text-[#b8b4a8] md:text-xs">
              St. Jude Annex · Sub-Level 4
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openPartyMenu}
                className="flex h-11 cursor-pointer touch-manipulation items-center gap-2 border border-white/20 bg-black/55 px-3.5 text-xs text-[#e5e2d8] transition-colors hover:border-white/45 hover:text-white"
              >
                <Users className="h-4 w-4" />
                <span>{party ? `Party ${party.members.length}/4` : 'Party'}</span>
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                className="flex h-11 w-11 cursor-pointer items-center justify-center border border-white/15 bg-black/50 text-[#d8d4c8] transition-colors hover:border-white/40 hover:text-white"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
                className="flex h-11 w-11 cursor-pointer items-center justify-center border border-white/15 bg-black/50 text-[#d8d4c8] transition-colors hover:border-white/40 hover:text-white"
              >
                {settings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="fade-in-slow flex max-w-xl flex-col gap-5 pb-2 md:gap-6 md:pb-4">
            <div className="space-y-2">
              <h1 className="font-display text-[clamp(3.2rem,11vw,6.8rem)] leading-[0.88] font-semibold tracking-tight text-[#ebe7dc]">
                Ward Four
              </h1>
              <p className="max-w-md text-sm leading-relaxed text-[#b7b4aa] md:text-[15px]">
                Restore three auxiliary breakers and reach the south fire exit before what lives in
                the flooded basement finds you.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 md:gap-4">
              <button
                type="button"
                onClick={enterYourRoom}
                className="h-11 cursor-pointer touch-manipulation bg-[#e6e1d4] px-7 text-sm font-semibold tracking-wide text-[#0b0d10] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e6e1d4]"
              >
                Enter Your Room
              </button>

              <button
                type="button"
                onClick={enterFacility}
                className="h-11 cursor-pointer touch-manipulation border border-white/25 bg-black/50 px-5 text-xs font-medium tracking-wide text-[#e5e2d8] transition-colors hover:border-white/55 hover:text-white"
              >
                Quick Play
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.openCustomizer('title')}
                className="flex h-11 cursor-pointer touch-manipulation items-center gap-2 border border-white/25 bg-black/50 px-4 text-xs font-medium tracking-wide text-[#e5e2d8] transition-colors hover:border-white/55 hover:text-white"
              >
                <User className="h-3.5 w-3.5" />
                <span>Customize</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  engineRef.current?.startTutorial();
                  requestMobileFullscreen();
                }}
                className="h-11 cursor-pointer touch-manipulation border border-white/20 bg-black/45 px-4 text-xs font-medium tracking-wide text-[#c8c4b8] transition-colors hover:border-white/50 hover:text-white"
              >
                Tutorial
              </button>

              <div className="flex h-11 items-center gap-1 border border-white/15 bg-black/50 p-1">
                {(['bodycam', 'cinema', 'nightvision'] as CameraMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateSetting({ cameraMode: mode })}
                    className={`h-full cursor-pointer px-3 text-xs whitespace-nowrap transition-colors ${
                      settings.cameraMode === mode
                        ? 'bg-[#e6e1d4] font-medium text-[#0b0d10]'
                        : 'text-[#a8a59c] hover:text-white'
                    }`}
                  >
                    {mode === 'bodycam' ? 'Bodycam' : mode === 'cinema' ? 'Cinema' : 'Night Vision'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#8f8d85]">
              {isTouch ? (
                <>
                  <span>Left stick Move</span>
                  <span aria-hidden="true">·</span>
                  <span>Drag right Look</span>
                  <span aria-hidden="true">·</span>
                  <span>Tap Fullscreen for landscape</span>
                </>
              ) : (
                <>
                  <span>WASD Move</span>
                  <span aria-hidden="true">·</span>
                  <span>Shift Sprint</span>
                  <span aria-hidden="true">·</span>
                  <span>C Crouch</span>
                  <span aria-hidden="true">·</span>
                  <span>F Flashlight</span>
                  <span aria-hidden="true">·</span>
                  <span>E Interact</span>
                  <span aria-hidden="true">·</span>
                  <span>N Night Vision</span>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* WAKING UP CUTSCENE — animated eyelids opening inside Sleep Room 04 */}
      {hud.phase === 'waking' && (
        <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
          <div
            className="absolute inset-0 bg-[#040608]"
            style={{ opacity: Math.min(0.65, hud.wakeBlink * 0.58) }}
          />
          <div
            className="absolute inset-x-0 top-0 bg-[#020304]"
            style={{
              height: `${Math.round(hud.wakeBlink * 58)}%`,
              borderBottomLeftRadius: '46% 18px',
              borderBottomRightRadius: '46% 18px',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.92)',
            }}
          />
          <div
            className="absolute inset-x-0 bottom-0 bg-[#020304]"
            style={{
              height: `${Math.round(hud.wakeBlink * 58)}%`,
              borderTopLeftRadius: '46% 18px',
              borderTopRightRadius: '46% 18px',
              boxShadow: '0 -24px 60px rgba(0, 0, 0, 0.92)',
            }}
          />
          <button
            type="button"
            onClick={() => engineRef.current?.skipWakeUp()}
            style={{
              bottom: 'max(1.5rem, env(safe-area-inset-bottom))',
              right: 'max(1.5rem, env(safe-area-inset-right))',
            }}
            className="pointer-events-auto absolute h-10 cursor-pointer touch-manipulation border border-white/20 bg-black/55 px-4 text-xs tracking-wide text-[#d4d0c4] transition-colors hover:border-white/50 hover:text-white"
          >
            Skip
          </button>
        </div>
      )}

      {/* PLAYABLE SLEEP ROOM 04 — walk to Trial Terminal or Wardrobe */}
      {hud.phase === 'room' && (
        <>
          <div
            style={{
              top: 'max(1.25rem, env(safe-area-inset-top))',
              left: 'max(1.25rem, env(safe-area-inset-left))',
            }}
            className="pointer-events-none fixed z-20 flex flex-col gap-0.5"
          >
            <span className="font-mono-tech text-[10px] tracking-[0.2em] text-[#b8b4a8] uppercase">
              Sleep Room 04
            </span>
            <span className="text-xs tracking-wide text-[#e5e2d8]/90">
              Use the Trial Terminal to deploy
            </span>
          </div>

          <div
            style={{
              top: 'max(1.1rem, env(safe-area-inset-top))',
              right: 'max(1.1rem, env(safe-area-inset-right))',
            }}
            className="fixed z-30 flex items-center gap-2"
          >
            <button
              type="button"
              onClick={openPartyMenu}
              className="flex h-10 cursor-pointer touch-manipulation items-center gap-1.5 border border-white/20 bg-black/55 px-3 text-xs text-[#e0dcd0] transition-colors hover:border-white/45 hover:text-white"
            >
              <Users className="h-3.5 w-3.5" />
              <span>{party ? `${party.members.length}/4` : 'Party'}</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.openTerminal()}
              className="h-10 cursor-pointer touch-manipulation border border-white/20 bg-black/55 px-3 text-xs text-[#e0dcd0] transition-colors hover:border-white/45 hover:text-white"
            >
              Terminal
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="flex h-10 w-10 cursor-pointer touch-manipulation items-center justify-center border border-white/15 bg-black/55 text-[#d4d0c4] transition-colors hover:border-white/40 hover:text-white"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.returnToTitle()}
              className="h-10 cursor-pointer touch-manipulation border border-white/15 bg-black/55 px-3 text-xs text-[#d4d0c4] transition-colors hover:border-white/40 hover:text-white"
            >
              Title
            </button>
          </div>

          <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center">
            <div
              className={`rounded-full transition-all duration-150 ${
                hud.promptLabel
                  ? 'h-2.5 w-2.5 border border-[#e6e1d4]/90 bg-transparent'
                  : 'h-1 w-1 bg-white/40'
              }`}
            />
            {hud.promptLabel && (
              <div className="mt-4 flex items-center gap-2.5 bg-black/72 px-3.5 py-1.5 text-xs tracking-wide text-[#ebe7dc]">
                {!isTouch && (
                  <span className="font-mono-tech border border-white/35 px-1.5 py-0.5 text-[10px]">
                    {hud.promptKey}
                  </span>
                )}
                <span>{hud.promptLabel}</span>
              </div>
            )}
          </div>

          {hud.statusMessage && (
            <div
              style={{
                top: isTouch ? 'max(3.8rem, env(safe-area-inset-top))' : undefined,
                bottom: isTouch ? undefined : '5rem',
              }}
              className="pointer-events-none fixed left-1/2 z-20 -translate-x-1/2 bg-black/72 px-4 py-2 text-center text-xs tracking-wide text-[#e5e0d4]"
            >
              {hud.statusMessage}
            </div>
          )}

          {isTouch && (
            <MobileControls
              hud={hud}
              onMove={(x, y) => engineRef.current?.setVirtualMove(x, y)}
              onLook={(dx, dy) => engineRef.current?.addVirtualLook(dx, dy)}
              onSprint={(active) => engineRef.current?.setVirtualSprint(active)}
              onInteract={() => engineRef.current?.triggerInteract()}
              onFlashlight={() => engineRef.current?.triggerFlashlight()}
              onCrouch={() => engineRef.current?.triggerCrouch()}
              onNightVision={() => engineRef.current?.triggerNightVision()}
              onUnlockAudio={() => engineRef.current?.unlockAudio()}
            />
          )}

          {!isTouch && !hud.pointerLocked && (
            <div className="pointer-events-none fixed right-8 bottom-8 z-20 text-[11px] text-[#b8b4a8]/75">
              Click to look · WASD Move · E Interact
            </div>
          )}
        </>
      )}

      {/* TRIAL TERMINAL OVERLAY (opened from the CRT terminal in Sleep Room 04) */}
      {hud.phase === 'lobby' && (
        <TrialLobby
          hud={hud}
          isFullscreen={isFullscreen}
          muted={settings.muted}
          partyCount={party ? party.members.length : 0}
          isPartyLeader={!party || party.leaderId === localPlayerId}
          leaderName={
            party ? party.members.find((m) => m.id === party.leaderId)?.username ?? null : null
          }
          onOpenParty={openPartyMenu}
          onSelectTrial={handleSelectTrial}
          onSelectDifficulty={handleSelectDifficulty}
          onDeploy={deployTrial}
          onCustomize={() => engineRef.current?.openCustomizer('lobby')}
          onBack={() => engineRef.current?.closeTerminal()}
          onToggleFullscreen={toggleFullscreen}
          onToggleMute={toggleMute}
        />
      )}

      {/* CHARACTER CUSTOMIZER — Outlast Trials-inspired live 3D Reagent loadout */}
      {hud.phase === 'customize' && (
        <CustomizePanel
          value={customization}
          onChange={(next) => {
            setCustomization(next);
            engineRef.current?.setCustomization(next);
            mpRef.current?.updateProfile(username, next);
          }}
          onRotate={(dx) => engineRef.current?.rotateCustomize(dx)}
          onDone={() => engineRef.current?.closeCustomizer()}
        />
      )}

      {/* BOTTOM-LEFT PARTY ROSTER — visible in leader's room, terminal, and active trial */}
      {party && (hud.phase === 'room' || hud.phase === 'lobby' || hud.phase === 'playing') && (
        <PartyHud
          party={party}
          localPlayerId={localPlayerId}
          isTouch={isTouch}
          inTrial={hud.phase === 'playing'}
        />
      )}

      {/* PARTY / CO-OP PANEL — create, join by code, or browse open rooms */}
      {partyOpen && (
        <PartyPanel
          connected={mpConnected}
          username={username}
          party={party}
          localPlayerId={localPlayerId}
          openParties={openParties}
          error={partyError}
          onUpdateUsername={handleUpdateUsername}
          onCreateParty={() => {
            setPartyError(null);
            mpRef.current?.createParty(hud.activeTrialId, hud.activeDifficulty);
          }}
          onJoinParty={(code) => {
            setPartyError(null);
            mpRef.current?.joinParty(code);
          }}
          onLeaveParty={() => {
            mpRef.current?.leaveParty();
            setParty(null);
          }}
          onRefreshParties={() => mpRef.current?.requestPartyList()}
          onPullPartyToRoom={() => mpRef.current?.returnPartyToRoom()}
          onClose={() => setPartyOpen(false)}
        />
      )}

      {/* MINIMALIST GAMEPLAY HUD */}
      {hud.phase === 'playing' && (
        <>
          {/* Top-left quiet objective + bodycam clock */}
          <div
            style={{
              top: 'max(1.25rem, env(safe-area-inset-top))',
              left: 'max(1.25rem, env(safe-area-inset-left))',
            }}
            className="pointer-events-none fixed z-20 flex flex-col gap-1"
          >
            <div className="flex items-center gap-2.5 text-xs tracking-wide text-[#d4d0c4]/85">
              <span>
                {hud.breakersOn >= hud.totalBreakers
                  ? 'Exit Unlocked — Head South'
                  : `Breakers ${hud.breakersOn} / ${hud.totalBreakers}`}
              </span>
              {showBodycamFrame && (
                <>
                  <span aria-hidden="true" className="text-white/30">
                    ·
                  </span>
                  <span className="font-mono-tech text-[11px] text-[#c8c4b8]/75">
                    {formatClock(hud.elapsedSeconds)}
                  </span>
                </>
              )}
            </div>
            {hud.hiding && (
              <span className="text-[11px] tracking-wide text-[#c8b99e]/90">
                Hidden — stay quiet
              </span>
            )}
          </div>

          {/* Top-right subtle controls affordance (Fullscreen + Pause) strictly above touch look zone */}
          <div
            style={{
              top: 'max(1.1rem, env(safe-area-inset-top))',
              right: 'max(1.1rem, env(safe-area-inset-right))',
            }}
            className="fixed z-30 flex items-center gap-2"
          >
            {hud.nightVisionOn && (
              <span className="pointer-events-none font-mono-tech text-[11px] tracking-widest text-[#7ce69c]/85">
                NV
              </span>
            )}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="flex h-10 w-10 cursor-pointer touch-manipulation items-center justify-center border border-white/15 bg-black/55 text-[#d4d0c4] transition-colors hover:border-white/40 hover:text-white"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.pauseGame()}
              className="h-10 cursor-pointer touch-manipulation border border-white/15 bg-black/55 px-3.5 text-xs text-[#d4d0c4] transition-colors hover:border-white/40 hover:text-white"
            >
              Pause
            </button>
          </div>

          {/* Subtle center reticle & contextual interaction prompt */}
          <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center">
            <div
              className={`rounded-full transition-all duration-150 ${
                hud.promptLabel
                  ? 'h-2.5 w-2.5 border border-[#e6e1d4]/90 bg-transparent'
                  : 'h-1 w-1 bg-white/35'
              }`}
            />
            {hud.promptLabel && (
              <div className="mt-4 flex items-center gap-2.5 bg-black/68 px-3.5 py-1.5 text-xs tracking-wide text-[#ebe7dc]">
                {!isTouch && (
                  <span className="font-mono-tech border border-white/35 px-1.5 py-0.5 text-[10px]">
                    {hud.promptKey}
                  </span>
                )}
                <span>{hud.promptLabel}</span>
              </div>
            )}
          </div>

          {/* Transient quiet status toast */}
          {hud.statusMessage && (
            <div
              style={{
                top: isTouch ? 'max(3.8rem, env(safe-area-inset-top))' : undefined,
                bottom: isTouch ? undefined : '6rem',
              }}
              className="pointer-events-none fixed left-1/2 z-20 -translate-x-1/2 bg-black/72 px-4 py-2 text-center text-xs tracking-wide text-[#e5e0d4]"
            >
              {hud.statusMessage}
            </div>
          )}

          {/* Minimal battery & stamina hairlines (positioned clear of mobile joystick) */}
          <div
            style={
              isTouch
                ? {
                    top: 'max(3.2rem, env(safe-area-inset-top))',
                    left: 'max(1.25rem, env(safe-area-inset-left))',
                  }
                : {
                    bottom: 'max(2rem, env(safe-area-inset-bottom))',
                    left: 'max(2rem, env(safe-area-inset-left))',
                  }
            }
            className="pointer-events-none fixed z-20 flex flex-col gap-1.5"
          >
            <div className="flex items-center gap-2.5">
              <span className="font-mono-tech w-11 text-[10px] tracking-widest text-[#b8b4a8]/75">
                {hud.flashlightOn ? 'Light' : 'Off'}
              </span>
              <div className="h-[3px] w-20 bg-white/15 md:w-28">
                <div
                  className={`h-full transition-all duration-150 ${
                    hud.battery < 0.2 ? 'bg-[#d9483b]' : 'bg-[#e6e1d4]/85'
                  }`}
                  style={{ width: `${Math.round(hud.battery * 100)}%` }}
                />
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="font-mono-tech w-11 text-[10px] tracking-widest text-[#b8b4a8]/75">
                Breath
              </span>
              <div className="h-[2px] w-20 bg-white/10 md:w-28">
                <div
                  className="h-full bg-[#a8c0c8]/70 transition-all duration-100"
                  style={{ width: `${Math.round(hud.stamina * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Mobile multi-touch controls */}
          {isTouch && (
            <MobileControls
              hud={hud}
              onMove={(x, y) => engineRef.current?.setVirtualMove(x, y)}
              onLook={(dx, dy) => engineRef.current?.addVirtualLook(dx, dy)}
              onSprint={(active) => engineRef.current?.setVirtualSprint(active)}
              onInteract={() => engineRef.current?.triggerInteract()}
              onFlashlight={() => engineRef.current?.triggerFlashlight()}
              onCrouch={() => engineRef.current?.triggerCrouch()}
              onNightVision={() => engineRef.current?.triggerNightVision()}
              onUnlockAudio={() => engineRef.current?.unlockAudio()}
            />
          )}

          {/* Drag-look hint on desktop if pointer lock was declined */}
          {!isTouch && !hud.pointerLocked && (
            <div className="pointer-events-none fixed right-8 bottom-8 z-20 text-[11px] text-[#b8b4a8]/70 md:right-12 md:bottom-11">
              Click canvas to look · Drag if cursor stays free
            </div>
          )}
        </>
      )}

      {/* ARCHIVAL NOTE VIEWER */}
      {hud.phase === 'note' && hud.activeNote && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/82 p-4 md:p-6">
          <div className="relative max-h-[88dvh] w-full max-w-lg overflow-y-auto border border-[#4a4439] bg-[#d6cdb8] p-6 text-[#1d1915] shadow-2xl md:p-10">
            <div className="flex items-start justify-between gap-4 border-b border-[#8b816e]/60 pb-4">
              <div>
                <p className="font-mono-tech text-[11px] tracking-wider text-[#544d41]">
                  {hud.activeNote.header}
                </p>
                <h2 className="font-display mt-1 text-2xl leading-tight font-semibold text-[#1a1612] md:text-3xl">
                  {hud.activeNote.subject}
                </h2>
              </div>
              {hud.activeNote.stamp && (
                <span className="font-mono-tech shrink-0 border border-[#7c2119] px-2 py-0.5 text-[10px] tracking-widest text-[#7c2119]">
                  {hud.activeNote.stamp}
                </span>
              )}
            </div>

            <p className="font-mono-tech mt-3 text-[11px] text-[#5e5648]">{hud.activeNote.date}</p>

            <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#241f1a]">
              {hud.activeNote.body.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>

            <div className="mt-6 flex justify-end border-t border-[#8b816e]/50 pt-4">
              <button
                type="button"
                onClick={() => engineRef.current?.closeNote()}
                className="h-11 cursor-pointer bg-[#1d1915] px-5 text-xs font-medium tracking-wide text-[#e8e1d2] transition-colors hover:bg-[#332d26]"
              >
                {isTouch ? 'Put Away' : 'Put Away (E)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE / SETTINGS OVERLAY (solid dark scrim — no backdrop-blur over WebGL) */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-[#050709]/88 p-4 md:p-6">
          <div className="w-full max-w-md border border-white/12 bg-[#0c0f13] p-6 md:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl font-semibold tracking-tight text-[#ece8dc] md:text-4xl">
                  Paused
                </h2>
                <p className="mt-1 text-xs text-[#918e85]">
                  Breakers {hud.breakersOn} / {hud.totalBreakers} · Notes {hud.notesRead} /{' '}
                  {hud.totalNotes}
                </p>
              </div>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="flex h-10 cursor-pointer items-center gap-2 border border-white/15 px-3 text-xs text-[#d4d0c4] transition-colors hover:border-white/40 hover:text-white"
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span>Exit Fullscreen</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span>Fullscreen</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-5 space-y-5 border-t border-white/10 pt-5">
              <div className="space-y-2">
                <label className="text-xs text-[#b8b4a8]">Camera Mode</label>
                <div className="grid grid-cols-3 gap-1 border border-white/12 bg-black/50 p-1">
                  {(['bodycam', 'cinema', 'nightvision'] as CameraMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updateSetting({ cameraMode: mode })}
                      className={`h-9 cursor-pointer text-xs transition-colors ${
                        settings.cameraMode === mode
                          ? 'bg-[#e6e1d4] font-medium text-[#0b0d10]'
                          : 'text-[#9a978f] hover:text-white'
                      }`}
                    >
                      {mode === 'bodycam' ? 'Bodycam' : mode === 'cinema' ? 'Cinema' : 'Night'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-[#b8b4a8]">Graphics Quality</label>
                <div className="grid grid-cols-3 gap-1 border border-white/12 bg-black/50 p-1">
                  {(['auto', 'performance', 'ultra'] as GraphicsQuality[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => updateSetting({ graphics: g })}
                      className={`h-9 cursor-pointer text-xs transition-colors ${
                        settings.graphics === g
                          ? 'bg-[#e6e1d4] font-medium text-[#0b0d10]'
                          : 'text-[#9a978f] hover:text-white'
                      }`}
                    >
                      {g === 'auto' ? 'Auto' : g === 'performance' ? 'Lite' : 'Ultra'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs text-[#b8b4a8]">
                  <label htmlFor="sens-range">Look Sensitivity</label>
                  <span className="font-mono-tech">{settings.sensitivity.toFixed(1)}×</span>
                </div>
                <input
                  id="sens-range"
                  type="range"
                  min={0.4}
                  max={2.0}
                  step={0.1}
                  value={settings.sensitivity}
                  onChange={(e) => updateSetting({ sensitivity: parseFloat(e.target.value) })}
                  className="ward-slider"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs text-[#b8b4a8]">
                  <label htmlFor="vol-range">Audio Volume</label>
                  <span className="font-mono-tech">
                    {settings.muted ? 'Muted' : `${Math.round(settings.volume * 100)}%`}
                  </span>
                </div>
                <input
                  id="vol-range"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.muted ? 0 : settings.volume}
                  onChange={(e) =>
                    updateSetting({ volume: parseFloat(e.target.value), muted: false })
                  }
                  className="ward-slider"
                />
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="h-11 w-full cursor-pointer bg-[#e6e1d4] text-sm font-semibold text-[#0b0d10] transition-colors hover:bg-white"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.openCustomizer('paused')}
                className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 border border-white/20 text-xs text-[#e5e2d8] transition-colors hover:border-white/45 hover:text-white"
              >
                <User className="h-3.5 w-3.5" />
                <span>Customize Subject</span>
              </button>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => engineRef.current?.restartGame()}
                  className="h-10 cursor-pointer touch-manipulation border border-white/15 text-xs text-[#d4d0c4] transition-colors hover:border-white/40 hover:text-white"
                >
                  Restart
                </button>
                <button
                  type="button"
                  onClick={handleReturnToRoom}
                  className="h-10 cursor-pointer touch-manipulation border border-white/15 text-xs text-[#d4d0c4] transition-colors hover:border-white/40 hover:text-white"
                >
                  Room
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.returnToTitle()}
                  className="h-10 cursor-pointer touch-manipulation border border-white/15 text-xs text-[#d4d0c4] transition-colors hover:border-white/40 hover:text-white"
                >
                  Title
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DEATH SCREEN */}
      {hud.phase === 'dead' && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#060303]/95 p-8 text-center">
          <p className="font-mono-tech text-xs tracking-[0.22em] text-[#a63a30]">Signal Lost</p>
          <h2 className="font-display mt-2 text-5xl font-semibold tracking-tight text-[#ebe6da] md:text-7xl">
            It Found You
          </h2>
          <p className="mt-3 max-w-sm text-sm text-[#9c958c]">
            Survived {formatClock(hud.elapsedSeconds)} · Restored {hud.breakersOn} of{' '}
            {hud.totalBreakers} breakers.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => engineRef.current?.restartGame()}
              className="h-11 cursor-pointer touch-manipulation bg-[#e6e1d4] px-7 text-sm font-semibold text-[#0b0d10] transition-colors hover:bg-white"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={handleReturnToRoom}
              className="h-11 cursor-pointer touch-manipulation border border-white/25 px-6 text-sm text-[#e0dcd0] transition-colors hover:border-white/50 hover:text-white"
            >
              Return to Room
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.returnToTitle()}
              className="h-11 cursor-pointer touch-manipulation border border-white/20 px-6 text-sm text-[#d4d0c4] transition-colors hover:border-white/45 hover:text-white"
            >
              Title
            </button>
          </div>
        </div>
      )}

      {/* ESCAPED SCREEN */}
      {hud.phase === 'escaped' && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#05080a]/92 p-8 text-center">
          <p className="font-mono-tech text-xs tracking-[0.22em] text-[#5ec785]">South Exit Clear</p>
          <h2 className="font-display mt-2 text-5xl font-semibold tracking-tight text-[#ebe6da] md:text-7xl">
            You Escaped
          </h2>
          <p className="mt-3 text-sm text-[#a6a39a]">
            Time <span className="font-mono-tech text-[#e6e1d4]">{formatClock(hud.elapsedSeconds)}</span>
            {' · '}
            Notes {hud.notesRead} / {hud.totalNotes}
            {hud.bestEscapeSeconds !== null && (
              <>
                {' · '}
                Best{' '}
                <span className="font-mono-tech text-[#e6e1d4]">
                  {formatClock(hud.bestEscapeSeconds)}
                </span>
              </>
            )}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => engineRef.current?.restartGame()}
              className="h-11 cursor-pointer touch-manipulation bg-[#e6e1d4] px-7 text-sm font-semibold text-[#0b0d10] transition-colors hover:bg-white"
            >
              Play Again
            </button>
            <button
              type="button"
              onClick={handleReturnToRoom}
              className="h-11 cursor-pointer touch-manipulation border border-white/25 px-6 text-sm text-[#e0dcd0] transition-colors hover:border-white/50 hover:text-white"
            >
              Return to Room
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.returnToTitle()}
              className="h-11 cursor-pointer touch-manipulation border border-white/20 px-6 text-sm text-[#d4d0c4] transition-colors hover:border-white/45 hover:text-white"
            >
              Title
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
