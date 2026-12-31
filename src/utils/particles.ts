export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: 'circle' | 'star';
}

const pendingBursts: Array<{
  kind: 'confetti' | 'sparkle';
  count: number;
}> = [];

/**
 * Menjadwalkan ledakan partikel bintang/konfeti di atas karakter pemain (diproses oleh loop canvas).
 */
export function triggerCelebrationBurst(
  kind: 'confetti' | 'sparkle' = 'confetti',
  count: number = 28,
): void {
  pendingBursts.push({ kind, count });
}

export function consumePendingBursts(): Array<{ kind: 'confetti' | 'sparkle'; count: number }> {
  if (pendingBursts.length === 0) return [];
  return pendingBursts.splice(0, pendingBursts.length);
}

const CONFETTI_COLORS = ['#facc15', '#34d399', '#38bdf8', '#f472b6', '#fb923c', '#ffffff'];
const SPARKLE_COLORS = ['#fef08a', '#facc15', '#86efac', '#ffffff'];

export function spawnBurstParticles(
  particles: Particle[],
  originX: number,
  originY: number,
  kind: 'confetti' | 'sparkle',
  count: number,
): void {
  const palette = kind === 'confetti' ? CONFETTI_COLORS : SPARKLE_COLORS;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = kind === 'confetti' ? 45 + Math.random() * 115 : 28 + Math.random() * 70;
    particles.push({
      x: originX,
      y: originY - 14,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (kind === 'confetti' ? 55 : 25),
      life: 0,
      maxLife: kind === 'confetti' ? 0.9 + Math.random() * 0.5 : 0.65 + Math.random() * 0.35,
      size: kind === 'confetti' ? 3.5 + Math.random() * 3.5 : 3 + Math.random() * 2.5,
      color: palette[i % palette.length]!,
      shape: kind === 'confetti' && i % 2 === 0 ? 'circle' : 'star',
    });
  }
}

export function spawnDustPuff(particles: Particle[], footX: number, footY: number): void {
  if (particles.length > 90) return;
  particles.push({
    x: footX + (Math.random() - 0.5) * 8,
    y: footY + (Math.random() - 0.5) * 3,
    vx: (Math.random() - 0.5) * 14,
    vy: -6 - Math.random() * 10,
    life: 0,
    maxLife: 0.42 + Math.random() * 0.18,
    size: 2.5 + Math.random() * 2.2,
    color: 'rgba(244, 230, 199, 0.85)',
    shape: 'circle',
  });
}

export function updateAndDrawParticles(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  dtSec: number,
): void {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]!;
    p.life += dtSec;
    if (p.life >= p.maxLife) {
      particles.splice(i, 1);
      continue;
    }

    p.x += p.vx * dtSec;
    p.y += p.vy * dtSec;
    if (p.shape === 'star' || p.size > 3.2) {
      p.vy += 120 * dtSec; // gravitasi lembut untuk konfeti/bintang
    }

    const alpha = Math.max(0, 1 - p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;

    if (p.shape === 'star') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.life * 6);
      ctx.beginPath();
      for (let s = 0; s < 4; s++) {
        const ang = (s * Math.PI) / 2;
        ctx.lineTo(Math.cos(ang) * p.size, Math.sin(ang) * p.size);
        ctx.lineTo(
          Math.cos(ang + Math.PI / 4) * (p.size * 0.42),
          Math.sin(ang + Math.PI / 4) * (p.size * 0.42),
        );
      }
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.65 + 0.35 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
