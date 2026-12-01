import { useEffect, useRef } from 'react';

interface PixelSpriteCanvasProps {
  source: HTMLCanvasElement;
  scale?: number;
  className?: string;
  alt?: string;
}

/**
 * Renders a pre-baked offscreen HTMLCanvasElement onto a crisp nearest-neighbor
 * <canvas> with zero blurry interpolation or per-frame allocations.
 */
export function PixelSpriteCanvas({
  source,
  scale = 2,
  className = '',
  alt,
}: PixelSpriteCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = source.width;
  const h = source.height;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0);
  }, [source, w, h]);

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      role={alt ? 'img' : undefined}
      aria-label={alt}
      aria-hidden={alt ? undefined : true}
      className={`pixel-canvas ${className}`}
      style={{
        width: `${w * scale}px`,
        height: `${h * scale}px`,
      }}
    />
  );
}
