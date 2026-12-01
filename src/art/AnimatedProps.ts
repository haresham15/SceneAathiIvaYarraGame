import { WaveAtmosphere } from '../types/v2';

/**
 * Animated bazaar micro-details for Mode 2 (CHASE_3D) and Wave lighting themes.
 */

export function drawMarigoldToran(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  timeSec: number
): void {
  const swags = 5;
  const step = width / swags;
  for (let i = 0; i < swags; i++) {
    const sway = Math.sin(timeSec * 3.2 + i * 0.9) * 2.5;
    const cx = x + i * step + step * 0.5 + sway;
    const cy = y + 6 + Math.abs(Math.sin(timeSec * 2.4 + i)) * 2;
    ctx.fillStyle = i % 2 === 0 ? '#FF8C00' : '#FF2A85';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawElectronicsStatic(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  timeSec: number
): void {
  ctx.fillStyle = '#071B2E';
  ctx.fillRect(x, y, w, h);
  const flicker = Math.sin(timeSec * 28) > 0 ? '#00F0FF' : '#38BDF8';
  ctx.fillStyle = flicker;
  const bandY = y + ((Math.floor(timeSec * 30) % 4) * h) / 4;
  ctx.fillRect(x + 1, bandY, Math.max(2, w - 2), Math.max(1, h * 0.22));
}

export function drawOverheadPowerLines(
  ctx: CanvasRenderingContext2D,
  viewportW: number,
  horizonY: number,
  scrollZ: number
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(13, 10, 20, 0.72)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    const phase = ((scrollZ * 0.08 + i * 0.33) % 1) * horizonY * 0.75;
    const yLeft = Math.max(8, phase);
    const yRight = Math.max(10, phase + (i % 2 === 0 ? 12 : -10));
    ctx.beginPath();
    ctx.moveTo(0, yLeft);
    ctx.quadraticCurveTo(viewportW * 0.5, Math.min(horizonY - 6, (yLeft + yRight) * 0.5 + 16), viewportW, yRight);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawMonsoonRainAndPuddles(
  ctx: CanvasRenderingContext2D,
  viewportW: number,
  viewportH: number,
  horizonY: number,
  atmosphere: WaveAtmosphere,
  timeSec: number
): void {
  if (atmosphere.rainDensity > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.36)';
    ctx.lineWidth = 1.2;
    const count = Math.floor(42 * atmosphere.rainDensity);
    for (let i = 0; i < count; i++) {
      const rx = ((i * 73 + timeSec * 220) % (viewportW + 40)) - 20;
      const ry = ((i * 137 + timeSec * 580) % viewportH);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 5, ry + 14);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (atmosphere.puddleReflectivity > 0.1) {
    ctx.save();
    ctx.fillStyle = `rgba(0, 240, 255, ${atmosphere.puddleReflectivity * 0.25})`;
    const roadH = viewportH - horizonY;
    for (let i = 0; i < 4; i++) {
      const py = horizonY + roadH * (0.28 + i * 0.18);
      const px = viewportW * (0.25 + ((i * 0.37) % 0.5));
      const pw = 28 + i * 12;
      ctx.beginPath();
      ctx.ellipse(px, py, pw, 4 + i, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
