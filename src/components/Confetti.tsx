import React, { useEffect, useRef } from 'react';

interface ConfettiProps {
  active: boolean;
  onComplete?: () => void;
  durationMs?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
  wobble: number;
  wobbleSpeed: number;
  shape: 'rect' | 'circle' | 'ribbon';
  alpha: number;
}

const COLORS = [
  '#10B981', // emerald
  '#14B8A6', // teal
  '#06B6D4', // cyan
  '#F59E0B', // amber
  '#EF4444', // coral red
  '#EC4899', // pink
  '#8B5CF6', // violet
  '#3B82F6', // blue
  '#EAB308', // gold
];

export const Confetti: React.FC<ConfettiProps> = ({
  active,
  onComplete,
  durationMs = 4500,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (!active) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const particles: Particle[] = [];
    const count = 160;

    // Create dual cannon bursts from left and right plus top center rain
    for (let i = 0; i < count; i++) {
      const isLeftCannon = i < count * 0.4;
      const isRightCannon = i >= count * 0.4 && i < count * 0.8;

      let startX: number;
      let startY: number;
      let vx: number;
      let vy: number;

      if (isLeftCannon) {
        startX = width * 0.05;
        startY = height * 0.85;
        vx = (Math.random() * 12 + 6) * (Math.random() * 0.5 + 0.8);
        vy = -(Math.random() * 18 + 10);
      } else if (isRightCannon) {
        startX = width * 0.95;
        startY = height * 0.85;
        vx = -(Math.random() * 12 + 6) * (Math.random() * 0.5 + 0.8);
        vy = -(Math.random() * 18 + 10);
      } else {
        // Center celebratory fountain
        startX = width * 0.5 + (Math.random() - 0.5) * (width * 0.4);
        startY = height * 0.3;
        vx = (Math.random() - 0.5) * 8;
        vy = -(Math.random() * 8 + 4);
      }

      const shapes: ('rect' | 'circle' | 'ribbon')[] = ['rect', 'rect', 'circle', 'ribbon'];
      const shape = shapes[Math.floor(Math.random() * shapes.length)];

      particles.push({
        x: startX,
        y: startY,
        vx,
        vy,
        size: Math.random() * 8 + 6,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 12,
        wobble: Math.random() * 10,
        wobbleSpeed: Math.random() * 0.1 + 0.05,
        shape,
        alpha: 1,
      });
    }

    const startTime = performance.now();
    const gravity = 0.38;
    const drag = 0.985;

    const render = (now: number) => {
      const elapsed = now - startTime;
      const progress = elapsed / durationMs;

      ctx.clearRect(0, 0, width, height);

      // Fade out over the last 25% of the duration
      const globalAlpha = progress > 0.75 ? Math.max(0, 1 - (progress - 0.75) / 0.25) : 1;

      for (const p of particles) {
        p.vx *= drag;
        p.vy = p.vy * drag + gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.rotationSpeed;
        p.wobble += p.wobbleSpeed;

        const wobbleX = Math.sin(p.wobble) * 2;

        ctx.save();
        ctx.translate(p.x + wobbleX, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.globalAlpha = p.alpha * globalAlpha;
        ctx.fillStyle = p.color;

        if (p.shape === 'rect') {
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.6);
        } else if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'ribbon') {
          ctx.fillRect(-p.size / 3, -p.size, p.size * 0.6, p.size * 1.8);
        }

        ctx.restore();
      }

      if (progress < 1) {
        animationFrameRef.current = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, width, height);
        if (onComplete) onComplete();
      }
    };

    animationFrameRef.current = requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [active, durationMs, onComplete]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
      style={{ pointerEvents: 'none' }}
    />
  );
};
