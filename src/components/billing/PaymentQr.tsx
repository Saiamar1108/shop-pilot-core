import { useMemo } from "react";
import { qrPath } from "@/lib/invoice/qr";
import { cn } from "@/lib/utils";

const QUIET_ZONE = 4; // blank modules around the code that scanners need

export function PaymentQr({ link, className }: { link: string; className?: string }) {
  const { size, path } = useMemo(() => qrPath(link), [link]);
  const box = size + QUIET_ZONE * 2;

  return (
    <svg
      viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${box} ${box}`}
      className={cn("bg-white", className)}
      shapeRendering="crispEdges"
      role="img"
      aria-label="UPI payment QR code"
    >
      <path d={path} fill="#000" />
    </svg>
  );
}
