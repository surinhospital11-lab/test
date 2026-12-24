import React, { useEffect, useRef } from 'react';
import { Check, Sparkles, X } from 'lucide-react';

interface SuccessConfettiModalProps {
  open: boolean;
  confettiKey: number | string;
  title?: string;
  message: string;
  onClose: () => void;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rotation: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  shape: 'rect' | 'circle' | 'ribbon';
  opacity: number;
  gravity: number;
  drag: number;
}

const CONFETTI_COLORS = [
  '#10B981', // Emerald
  '#0EA5E9', // Sky Blue
  '#F59E0B', // Amber
  '#EF4444', // Coral Red
  '#8B5CF6', // Violet
  '#EC4899', // Pink
  '#14B8A6', // Teal
  '#F97316', // Orange
  '#EAB308', // Gold
  '#3B82F6', // Royal Blue
];

function createBurstPieces(
  originX: number,
  originY: number,
  count: number,
  angleCenterRad: number,
  spreadRad: number,
  speedMin: number,
  speedMax: number
): ConfettiPiece[] {
  const pieces: ConfettiPiece[] = [];
  for (let i = 0; i < count; i += 1) {
    const angle = angleCenterRad + (Math.random() - 0.5) * spreadRad;
    const speed = speedMin + Math.random() * (speedMax - speedMin);
    const shapeRoll = Math.random();
    const shape: ConfettiPiece['shape'] =
      shapeRoll < 0.62 ? 'rect' : shapeRoll < 0.84 ? 'ribbon' : 'circle';
    pieces.push({
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      w: shape === 'ribbon' ? 5 + Math.random() * 4 : 7 + Math.random() * 7,
      h: shape === 'ribbon' ? 14 + Math.random() * 10 : 5 + Math.random() * 6,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.24,
      tilt: Math.random() * Math.PI * 2,
      vTilt: 0.08 + Math.random() * 0.14,
      shape,
      opacity: 1,
      gravity: 0.24 + Math.random() * 0.14,
      drag: 0.982 + Math.random() * 0.01,
    });
  }
  return pieces;
}

export const SuccessConfettiModal: React.FC<SuccessConfettiModalProps> = ({
  open,
  confettiKey,
  title = 'ดำเนินการสำเร็จ',
  message,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;

    const prefersReduced =
      document.documentElement.classList.contains('reduce-motion') ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const w = window.innerWidth;
    const h = window.innerHeight;

    // Center burst + left & right celebratory cannons
    const pieces: ConfettiPiece[] = [
      ...createBurstPieces(w * 0.5, h * 0.42, 65, -Math.PI / 2, Math.PI * 1.45, 5, 16),
      ...createBurstPieces(w * 0.14, h * 0.72, 42, -Math.PI * 0.34, Math.PI * 0.38, 10, 21),
      ...createBurstPieces(w * 0.86, h * 0.72, 42, -Math.PI * 0.66, Math.PI * 0.38, 10, 21),
    ];

    // Secondary delayed top shimmer burst
    const secondBurstTimer = window.setTimeout(() => {
      pieces.push(
        ...createBurstPieces(
          window.innerWidth * 0.32,
          window.innerHeight * 0.25,
          28,
          -Math.PI / 2,
          Math.PI * 1.1,
          3,
          10
        ),
        ...createBurstPieces(
          window.innerWidth * 0.68,
          window.innerHeight * 0.25,
          28,
          -Math.PI / 2,
          Math.PI * 1.1,
          3,
          10
        )
      );
    }, 320);

    let rafId = 0;
    const startTime = performance.now();
    const duration = 3800;

    const render = (now: number) => {
      const elapsed = now - startTime;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      ctx.clearRect(0, 0, vw, vh);

      let aliveCount = 0;
      for (let i = 0; i < pieces.length; i += 1) {
        const p = pieces[i];
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx + Math.sin(p.tilt) * 0.75;
        p.y += p.vy;
        p.rotation += p.vRot;
        p.tilt += p.vTilt;

        if (elapsed > duration - 1100) {
          p.opacity = Math.max(0, 1 - (elapsed - (duration - 1100)) / 1100);
        }

        if (p.y < vh + 40 && p.opacity > 0.02) {
          aliveCount += 1;
          ctx.save();
          ctx.globalAlpha = p.opacity;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;

          const scaleY = Math.max(0.22, Math.abs(Math.cos(p.tilt)));
          if (p.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, p.w * 0.42, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(-p.w / 2, (-p.h * scaleY) / 2, p.w, p.h * scaleY);
          }
          ctx.restore();
        }
      }

      if (aliveCount > 0 && elapsed < duration + 200) {
        rafId = window.requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, vw, vh);
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.clearTimeout(secondBurstTimer);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [open, confettiKey]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-live="polite"
      aria-labelledby="success-confetti-title"
    >
      {/* Soft Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px]"
        onClick={onClose}
      />

      {/* Confetti Canvas Layer */}
      <canvas
        ref={canvasRef}
        className="fixed inset-0 z-[75] pointer-events-none"
        aria-hidden="true"
      />

      {/* Popup Card */}
      <div className="relative z-[80] w-full max-w-sm bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/80 rounded-2xl shadow-2xl overflow-hidden animate-confetti-pop">
        {/* Top Rainbow Celebration Strip */}
        <div
          className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-sky-500 via-50% to-amber-400"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 absolute top-3.5 right-3.5 transition-colors"
          aria-label="ปิดป๊อบอับ"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="px-6 pt-7 pb-6 text-center space-y-4">
          <div className="relative w-16 h-16 mx-auto flex items-center justify-center">
            <span
              className="absolute inset-0 rounded-full bg-emerald-400/25 dark:bg-emerald-500/20 animate-confetti-ring"
              aria-hidden="true"
            />
            <div className="relative w-14 h-14 rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-500/30 flex items-center justify-center">
              <Check className="w-7 h-7 stroke-[3]" />
            </div>
            <Sparkles
              className="w-4 h-4 text-amber-400 absolute -top-1 -right-1"
              aria-hidden="true"
            />
          </div>

          <div className="space-y-1.5">
            <h3
              id="success-confetti-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {title}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {message}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold btn-accent shadow-sm transition-colors cursor-pointer"
          >
            ตกลง
          </button>
        </div>

        {/* Auto-dismiss Progress Bar */}
        <div className="h-1 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            key={confettiKey}
            className="h-full bg-gradient-to-r from-emerald-500 via-sky-500 to-amber-400 animate-confetti-progress origin-left"
          />
        </div>
      </div>
    </div>
  );
};
