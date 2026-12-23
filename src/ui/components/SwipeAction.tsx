import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { haptic } from '../lib/haptic';

interface GestureStart {
  x: number;
  y: number;
  pointerId: number;
  horizontal: boolean | null;
}

export function SwipeAction({ children, onSwipeLeft, onSwipeRight, leftLabel = 'Adiar', rightLabel = 'Concluir' }: {
  children: ReactNode;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  leftLabel?: string;
  rightLabel?: string;
}) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<GestureStart | null>(null);
  const swiped = useRef(false);
  const threshold = 80;

  function pointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    if (event.pointerType === 'mouse') return;
    start.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId, horizontal: null };
    swiped.current = false;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Alguns browsers não permitem captura neste contexto; o gesto continua por pointermove.
    }
  }

  function pointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    const gesture = start.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (gesture.horizontal === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      gesture.horizontal = Math.abs(dx) > Math.abs(dy);
      if (gesture.horizontal) setDragging(true);
    }
    if (!gesture.horizontal) return;
    setOffset(Math.max(-120, Math.min(120, dx)));
  }

  function finish(event: ReactPointerEvent<HTMLDivElement>): void {
    const gesture = start.current;
    if (!gesture) return;
    const dx = event.clientX - gesture.x;
    if (gesture.horizontal && dx >= threshold) {
      swiped.current = true;
      haptic(10);
      onSwipeRight?.();
    } else if (gesture.horizontal && dx <= -threshold) {
      swiped.current = true;
      haptic(10);
      onSwipeLeft?.();
    }
    setOffset(0);
    setDragging(false);
    start.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // A captura pode já ter sido libertada pelo browser.
    }
  }

  function cancel(): void {
    setOffset(0);
    setDragging(false);
    start.current = null;
  }

  return (
    <div
      className="relative overflow-hidden rounded-xl"
      style={{ touchAction: 'pan-y' }}
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onPointerUp={finish}
      onPointerCancel={cancel}
      onClickCapture={event => {
        if (!swiped.current) return;
        event.preventDefault();
        event.stopPropagation();
        swiped.current = false;
      }}
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 flex w-24 items-center px-3 text-xs font-black text-rd-warning" aria-hidden="true">{leftLabel}</div>
      <div className="pointer-events-none absolute inset-y-0 right-0 flex w-24 items-center justify-end px-3 text-xs font-black text-rd-green" aria-hidden="true">{rightLabel}</div>
      <div className={dragging ? 'relative' : 'relative transition-transform duration-150'} style={{ transform: `translateX(${offset}px)` }}>
        {children}
      </div>
    </div>
  );
}
