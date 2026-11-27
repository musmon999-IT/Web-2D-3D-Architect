import * as THREE from 'three';
import { FloorMaterial } from '../types/apartment';

const textureCache = new Map<string, THREE.CanvasTexture>();

function createCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

/**
 * Generates crisp procedural floor textures in sRGB color space with anisotropy.
 * Zero external files or network requests.
 */
export function getFloorTexture(
  material: FloorMaterial,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const key = `${material}-${maxAnisotropy}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const [canvas, ctx] = createCanvas(size);

  if (material === 'oak' || material === 'walnut') {
    const isOak = material === 'oak';
    ctx.fillStyle = isOak ? '#D9BC91' : '#8A5D3B';
    ctx.fillRect(0, 0, size, size);

    const plankRows = 8;
    const plankH = size / plankRows;

    for (let row = 0; row < plankRows; row++) {
      const y = row * plankH;
      const offset = (row % 2) * (size * 0.35);
      const planksInRow = 2;
      const plankW = size / planksInRow;

      for (let col = -1; col <= planksInRow; col++) {
        const x = col * plankW + offset;
        const shade = ((row * 7 + col * 13) % 5) - 2;
        if (isOak) {
          ctx.fillStyle = `rgb(${217 + shade * 4}, ${188 + shade * 4}, ${145 + shade * 3})`;
        } else {
          ctx.fillStyle = `rgb(${138 + shade * 4}, ${93 + shade * 3}, ${59 + shade * 2})`;
        }
        ctx.fillRect(x, y, plankW - 2, plankH - 2);

        // Subtle wood grain lines
        ctx.strokeStyle = isOak ? 'rgba(130, 92, 48, 0.14)' : 'rgba(42, 24, 12, 0.18)';
        ctx.lineWidth = 1;
        for (let g = 0; g < 6; g++) {
          const gy = y + 6 + g * ((plankH - 12) / 5);
          ctx.beginPath();
          ctx.moveTo(x + 4, gy);
          ctx.bezierCurveTo(
            x + plankW * 0.33,
            gy + (g % 2 === 0 ? 2 : -2),
            x + plankW * 0.66,
            gy + (g % 2 === 0 ? -1.5 : 1.5),
            x + plankW - 4,
            gy
          );
          ctx.stroke();
        }
      }

      // Plank horizontal seam
      ctx.fillStyle = isOak ? 'rgba(105, 76, 42, 0.28)' : 'rgba(38, 22, 12, 0.36)';
      ctx.fillRect(0, y + plankH - 2, size, 2);
    }
  } else if (material === 'tile') {
    ctx.fillStyle = '#E5E7EB';
    ctx.fillRect(0, 0, size, size);

    const grid = 4;
    const cell = size / grid;
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        const v = ((r * 3 + c * 5) % 4) - 1;
        ctx.fillStyle = `rgb(${232 + v * 2}, ${235 + v * 2}, ${240 + v * 2})`;
        ctx.fillRect(c * cell + 2, r * cell + 2, cell - 4, cell - 4);

        // Subtle stone speckle
        ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
        for (let s = 0; s < 14; s++) {
          const sx = c * cell + 6 + ((s * 37 + r * 19) % (cell - 12));
          const sy = r * cell + 6 + ((s * 53 + c * 23) % (cell - 12));
          ctx.fillRect(sx, sy, 2, 2);
        }
      }
    }
    // Grout lines
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 3;
    for (let i = 0; i <= grid; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell);
      ctx.lineTo(size, i * cell);
      ctx.stroke();
    }
  } else {
    // Microcement / Concrete
    ctx.fillStyle = '#B8BEC6';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 420; i++) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      const r = 6 + (i % 18);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(30,41,59,0.04)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;

  textureCache.set(key, tex);
  return tex;
}
