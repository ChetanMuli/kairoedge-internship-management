import React, { useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';

function hasScrollableParentAtOffset(target) {
  let el = target instanceof Element ? target : null;
  while (el && el !== document.body && el !== document.documentElement) {
    const style = window.getComputedStyle(el);
    const oy = style.overflowY;
    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight && el.scrollTop > 0) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

export default function MobilePullToRefresh() {
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const gestureRef = useRef({ active: false, startX: 0, startY: 0, pulled: 0 });

  useEffect(() => {
    const onTouchStart = (e) => {
      if (window.innerWidth >= 1024 || window.__kairoModalCount > 0 || refreshing) return;
      if (!e.touches || e.touches.length !== 1) return;
      if ((window.scrollY || document.documentElement.scrollTop || 0) > 2) return;
      if (document.body.style.overflow === 'hidden' || document.documentElement.style.overflow === 'hidden') return;
      if (hasScrollableParentAtOffset(e.target)) return;

      gestureRef.current = {
        active: true,
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        pulled: 0,
      };
    };

    const onTouchMove = (e) => {
      const g = gestureRef.current;
      if (!g.active || !e.touches || e.touches.length !== 1) return;
      if ((window.scrollY || document.documentElement.scrollTop || 0) > 2) {
        g.active = false;
        g.pulled = 0;
        setPullPx(0);
        return;
      }
      const dx = e.touches[0].clientX - g.startX;
      const dy = e.touches[0].clientY - g.startY;
      if (dy <= 0 || Math.abs(dx) > dy * 0.75) {
        if (dy < -8) {
          g.active = false;
          g.pulled = 0;
          setPullPx(0);
        }
        return;
      }
      const clamped = Math.min(110, Math.round(dy * 0.55));
      g.pulled = clamped;
      setPullPx(clamped > 14 ? clamped : 0);
    };

    const onTouchCancel = () => {
      gestureRef.current = { active: false, startX: 0, startY: 0, pulled: 0 };
      setPullPx(0);
    };

    const onTouchEnd = () => {
      const g = gestureRef.current;
      const pulled = g.pulled;
      gestureRef.current = { active: false, startX: 0, startY: 0, pulled: 0 };
      if (pulled >= 68) {
        setRefreshing(true);
        setPullPx(68);
        setTimeout(() => {
          window.location.reload();
        }, 160);
      } else {
        setPullPx(0);
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchcancel', onTouchCancel, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchcancel', onTouchCancel);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [refreshing]);

  if (!pullPx && !refreshing) return null;

  const ready = pullPx >= 68;

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-[70] lg:hidden pointer-events-none transition-transform duration-150"
      style={{ top: `${Math.max(10, Math.min(54, pullPx - 12))}px` }}
    >
      <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-blue-600/20 shadow-lg text-xs font-bold text-[#07152E]">
        <RotateCw
          className={`w-3.5 h-3.5 text-[#0062E6] ${refreshing ? 'animate-spin' : ''}`}
          style={!refreshing ? { transform: `rotate(${pullPx * 3}deg)` } : undefined}
        />
        <span>{refreshing ? 'Refreshing...' : ready ? 'Release to refresh' : 'Pull to refresh'}</span>
      </div>
    </div>
  );
}
