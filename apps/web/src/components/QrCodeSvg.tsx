'use client';

import QRCode from 'qrcode';
import { useMemo } from 'react';

interface QrCodeSvgProps {
  readonly value: string;
  readonly size?: number;
  readonly label?: string;
}

export function QrCodeSvg({
  value,
  size = 192,
  label = 'Workspace invite QR code',
}: QrCodeSvgProps) {
  const modules = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const cells: { key: string; x: number; y: number }[] = [];
    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (qr.modules.get(r, c)) {
          cells.push({ key: `${r}:${c}`, x: c, y: r });
        }
      }
    }
    return { count, cells };
  }, [value]);

  const quietZone = 2;
  const viewSize = modules.count + quietZone * 2;

  return (
    <div
      className="inline-flex rounded-[12px] border border-[var(--border-subtle)] bg-white p-3"
      role="img"
      aria-label={label}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        shapeRendering="crispEdges"
      >
        <title>{label}</title>
        <rect width={viewSize} height={viewSize} fill="#ffffff" />
        {modules.cells.map((cell) => (
          <rect
            key={cell.key}
            x={cell.x + quietZone}
            y={cell.y + quietZone}
            width={1}
            height={1}
            fill="#0b1116"
          />
        ))}
      </svg>
    </div>
  );
}
