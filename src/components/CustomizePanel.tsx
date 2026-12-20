import React, { useEffect, useRef } from 'react';
import { Shuffle, Check } from 'lucide-react';
import {
  ACCENT_COLORS,
  GLOVE_OPTIONS,
  HEADGEAR_OPTIONS,
  OUTFIT_OPTIONS,
  PlayerCustomization,
  RIG_OPTIONS,
  SKIN_TONES,
} from '../game/types';

interface CustomizePanelProps {
  value: PlayerCustomization;
  onChange: (next: PlayerCustomization) => void;
  onRotate: (dx: number) => void;
  onDone: () => void;
}

export function CustomizePanel({ value, onChange, onRotate, onDone }: CustomizePanelProps) {
  const dragAreaRef = useRef<HTMLDivElement | null>(null);
  const dragTouchId = useRef<number | null>(null);
  const dragMouse = useRef(false);
  const lastX = useRef(0);
  const onRotateRef = useRef(onRotate);
  onRotateRef.current = onRotate;

  useEffect(() => {
    const el = dragAreaRef.current;
    if (!el) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      const t = e.changedTouches[0];
      if (!t || dragTouchId.current !== null) return;
      dragTouchId.current = t.identifier;
      lastX.current = t.clientX;
    };
    const onTouchMove = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === dragTouchId.current) {
          if (e.cancelable) e.preventDefault();
          const dx = t.clientX - lastX.current;
          lastX.current = t.clientX;
          onRotateRef.current(dx);
          break;
        }
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === dragTouchId.current) {
          dragTouchId.current = null;
        }
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      dragMouse.current = true;
      lastX.current = e.clientX;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!dragMouse.current) return;
      const dx = e.clientX - lastX.current;
      lastX.current = e.clientX;
      onRotateRef.current(dx);
    };
    const onMouseUp = () => {
      dragMouse.current = false;
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });

    el.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);

      el.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const randomize = () => {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    onChange({
      headgear: pick(HEADGEAR_OPTIONS).id,
      outfit: pick(OUTFIT_OPTIONS).id,
      rig: pick(RIG_OPTIONS).id,
      gloves: pick(GLOVE_OPTIONS).id,
      skinTone: pick(SKIN_TONES).hex,
      accentColor: pick(ACCENT_COLORS).hex,
    });
  };

  const sectionLabel = 'font-mono-tech text-[10px] tracking-[0.18em] text-[#9e9b92] uppercase';
  const chipCls = (active: boolean) =>
    `h-9 cursor-pointer border px-2.5 text-xs whitespace-nowrap transition-colors ${
      active
        ? 'border-[#e6e1d4] bg-[#e6e1d4] font-medium text-[#0b0d10]'
        : 'border-white/15 bg-black/55 text-[#c8c4b8] hover:border-white/40 hover:text-white'
    }`;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between md:flex-row md:items-stretch">
      {/* Interactive transparent orbit drag area showing the live 3D Reagent character */}
      <div
        ref={dragAreaRef}
        className="relative flex-1 touch-none cursor-grab active:cursor-grabbing"
      >
        <div
          style={{
            top: 'max(1.25rem, env(safe-area-inset-top))',
            left: 'max(1.25rem, env(safe-area-inset-left))',
          }}
          className="pointer-events-none absolute"
        >
          <span className="font-mono-tech text-[10px] tracking-[0.2em] text-[#b8b4a8]">
            Subject Loadout
          </span>
          <h2 className="font-display text-4xl leading-none font-semibold tracking-tight text-[#ebe7dc] md:text-5xl">
            Customize
          </h2>
        </div>

        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 bg-black/55 px-3 py-1 text-[11px] text-[#b8b4a8] md:bottom-8">
          Drag to rotate
        </div>
      </div>

      {/* Right sidebar on desktop / sleek bottom drawer on mobile (solid dark surface, zero backdrop-blur) */}
      <div
        style={{
          paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
          paddingRight: 'max(1rem, env(safe-area-inset-right))',
        }}
        className="flex max-h-[50dvh] w-full flex-col border-t border-white/12 bg-[#0a0d11]/94 p-4 md:max-h-full md:w-[340px] md:border-t-0 md:border-l md:p-6"
      >
        <div className="flex-1 space-y-4 overflow-y-auto pr-1">
          {/* Headgear */}
          <div className="space-y-1.5">
            <span className={sectionLabel}>Headgear</span>
            <div className="grid grid-cols-3 gap-1.5">
              {HEADGEAR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ ...value, headgear: opt.id })}
                  className={chipCls(value.headgear === opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Suit / Outfit */}
          <div className="space-y-1.5">
            <span className={sectionLabel}>Suit</span>
            <div className="grid grid-cols-3 gap-1.5">
              {OUTFIT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ ...value, outfit: opt.id })}
                  className={chipCls(value.outfit === opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Chest Harness / Rig */}
          <div className="space-y-1.5">
            <span className={sectionLabel}>Chest Rig</span>
            <div className="grid grid-cols-2 gap-1.5">
              {RIG_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ ...value, rig: opt.id })}
                  className={chipCls(value.rig === opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Gloves */}
          <div className="space-y-1.5">
            <span className={sectionLabel}>Gloves</span>
            <div className="grid grid-cols-4 gap-1.5">
              {GLOVE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ ...value, gloves: opt.id })}
                  className={chipCls(value.gloves === opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Skin Tone & Trim Accent swatches */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <span className={sectionLabel}>Skin Tone</span>
              <div className="flex items-center gap-2">
                {SKIN_TONES.map((s) => (
                  <button
                    key={s.hex}
                    type="button"
                    aria-label={s.label}
                    onClick={() => onChange({ ...value, skinTone: s.hex })}
                    style={{ backgroundColor: s.hex }}
                    className={`h-8 w-8 cursor-pointer border transition-transform ${
                      value.skinTone === s.hex
                        ? 'scale-110 border-[#ebe7dc] ring-1 ring-[#ebe7dc]'
                        : 'border-white/20 hover:scale-105'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className={sectionLabel}>Trim Accent</span>
              <div className="flex items-center gap-2">
                {ACCENT_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    aria-label={c.label}
                    onClick={() => onChange({ ...value, accentColor: c.hex })}
                    style={{ backgroundColor: c.hex }}
                    className={`h-8 w-8 cursor-pointer border transition-transform ${
                      value.accentColor === c.hex
                        ? 'scale-110 border-[#ebe7dc] ring-1 ring-[#ebe7dc]'
                        : 'border-white/20 hover:scale-105'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-4 flex items-center gap-2.5 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={randomize}
            className="flex h-11 cursor-pointer items-center justify-center gap-2 border border-white/20 px-4 text-xs text-[#d4d0c4] transition-colors hover:border-white/45 hover:text-white"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>Random</span>
          </button>
          <button
            type="button"
            onClick={onDone}
            className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 bg-[#e6e1d4] px-4 text-sm font-semibold text-[#0b0d10] transition-colors hover:bg-white"
          >
            <Check className="h-4 w-4" />
            <span>Done</span>
          </button>
        </div>
      </div>
    </div>
  );
}
