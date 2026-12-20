import React, { useEffect, useRef, useState } from 'react';
import { Flashlight, Eye, ArrowDownToLine, Footprints, Hand } from 'lucide-react';
import { HudState } from '../game/types';

interface MobileControlsProps {
  hud: HudState;
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onSprint: (active: boolean) => void;
  onInteract: () => void;
  onFlashlight: () => void;
  onCrouch: () => void;
  onNightVision: () => void;
  onUnlockAudio: () => void;
}

const JOYSTICK_RADIUS = 46;

interface TouchActionButtonProps {
  onPress: () => void;
  className: string;
  ariaLabel: string;
  children: React.ReactNode;
}

/**
 * Multi-touch-safe button: fires immediately on native non-passive touchstart
 * so holding the joystick / calling preventDefault() on touchmove never drops
 * button taps while moving. Desktop mouse clicks still work cleanly without double-firing.
 */
function TouchActionButton({
  onPress,
  className,
  ariaLabel,
  children,
}: TouchActionButtonProps) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const onPressRef = useRef(onPress);
  const lastTouchMs = useRef(0);
  onPressRef.current = onPress;

  useEffect(() => {
    const el = btnRef.current;
    if (!el) return;
    const onTouchStart = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      lastTouchMs.current = performance.now();
      onPressRef.current();
    };
    el.addEventListener('touchstart', onTouchStart, { passive: false });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
    };
  }, []);

  const handleClick = () => {
    if (performance.now() - lastTouchMs.current < 450) return;
    onPressRef.current();
  };

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={handleClick}
      aria-label={ariaLabel}
      className={className}
    >
      {children}
    </button>
  );
}

/**
 * Multi-touch mobile controls with strict z-index separation:
 * - z-10: Right-side camera look zone (never overlaps top HUD or bottom buttons)
 * - z-20: Left virtual joystick (native non-passive touch + mouse drag fallback)
 * - z-30: Action buttons (native touchstart + onClick — fire instantly even while moving!)
 */
export function MobileControls({
  hud,
  onMove,
  onLook,
  onSprint,
  onInteract,
  onFlashlight,
  onCrouch,
  onNightVision,
  onUnlockAudio,
}: MobileControlsProps) {
  const joyZoneRef = useRef<HTMLDivElement | null>(null);
  const lookZoneRef = useRef<HTMLDivElement | null>(null);

  const joyTouchId = useRef<number | null>(null);
  const joyMouseActive = useRef(false);
  const joyCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const lookTouchId = useRef<number | null>(null);
  const lookMouseActive = useRef(false);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const sprintLockedRef = useRef(false);
  const onMoveRef = useRef(onMove);
  const onLookRef = useRef(onLook);
  const onSprintRef = useRef(onSprint);
  const onUnlockAudioRef = useRef(onUnlockAudio);
  onMoveRef.current = onMove;
  onLookRef.current = onLook;
  onSprintRef.current = onSprint;
  onUnlockAudioRef.current = onUnlockAudio;

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);
  const [sprintLocked, setSprintLocked] = useState(false);
  sprintLockedRef.current = sprintLocked;

  useEffect(() => {
    const joyEl = joyZoneRef.current;
    const lookEl = lookZoneRef.current;
    if (!joyEl || !lookEl) return;

    const updateJoy = (clientX: number, clientY: number) => {
      const rawDx = clientX - joyCenter.current.x;
      const rawDy = clientY - joyCenter.current.y;
      const dist = Math.hypot(rawDx, rawDy);
      const clamped = Math.min(JOYSTICK_RADIUS, dist);
      const angle = Math.atan2(rawDy, rawDx);
      const ox = dist > 0 ? Math.cos(angle) * clamped : 0;
      const oy = dist > 0 ? Math.sin(angle) * clamped : 0;
      setKnobOffset({ x: ox, y: oy });

      const nx = ox / JOYSTICK_RADIUS;
      const ny = -oy / JOYSTICK_RADIUS;
      onMoveRef.current(nx, ny);
      if (sprintLockedRef.current || (dist > JOYSTICK_RADIUS * 0.9 && ny > 0.6)) {
        onSprintRef.current(true);
      } else {
        onSprintRef.current(false);
      }
    };

    const resetJoy = () => {
      joyTouchId.current = null;
      joyMouseActive.current = false;
      setJoyActive(false);
      setKnobOffset({ x: 0, y: 0 });
      onMoveRef.current(0, 0);
      if (!sprintLockedRef.current) onSprintRef.current(false);
    };

    const startJoyAt = (clientX: number, clientY: number) => {
      const rect = joyEl.getBoundingClientRect();
      joyCenter.current = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
      setJoyActive(true);
      updateJoy(clientX, clientY);
      onUnlockAudioRef.current();
    };

    const onJoyTouchStart = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      if (joyTouchId.current !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      joyTouchId.current = t.identifier;
      startJoyAt(t.clientX, t.clientY);
    };

    const onLookTouchStart = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      if (lookTouchId.current !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      lookTouchId.current = t.identifier;
      lookLast.current = { x: t.clientX, y: t.clientY };
      onUnlockAudioRef.current();
    };

    const onWindowTouchMove = (e: TouchEvent) => {
      let handled = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === joyTouchId.current) {
          updateJoy(t.clientX, t.clientY);
          handled = true;
        } else if (t.identifier === lookTouchId.current) {
          const dx = t.clientX - lookLast.current.x;
          const dy = t.clientY - lookLast.current.y;
          lookLast.current = { x: t.clientX, y: t.clientY };
          onLookRef.current(dx, dy);
          handled = true;
        }
      }
      if (handled && e.cancelable) e.preventDefault();
    };

    const onWindowTouchEnd = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const id = e.changedTouches[i].identifier;
        if (id === joyTouchId.current) resetJoy();
        if (id === lookTouchId.current) lookTouchId.current = null;
      }
    };

    const onJoyMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      joyMouseActive.current = true;
      startJoyAt(e.clientX, e.clientY);
    };

    const onLookMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      lookMouseActive.current = true;
      lookLast.current = { x: e.clientX, y: e.clientY };
      onUnlockAudioRef.current();
    };

    const onWindowMouseMove = (e: MouseEvent) => {
      if (joyMouseActive.current) {
        updateJoy(e.clientX, e.clientY);
      }
      if (lookMouseActive.current) {
        const dx = e.clientX - lookLast.current.x;
        const dy = e.clientY - lookLast.current.y;
        lookLast.current = { x: e.clientX, y: e.clientY };
        onLookRef.current(dx, dy);
      }
    };

    const onWindowMouseUp = () => {
      if (joyMouseActive.current) resetJoy();
      lookMouseActive.current = false;
    };

    joyEl.addEventListener('touchstart', onJoyTouchStart, { passive: false });
    lookEl.addEventListener('touchstart', onLookTouchStart, { passive: false });
    window.addEventListener('touchmove', onWindowTouchMove, { passive: false });
    window.addEventListener('touchend', onWindowTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onWindowTouchEnd, { passive: true });

    joyEl.addEventListener('mousedown', onJoyMouseDown);
    lookEl.addEventListener('mousedown', onLookMouseDown);
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);

    return () => {
      joyEl.removeEventListener('touchstart', onJoyTouchStart);
      lookEl.removeEventListener('touchstart', onLookTouchStart);
      window.removeEventListener('touchmove', onWindowTouchMove);
      window.removeEventListener('touchend', onWindowTouchEnd);
      window.removeEventListener('touchcancel', onWindowTouchEnd);

      joyEl.removeEventListener('mousedown', onJoyMouseDown);
      lookEl.removeEventListener('mousedown', onLookMouseDown);
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
    };
  }, []);

  const toggleSprint = () => {
    onUnlockAudio();
    const next = !sprintLockedRef.current;
    setSprintLocked(next);
    onSprint(next);
  };

  const actionBtnBase =
    'flex h-12 w-12 cursor-pointer touch-manipulation items-center justify-center border text-[#e5e2d8] transition-colors active:scale-95 select-none';

  return (
    <>
      {/* Layer z-10: Right-side camera look zone — leaves top HUD & bottom buttons completely unobstructed */}
      <div
        ref={lookZoneRef}
        className="fixed top-16 right-0 bottom-0 left-[34%] z-10 touch-none"
        aria-label="Touch area to look around"
      />

      {/* Layer z-20: Left-thumb anchored virtual movement joystick */}
      <div
        ref={joyZoneRef}
        style={{
          bottom: 'max(1.5rem, env(safe-area-inset-bottom))',
          left: 'max(1.25rem, env(safe-area-inset-left))',
        }}
        className="fixed z-20 flex h-36 w-36 touch-none items-center justify-center select-none"
        aria-label="Movement joystick"
      >
        <div
          className={`pointer-events-none relative flex h-28 w-28 items-center justify-center rounded-full border transition-colors ${
            joyActive
              ? 'border-[#e6e1d4]/60 bg-black/50'
              : 'border-white/25 bg-black/35'
          }`}
        >
          <div className="h-1.5 w-1.5 rounded-full bg-white/25" />
          <div
            style={{
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
            className={`absolute h-12 w-12 rounded-full border transition-colors ${
              joyActive
                ? 'border-[#e6e1d4]/95 bg-[#e6e1d4]/35'
                : 'border-white/45 bg-white/18'
            }`}
          />
        </div>
      </div>

      {/* Layer z-30: Action buttons strictly above look zone — fire simultaneously while moving or looking */}
      <div
        style={{
          bottom: 'max(1.5rem, env(safe-area-inset-bottom))',
          right: 'max(1.25rem, env(safe-area-inset-right))',
        }}
        className="fixed z-30 flex flex-col items-end gap-2.5 select-none"
      >
        <TouchActionButton
          onPress={() => {
            onUnlockAudio();
            onInteract();
          }}
          className={`flex h-12 min-w-[80px] cursor-pointer touch-manipulation select-none items-center justify-center gap-2 border px-3.5 text-xs font-medium tracking-wide transition-colors active:scale-95 ${
            hud.promptLabel
              ? 'border-[#e6e1d4] bg-[#e6e1d4] text-[#0b0d10]'
              : 'border-white/25 bg-black/60 text-[#e0dcd0]'
          }`}
          ariaLabel={hud.promptLabel || 'Interact'}
        >
          <Hand className="h-4 w-4 shrink-0" />
          <span className="whitespace-nowrap">
            {hud.hiding ? 'Exit' : 'Use'}
          </span>
        </TouchActionButton>

        <div className="flex items-center gap-2">
          <TouchActionButton
            onPress={toggleSprint}
            ariaLabel="Toggle sprint"
            className={`${actionBtnBase} ${
              sprintLocked
                ? 'border-[#e6e1d4] bg-[#e6e1d4]/25 text-white'
                : 'border-white/22 bg-black/60 text-[#d4d0c4]'
            }`}
          >
            <Footprints className="h-4 w-4" />
          </TouchActionButton>
          <TouchActionButton
            onPress={() => {
              onUnlockAudio();
              onCrouch();
            }}
            ariaLabel="Toggle crouch"
            className={`${actionBtnBase} ${
              hud.crouching
                ? 'border-[#e6e1d4] bg-[#e6e1d4]/25 text-white'
                : 'border-white/22 bg-black/60 text-[#d4d0c4]'
            }`}
          >
            <ArrowDownToLine className="h-4 w-4" />
          </TouchActionButton>
          <TouchActionButton
            onPress={() => {
              onUnlockAudio();
              onFlashlight();
            }}
            ariaLabel="Toggle flashlight"
            className={`${actionBtnBase} ${
              hud.flashlightOn
                ? 'border-[#e6e1d4]/70 bg-[#e6e1d4]/22 text-[#ebe7dc]'
                : 'border-white/22 bg-black/60 text-[#9c988f]'
            }`}
          >
            <Flashlight className="h-4 w-4" />
          </TouchActionButton>
          <TouchActionButton
            onPress={() => {
              onUnlockAudio();
              onNightVision();
            }}
            ariaLabel="Toggle night vision"
            className={`${actionBtnBase} ${
              hud.nightVisionOn
                ? 'border-[#6ee79d]/80 bg-[#173a24]/85 text-[#9bf5ba]'
                : 'border-white/22 bg-black/60 text-[#d4d0c4]'
            }`}
          >
            <Eye className="h-4 w-4" />
          </TouchActionButton>
        </div>
      </div>
    </>
  );
}
